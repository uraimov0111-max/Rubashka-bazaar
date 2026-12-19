const PROVIDER='https://api.fashn.ai/v1';
const ALLOWED=new Set(['auto','tops','bottoms','one-pieces']);
const maxBody=7_500_000;
const noStore={'cache-control':'no-store','x-content-type-options':'nosniff'};
const reply=(status,body)=>Response.json(body,{status,headers:noStore});
const encoder=new TextEncoder();
const b64url=arr=>btoa(String.fromCharCode(...arr)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function sign(secret,part){
 const k=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return b64url(new Uint8Array(await crypto.subtle.sign('HMAC',k,encoder.encode(part))));
}
function same(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function image(v){
 if(typeof v!=='string'||v.length<40||v.length>3_550_000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v))return false;
 return true;
}
async function readLimited(req){
 const total=Number(req.headers.get('content-length')||0);if(total>maxBody)return null;
 const rdr=req.body?.getReader();if(!rdr)return null;
 const d=new TextDecoder();let buf='',n=0;
 try{for(;;){const q=await rdr.read();if(q.done)break;n+=q.value.byteLength;if(n>maxBody){await rdr.cancel();return null;}buf+=d.decode(q.value,{stream:true});}return JSON.parse(buf+d.decode());}catch{return null;}
}
const validID=x=>typeof x==='string'&&/^[0-9a-zA-Z_-]{6,130}$/.test(x);
async function provider(path,env,fetcher,body){
 const r=await fetcher(PROVIDER+path,{method:body?'POST':'GET',headers:{authorization:'Bearer '+env.FASHN_API_KEY,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(18000)});
 if(!r.ok)return {problem:r.status};
 return {data:await r.json()};
}
const isReady=env=>Boolean(env.FASHN_API_KEY&&typeof env.TRYON_ACCESS_CODE==='string'&&env.TRYON_ACCESS_CODE.length>=12);
export async function api(req, env, fetcher=fetch, now=Date.now()){
 const url=new URL(req.url);
 if(url.pathname==='/api/tryon/health'&&req.method==='GET')return reply(200,{ready:isReady(env)});
 if(!isReady(env))return reply(503,{code:'TRYON_NOT_CONFIGURED'});
 if(req.headers.get('origin')!==url.origin)return reply(403,{code:'ORIGIN_REQUIRED'});
 const pin=req.headers.get('x-libos-access');
 if(!same(pin,env.TRYON_ACCESS_CODE))return reply(403,{code:'ACCESS_CODE_REQUIRED'});
 if(url.pathname==='/api/tryon/run'&&req.method==='POST'){
   if(!req.headers.get('content-type')?.startsWith('application/json'))return reply(415,{code:'JSON_REQUIRED'});
   const b=await readLimited(req);
   if(!b||b.consent!==true||!image(b.person)||!image(b.garment)||!ALLOWED.has(b.category))return reply(400,{code:'INVALID_INPUT'});
   try{
    const {problem,data}=await provider('/run',env,fetcher,{model_name:'tryon-v1.6',inputs:{model_image:b.person,garment_image:b.garment,category:b.category,mode:'balanced',num_samples:1,moderation_level:'conservative',output_format:'jpeg',return_base64:true}});
    if(problem||!validID(data?.id))return reply(problem===429?429:502,{code:problem===429?'PROVIDER_LIMIT':'PROVIDER_ERROR'});
    const part=data.id+'.'+(now+8*60*1000);
    return reply(202,{ticket:part+'.'+await sign(env.FASHN_API_KEY,part)});
   }catch{return reply(502,{code:'PROVIDER_ERROR'});}
 }
 if(url.pathname==='/api/tryon/status'&&req.method==='POST'){
  const b=await readLimited(req), chunks=typeof b?.ticket==='string'?b.ticket.split('.'):[];
  if(chunks.length!==3||!validID(chunks[0])||!/^\d{12,15}$/.test(chunks[1])||Number(chunks[1])<now||!same(chunks[2],await sign(env.FASHN_API_KEY,chunks.slice(0,2).join('.'))))return reply(403,{code:'INVALID_TICKET'});
  try{
   const {problem,data}=await provider('/status/'+chunks[0],env,fetcher);
   if(problem||!data)return reply(problem===429?429:502,{code:problem===429?'PROVIDER_LIMIT':'PROVIDER_ERROR'});
   if(data.status==='completed'){
    const out=data.output?.[0];
    if(!image(out))return reply(502,{code:'OUTPUT_INVALID'});
    return reply(200,{state:'completed',image:out});
   }
   if(['failed','canceled','cancelled'].includes(data.status))return reply(200,{state:'failed'});
   return reply(200,{state:'processing'});
  }catch{return reply(502,{code:'PROVIDER_ERROR'});}
 }
 return reply(404,{code:'NOT_FOUND'});
}
