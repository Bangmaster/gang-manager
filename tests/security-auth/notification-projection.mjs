// SECURE DATA 1.6: synthetic legacy notification export, not a trusted delivery registry.
const fail=()=>{throw Error('notification-schema-review');};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=allowed){if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail();}
const str=v=>typeof v==='string';
const nonempty=v=>str(v)&&v.trim().length>0;
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const ms=v=>uint(v)&&v<=8640000000000000;
const bool=v=>typeof v==='boolean';
const scalar=(v,fn)=>{if(!fn(v))fail();return v;};
const docId=v=>nonempty(v)&&Buffer.byteLength(v)<=1500&&!v.includes('/')&&!['.','..'].includes(v)&&!/^__.*__$/.test(v);
const autoId=v=>str(v)&&/^[A-Za-z0-9]{20}$/.test(v);
function rows(v,idCheck,parse){
 if(!Array.isArray(v))fail();
 const seen=new Set();
 return v.map(row=>{
  fields(row,['id','data']);const id=scalar(row.id,idCheck);
  if(seen.has(id))fail();seen.add(id);
  return {id,data:parse(row.data)};
 });
}
function registration(v){
 fields(v,['token','nick','fingerprint','timestamp','userAgent']);
 return {token:scalar(v.token,nonempty),nick:scalar(v.nick,str),fingerprint:scalar(v.fingerprint,str),timestamp:scalar(v.timestamp,ms),userAgent:scalar(v.userAgent,str)};
}
const events={
 'BŁĄD_MESSAGING_NIEDOSTĘPNY':{},PERMISSION:{permission:v=>['granted','denied','default'].includes(v)},'BŁĄD_BRAK_SW':{},
 SW_ZAREJESTROWANY:{scope:str,active:bool,installing:bool,waiting:bool},SW_AKTYWNY:{activeScriptURL:str},
 'BŁĄD_BRAK_TOKENU':{},TOKEN_POBRANY:{tokenPrefix:str},REJESTRACJA_OK:{},'BŁĄD_REJESTRACJI':{error:str}
};
function diagnostic(v){
 fields(v,['nick','zdarzenie','dane','timestamp','userAgent','platforma']);
 const event=scalar(v.zdarzenie,x=>str(x)&&own(events,x)),schema=events[event],data={};
 fields(v.dane,Object.keys(schema),event==='SW_AKTYWNY'?[]:Object.keys(schema));
 for(const k of Object.keys(v.dane))data[k]=scalar(v.dane[k],schema[k]);
 return {nick:scalar(v.nick,str),zdarzenie:event,dane:data,timestamp:scalar(v.timestamp,ms),userAgent:scalar(v.userAgent,str),platforma:scalar(v.platforma,x=>['mobile','desktop'].includes(x))};
}
// Export DTO for actual Firestore Timestamp; no lossy conversion to milliseconds.
function timestamp(v){
 fields(v,['seconds','nanoseconds']);
 return {seconds:scalar(v.seconds,x=>Number.isSafeInteger(x)&&x>=-62135596800&&x<=253402300799),nanoseconds:scalar(v.nanoseconds,x=>uint(x)&&x<1e9)};
}
function message(v){
 fields(v,['title','body','timestamp','sent','failed']);
 return {title:scalar(v.title,str),body:scalar(v.body,str),timestamp:timestamp(v.timestamp),sent:scalar(v.sent,uint),failed:scalar(v.failed,uint)};
}
const byIdDesc=(a,b)=>a.id===b.id?0:a.id>b.id?-1:1;
export function projectNotificationCore(data){
 fields(data,['tokens','diagnostics','history']);
 const tokens=rows(data.tokens,docId,registration),diagnostics=rows(data.diagnostics,autoId,diagnostic),history=rows(data.history,autoId,message);
 const diagnosticRows=[...diagnostics].sort((a,b)=>b.data.timestamp-a.data.timestamp||byIdDesc(a,b)).slice(0,50).map(({data:v})=>({nick:v.nick,zdarzenie:v.zdarzenie,timestamp:v.timestamp,platforma:v.platforma,...(v.zdarzenie==='PERMISSION'?{permission:v.dane.permission}:{})}));
 const historyRows=[...history].sort((a,b)=>b.data.timestamp.seconds-a.data.timestamp.seconds||b.data.timestamp.nanoseconds-a.data.timestamp.nanoseconds||byIdDesc(a,b)).slice(0,20);
 return {private:{tokens,diagnostics,history},diagnostics:{provenance:'legacy-unverified',rows:diagnosticRows},history:{provenance:'legacy-unverified',rows:historyRows}};
}
