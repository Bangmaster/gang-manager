// EMULATOR-ONLY contract. No live HTTP endpoint, provider SDK, secrets, or outbound fetch.
import {validateVideo} from './upload-shield.mjs';
export const LAB_ORIGIN='https://family-lab.invalid';
export const BUDGETS=Object.freeze({
 gemini:Object.freeze({actor:8,global:12}),
 announcement:Object.freeze({actor:3,global:5}),
 push:Object.freeze({actor:3,global:5})
});
export const BUDGET_WINDOW=15*60*1000;
const routes=Object.freeze({
 '/api/gemini':'gemini',
 '/api/generate-announcement':'announcement',
 '/api/send-notification':'push'
});
const imageTypes=new Set(['image/jpeg','image/png','image/webp']);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(obj,required,optional=[])=>plain(obj)&&required.every(k=>Object.hasOwn(obj,k))&&Object.keys(obj).every(k=>required.includes(k)||optional.includes(k));
const str=(x,max)=>typeof x==='string'&&x.trim().length>0&&Buffer.byteLength(x,'utf8')<=max;
const invalid=()=>{throw Error('invalid-command');};
export function validateProviderBody(kind,body){
 if(kind==='gemini'){
  if(!exact(body,['prompt'],['base64','mimeType','kluczIdx','tryb'])||!str(body.prompt,96*1024))invalid();
  if(Object.hasOwn(body,'kluczIdx')&&(!Number.isSafeInteger(body.kluczIdx)||body.kluczIdx<0||body.kluczIdx>4))invalid();
  if(Object.hasOwn(body,'tryb')&&body.tryb!=='gangi-ocr')invalid();
  if(Object.hasOwn(body,'base64')){
   if(!imageTypes.has(body.mimeType)||typeof body.base64!=='string'||body.base64.length>3*1024*1024||body.base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64)||Buffer.from(body.base64,'base64').toString('base64')!==body.base64)invalid();
  }else if(Object.hasOwn(body,'mimeType'))invalid();
  // fileUri, arbitrary URLs, model, key, role and actor fields are not accepted here.
 }else if(kind==='announcement'){
  if(!exact(body,['prompt'])||!str(body.prompt,24*1024))invalid();
 }else if(kind==='push'){
  if(!exact(body,['title','body'])||!str(body.title,160)||!str(body.body,2000))invalid();
 }else invalid();
 return body;
}
const headers=Object.freeze({'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});
const response=(status,body)=>({status,headers:{...headers},body});
const errors=Object.freeze({'invalid-command':400,unauthenticated:401,forbidden:403,'stale-round':409,'sender-not-in-round':409,'rate-limit':429,'upload-conflict':409,'upload-expired':410});
export function createApiShield(lab,provider,{onInternalError=()=>{}}={}){
 // provider is a deterministic fake passed by tests; no live transport here.
 if(!lab?.reserveProvider||!lab?.confirmExchange||typeof provider!=='function'||typeof onInternalError!=='function')throw Error('invalid-lab');
 return async function dispatch(req){
  if(req?.method!=='POST')return response(405,{error:'method-not-allowed'});
  if(req.origin!==undefined&&req.origin!==LAB_ORIGIN)return response(403,{error:'forbidden'});
  if(req.contentType!=='application/json')return response(415,{error:'unsupported-media-type'});
  if(typeof req.authorization!=='string'||!/^Bearer [A-Za-z0-9_.-]{1,9993}$/.test(req.authorization))return response(401,{error:'unauthenticated'});
  if(typeof req.body!=='string')return response(400,{error:'invalid-command'});
  if(Buffer.byteLength(req.body,'utf8')>4*1024*1024)return response(413,{error:'body-too-large'});
  const token=req.authorization.slice(7);
  const kind=Object.hasOwn(routes,req.path)?routes[req.path]:null;
  const isConfirm=req.path==='/lab/exchange/confirm';
  const isUpload=req.path==='/lab/upload',isVideo=req.path==='/lab/video/analyze';
  if(!kind&&!isConfirm&&!isUpload&&!isVideo)return response(404,{error:'not-found'});
  let body;
  try{body=JSON.parse(req.body);}catch{return response(400,{error:'invalid-command'});}
  try{
   if(isConfirm)return response(200,{result:await lab.confirmExchange(token,body)});
   if(isUpload)return response(200,{result:await lab.uploadCommand(token,body)});
   // Validate before reserving quota; verify actor and reserve in a single transaction.
   if(isVideo)validateVideo(body);else validateProviderBody(kind,body);
   const actor=await lab.reserveProvider(token,isVideo?'gemini':kind,isVideo?body.handle:undefined);
   // No provider retry inside Firestore transaction. A reserved unit remains spent on failure.
   // In-flight external side effects are not cancellable by membership revocation.
   let result;
   try{result=await provider(isVideo?'video':kind,body,actor);}catch{return response(502,{error:'provider-unavailable'});}
   return response(200,{result});
  }catch(e){
   const code=Object.hasOwn(errors,e?.message)?e.message:'internal-error';
   if(code==='internal-error'){
    // Lab diagnostic only: fixed operation and bounded numeric gRPC code.
    // Never log the exception message, stack, body, token, UID, handle or provider data.
    const operation=isUpload?(['init','status','cancel','chunk'].includes(body?.action)?'upload-'+body.action:'upload-invalid'):isVideo?'video':isConfirm?'confirm':kind;
    const grpcCode=Number.isInteger(e?.code)&&e.code>=1&&e.code<=16?e.code:null;
    try{onInternalError({operation,grpcCode});}catch{/* Diagnostic failure must not change the response. */}
   }
   return response(errors[code]||500,{error:code});
  }
 };
}
