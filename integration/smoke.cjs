const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const fig='data:image/jpeg;base64,'+fs.readFileSync('dist/images/tee.jpg').toString('base64');
 const env={FASHN_API_KEY:'test-private-key-not-real',TRYON_ACCESS_CODE:'integration-test-code'};
 const {api}=await import('../server/tryon.mjs');
 const origin='https://example.test',req=(p,b,h={})=>new Request(origin+'/api/tryon/'+p,b?{method:'POST',headers:{origin,'content-type':'application/json','x-libos-access':env.TRYON_ACCESS_CODE,...h},body:JSON.stringify(b)}:undefined);
 let sent=0,status=0;
 const fake=async(url,opts)=>{
  assert.match(opts.headers.authorization,/^Bearer /);
  if(url.endsWith('/run')){sent++;const b=JSON.parse(opts.body);assert.equal(b.model_name,'tryon-v1.6');assert.equal(b.inputs.return_base64,true);assert.equal(b.inputs.moderation_level,'conservative');return Response.json({id:'fake-request-123',error:null});}
  assert.ok(url.endsWith('/status/fake-request-123'));status++;return Response.json(status===1?{status:'processing'}:{status:'completed',output:[fig]});
 };
 assert.deepEqual(await(await api(req('health'),{})).json(),{ready:false});
 assert.equal((await api(req('run',{consent:true}),{},fake)).status,503);
 const payload={consent:true,person:fig,garment:fig,category:'tops'};
 assert.equal((await api(req('run',payload,{'x-libos-access':'guess'}),env,fake)).status,403);
 assert.equal((await api(req('run',payload,{origin:'https://elsewhere.test'}),env,fake)).status,403);
 assert.equal((await api(req('run',{...payload,consent:false}),env,fake)).status,400);
 assert.equal((await api(req('run',{...payload,person:'https://host.invalid/a.jpg'}),env,fake)).status,400);
 assert.equal(sent,0);
 const accepted=await api(req('run',payload),env,fake);assert.equal(accepted.status,202);
 const {ticket}=await accepted.json();assert.equal(sent,1);
 assert.equal((await api(req('status',{ticket:ticket+'x'}),env,fake)).status,403);
 assert.equal((await api(req('status',{ticket}),env,fake,Date.now()+1_000_000)).status,403);
 assert.deepEqual(await(await api(req('status',{ticket}),env,fake)).json(),{state:'processing'});
 const result=await(await api(req('status',{ticket}),env,fake)).json();assert.equal(result.state,'completed');assert.equal(result.image,fig);
 assert.equal((await api(req('run',payload),env,async()=>new Response('',{status:429}))).status,429);
 const worker=(await import('data:application/javascript;base64,'+fs.readFileSync('dist/server/index.js').toString('base64'))).default;
 const home=await worker.fetch(new Request(origin),{});assert.equal(home.status,200);assert.match(await home.text(),/Avtomatik kiyib ko‘rish/);
 const img=await worker.fetch(new Request(origin+'/images/tee.jpg'),{});assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/jpeg');assert.deepEqual(Buffer.from(await img.arrayBuffer()),fs.readFileSync('dist/images/tee.jpg'));
 console.log('PASS: worker, real photos, disabled state, consent, origin, access, signed ticket, polling, mocked provider, rate errors');
})().catch(e=>{console.error(e);process.exitCode=1});
