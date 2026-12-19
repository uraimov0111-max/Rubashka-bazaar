import fs from 'node:fs';
import path from 'node:path';
const root=new URL('../',import.meta.url);
const html=fs.readFileSync(new URL('dist/index.html',root),'utf8');
const assetMap={};
for(const [name,type] of [['index.html','text/html; charset=utf-8'],['app.js','application/javascript; charset=utf-8'],['style.css','text/css; charset=utf-8'],['images/tee.jpg','image/jpeg'],['images/denim.jpg','image/jpeg'],['images/jacket.jpg','image/jpeg']]){
 const p=new URL('dist/'+name,root);if(!fs.existsSync(p))throw new Error('Missing file '+name);
 assetMap['/'+name]=[type,fs.readFileSync(p).toString('base64')];
}
const app=`const assets=${JSON.stringify(assetMap)};
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export default {async fetch(req,env){
 const url=new URL(req.url),p=url.pathname;
 if(p.startsWith('/api/tryon/'))return api(req,env);
 if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{allow:'GET, HEAD'}});
 const a=assets[p==='/'?'/index.html':p];
 if(!a)return new Response('Not found',{status:404});
 return new Response(req.method==='HEAD'?null:decode(a[1]),{headers:{'content-type':a[0],'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cache-control':'no-cache','content-security-policy':"default-src 'self'; img-src 'self' data: blob:; connect-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"}});
}};`;
const logic=fs.readFileSync(new URL('server/tryon.mjs',root),'utf8');
const dir=new URL('dist/server/',root);fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(new URL('index.js',dir),logic.replace('export async function api','async function api')+'\n'+app);
