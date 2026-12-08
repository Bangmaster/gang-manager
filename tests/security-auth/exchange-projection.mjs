// Read projection only; never recalculate historical decisions or imply receipt in game.
import {Timestamp} from 'firebase-admin/firestore';
const fail=code=>{throw Error(code);};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=[]){
 if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail('exchange-schema-review');
}
const str=v=>typeof v==='string'&&v.length<=200;
const name=v=>str(v)&&v.trim().length>0;
const int=v=>Number.isSafeInteger(v)&&v>=0;
const bool=v=>typeof v==='boolean';
const id=v=>name(v)||int(v);
const safeKey=k=>name(k)&&!['__proto__','constructor','prototype'].includes(k);
function map(v,convert){
 if(!plain(v))fail('exchange-schema-review');
 return Object.fromEntries(Object.entries(v).map(([k,x])=>{if(!safeKey(k))fail('exchange-schema-review');return [k,convert(x)];}));
}
function scalar(v,check){if(!check(v))fail('exchange-schema-review');return v;}
function optional(src,out,keys,check){for(const k of keys)if(own(src,k))out[k]=scalar(src[k],check);}
function time(v){
 // Preserve original precision and representation in private source and audit.
 if(v===null||int(v)||v instanceof Timestamp)return v;
 fields(v,['seconds','nanoseconds'],['seconds']);
 if(!int(v.seconds)||own(v,'nanoseconds')&&(!int(v.nanoseconds)||v.nanoseconds>=1e9))fail('exchange-schema-review');
 return {...v};
}
const rowNums=['nagroda','faza','brakTCount','brakOCount','ammoProg','progBonus','doProgu'];
const rowBools=['trudna','bliskoProg','zamknieTalie'];
function row(r){
 fields(r,['od','do','karta','talia',...rowNums,...rowBools,'brakujeDoProg','nastepnyProg'],['od','do','karta','talia']);
 const p={od:scalar(r.od,name),do:scalar(r.do,name),karta:scalar(r.karta,name),talia:scalar(r.talia,name)};
 optional(r,p,rowNums,int);optional(r,p,rowBools,bool);
 optional(r,p,['brakujeDoProg'],v=>v===null||int(v));
 if(own(r,'nastepnyProg')){
  const n=r.nastepnyProg;
  if(n===null)p.nastepnyProg=null;
  else{
   fields(n,['prog','ammo','komplet'],['prog','ammo']);
   p.nastepnyProg={prog:scalar(n.prog,int),ammo:scalar(n.ammo,int)};
   optional(n,p.nastepnyProg,['komplet'],bool);
  }
 }
 return p;
}
function audit(l){
 fields(l,['typ','kto','nick','czas','przed','po'],['typ','kto','nick','czas']);
 const x={typ:scalar(l.typ,name),kto:scalar(l.kto,str),nick:scalar(l.nick,str),czas:time(l.czas)};
 optional(l,x,['przed','po'],v=>v===null||bool(v));
 return x;
}
function round(v,history){
 const common=['idRozpiski','data','typWymiany','wymiany','potwierdzone','algorytm'];
 const active=['wersjaRozpiski','potwierdzoneTs','logiPotwierdzen'];
 const archived=['id','potwierdzonychCount','lacznieWymian','logiPotwierdzen','zamknietaPrzez','powodZamkniecia'];
 fields(v,[...common,...(history?archived:active)],['data','typWymiany','wymiany']);
 const view={data:scalar(v.data,x=>name(x)&&Number.isFinite(Date.parse(x))),typWymiany:scalar(v.typWymiany,x=>['złote','diamentowe','event',...(history?['']:[])].includes(x))};
 if(!Array.isArray(v.wymiany))fail('exchange-schema-review');
 view.wymiany=v.wymiany.map(row);
 optional(v,view,['idRozpiski'],id);optional(v,view,['algorytm'],name);
 if(own(v,'potwierdzone'))view.potwierdzone=map(v.potwierdzone,x=>scalar(x,bool));
 const privateView={};
 if(history){
  optional(v,view,['id'],id);
  optional(v,view,['potwierdzonychCount','lacznieWymian'],int);
  optional(v,privateView,['zamknietaPrzez','powodZamkniecia'],str);
  if(own(v,'logiPotwierdzen')){
   if(!Array.isArray(v.logiPotwierdzen))fail('exchange-schema-review');
   privateView.logiPotwierdzen=v.logiPotwierdzen.map(audit);
  }
 }else{
  optional(v,view,['wersjaRozpiski'],int);
  if(own(v,'potwierdzoneTs'))privateView.potwierdzoneTs=map(v.potwierdzoneTs,time);
  if(own(v,'logiPotwierdzen'))privateView.logiPotwierdzen=map(v.logiPotwierdzen,audit);
 }
 return {view,privateView};
}
export function projectExchangeCore(active,historyDoc){
 const a=active===null?null:round(active,false);
 let history=null,historyAudit=null;
 if(historyDoc!==null){
  fields(historyDoc,['historia'],['historia']);
  if(typeof historyDoc.historia!=='string')fail('exchange-schema-review');
  let raw;try{raw=JSON.parse(historyDoc.historia);}catch{fail('exchange-schema-review');}
  if(!Array.isArray(raw))fail('exchange-schema-review');
  const records=raw.map(x=>round(x,true));
  history=records.map(x=>x.view);
  // Position preserves repeated historical IDs and manual archives. Never key by round id alone.
  historyAudit=records.map((x,index)=>({index,...(own(x.view,'id')?{id:x.view.id}:{}),...(own(x.view,'idRozpiski')?{idRozpiski:x.view.idRozpiski}:{}),...x.privateView}));
 }
 return {active:a?.view??null,activeAudit:a?.privateView??null,history,historyAudit};
}
