// SECURE DATA 1.4: presence/calendar read projections and private retired chat.
// Synthetic sources only; no heartbeat, calendar edits or chat commands.
const fail=()=>{throw Error('utility-schema-review');};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=[]){if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail();}
const str=v=>typeof v==='string';
const safeKey=k=>str(k)&&k.trim().length>0&&!['constructor','prototype','__proto__'].includes(k);
const timestamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const scalar=(v,fn)=>{if(!fn(v))fail();return v;};
const arr=(v,fn)=>{if(!Array.isArray(v))fail();return v.map(fn);};
function presence(v){
 if(v===null)return null;
 if(!plain(v))fail();
 return Object.fromEntries(Object.entries(v).map(([k,ts])=>[scalar(k,safeKey),scalar(ts,timestamp)]));
}
function calendar(v){
 if(v===null)return null;
 fields(v,['eventy'],['eventy']);
 if(!str(v.eventy))fail();
 let parsed;try{parsed=JSON.parse(v.eventy);}catch{fail();}
 if(!plain(parsed))fail();
 // Match legacy day-key shape; preserve even historical impossible dates
 // for review rather than silently moving events between days.
 return Object.fromEntries(Object.entries(parsed).map(([day,events])=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))fail();
  return [day,arr(events,e=>{
   fields(e,['tekst','typ','id'],['tekst','typ','id']);
   return {tekst:scalar(e.tekst,str),typ:scalar(e.typ,str),id:scalar(e.id,timestamp)};
  })];
 }));
}
function retiredChat(v){
 if(v===null)return null;
 fields(v,['wiadomosci'],['wiadomosci']);
 return {wiadomosci:arr(v.wiadomosci,w=>{
  fields(w,['id','nick','tekst','czas'],['id','nick','tekst','czas']);
  return {id:scalar(w.id,timestamp),nick:scalar(w.nick,str),tekst:scalar(w.tekst,str),czas:scalar(w.czas,timestamp)};
 })};
}
export function projectUtilityCore(data){
 fields(data,['online','calendar','chat'],['online','calendar','chat']);
 return {presence:presence(data.online),calendar:calendar(data.calendar),retiredChat:retiredChat(data.chat)};
}
