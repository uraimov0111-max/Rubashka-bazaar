import {existsSync} from 'node:fs';
import {configuredAssistant} from '../apps/api/assistant-provider.ts';
const configFile='.local/ai.env';
if(existsSync(configFile))process.loadEnvFile(configFile);
const provider=process.env.LIBOS_AI_PROVIDER;
const providerValid=provider==='openai'||provider==='anthropic';
const keySet=Boolean((provider==='openai'?process.env.OPENAI_API_KEY:provider==='anthropic'?process.env.ANTHROPIC_API_KEY:'')?.trim());
const modelSet=Boolean(process.env.LIBOS_AI_MODEL?.trim());
const enabled=process.env.LIBOS_AI_LIVE_ENABLED==='true';
console.log(JSON.stringify({provider:providerValid?provider:'unselected',key_configured:keySet,model_configured:modelSet,live_enabled:enabled}));
if(!providerValid||!keySet||!modelSet||!enabled){
 console.error('AI_NOT_CONFIGURED: fill .local/ai.env with provider, model and API key; set live enabled only when ready.');
 process.exitCode=2;
}else if(!process.argv.includes('--send')){
 console.log('Configuration ready. No network request made. Use --send for one short live request.');
}else{
 try{
   const reply=await configuredAssistant(128).reply({prompt:'Paxta futbolka tanlash uchun bitta qisqa maslahatni o‘zbek tilida yozing.',transferConsent:true});
   console.log(JSON.stringify({status:'LIVE_RESPONSE_RECEIVED',provider:reply.provider,model:reply.model,text:reply.text}));
 }catch(error){
   const code=error instanceof Error&&/^AI_[A-Z_]+$/.test(error.message)?error.message:'AI_CHECK_FAILED';
   console.error(code);process.exitCode=1;
 }
}
