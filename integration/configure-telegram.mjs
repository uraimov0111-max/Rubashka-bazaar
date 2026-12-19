// Node.js 20+. Run only for a bot you own. Reads credentials from the server environment.
const token=process.env.BOT_TOKEN, supplied=process.env.MINIAPP_URL;
if(!token||!/^\d+:[A-Za-z0-9_-]{15,}$/.test(token)||!supplied){console.error('BOT_TOKEN va MINIAPP_URL muhit o‘zgaruvchilari kerak.');process.exit(2);}
let url;
try{url=new URL(supplied);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{console.error('MINIAPP_URL mutlaq HTTPS manzil bo‘lishi kerak.');process.exit(2);}
async function api(method,body){const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok||!d.ok)throw new Error('Telegram API '+r.status+' ('+method+')');return d.result;}
try{
 const me=await api('getMe',{});
 if(!process.argv.includes('--apply')){console.log('Bot tekshirildi: @'+me.username+'. O‘zgarish kiritilmadi. Yozish uchun --apply qo‘shing.');}
 else{await api('setChatMenuButton',{menu_button:{type:'web_app',text:'Marketplace',web_app:{url:url.href}}});const button=await api('getChatMenuButton',{});if(button.type!=='web_app'||button.web_app.url!==url.href)throw new Error('Menyu tasdiqlanmadi.');console.log('Tasdiqlandi: https://t.me/'+me.username);}
}catch(e){console.error('Sozlab bo‘lmadi: '+String(e.message).replaceAll(token,'[redacted]'));process.exitCode=1;}
