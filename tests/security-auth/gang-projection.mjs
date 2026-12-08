// SECURE DATA 1.3: read-only GANGI projection for synthetic emulator fixtures.
const fail=()=>{throw Error('gang-schema-review');};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=[]){if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail();}
const str=v=>typeof v==='string';
const int=v=>Number.isSafeInteger(v)&&v>=0;
const timestamp=v=>Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
const bool=v=>typeof v==='boolean';
const nullable=fn=>v=>v===null||fn(v);
const safe=k=>str(k)&&!['constructor','prototype','__proto__'].includes(k);
export const seasonId=k=>safe(k)&&/^[A-Za-z0-9_-]{1,128}$/.test(k);
const gangId=k=>safe(k)&&k.length>0&&k.length<=200;
const scalar=(v,fn)=>{if(!fn(v))fail();return v;};
const arr=(v,fn)=>{if(!Array.isArray(v))fail();return v.map(fn);};
function optional(v,out,keys,fn){for(const k of keys)if(own(v,k))out[k]=scalar(v[k],fn);}
function player(v){
 fields(v,['m','n','l'],['m','n','l']);
 return {m:scalar(v.m,int),n:scalar(v.n,str),l:scalar(v.l,nullable(int))};
}
function snapshot(v){
 fields(v,['data','ts','moc','mocZLvl','dywizja','liczba','gracze','zgodnaSuma'],['data','gracze']);
 const out={data:scalar(v.data,str),gracze:arr(v.gracze,player)};
 optional(v,out,['ts'],nullable(timestamp));
 optional(v,out,['moc','mocZLvl','dywizja','liczba'],nullable(int));
 optional(v,out,['zgodnaSuma'],nullable(bool));
 return out;
}
function decision(v){
 fields(v,['a','b','typ','nickA','nickB'],['a','b','typ']);
 const out={a:scalar(v.a,str),b:scalar(v.b,str),typ:scalar(v.typ,x=>x==='same'||x==='different')};
 optional(v,out,['nickA','nickB'],str);
 return out;
}
function gang(v,k){
 fields(v,['id','nazwa','nasz','snapshoty','decyzjeNickow'],['id','nazwa','snapshoty']);
 if(v.id!==k)fail();
 const out={id:k,nazwa:scalar(v.nazwa,str),snapshoty:arr(v.snapshoty,snapshot)};
 optional(v,out,['nasz'],bool);
 if(own(v,'decyzjeNickow'))out.decyzjeNickow=arr(v.decyzjeNickow,decision);
 return out;
}
function season(v){
 fields(v,['gangi'],['gangi']);
 if(!plain(v.gangi))fail();
 return {gangi:Object.fromEntries(Object.entries(v.gangi).map(([k,g])=>[scalar(k,gangId),gang(g,k)]))};
}
function indexRow(v){
 fields(v,['id','zakonczono','gangow','importKey','odzyskany'],['id','zakonczono','gangow']);
 const out={id:scalar(v.id,seasonId),zakonczono:scalar(v.zakonczono,timestamp),gangow:scalar(v.gangow,int)};
 optional(v,out,['importKey'],str);optional(v,out,['odzyskany'],bool);
 return out;
}
export function projectGangCore(input){
 fields(input,['index','seasons'],['index','seasons']);
 let index=null;
 if(input.index!==null){
  const v=input.index;
  fields(v,['aktywny','historia','rozpoczeto'],['aktywny','historia']);
  index={aktywny:scalar(v.aktywny,seasonId),historia:arr(v.historia,indexRow)};
  optional(v,index,['rozpoczeto'],timestamp);
 }
 const activeId=index?.aktywny??'legacy',seasonIds=[activeId,...(index?.historia??[]).map(s=>s.id)];
 if(new Set(seasonIds).size!==seasonIds.length||!plain(input.seasons)||Object.keys(input.seasons).length!==seasonIds.length||seasonIds.some(k=>!own(input.seasons,k)))fail();
 const seasons=Object.fromEntries(seasonIds.map(k=>{
  const raw=input.seasons[k];
  if(raw===null&&k===activeId&&k==='legacy')return [k,null];
  return [k,season(raw)];
 }));
 for(const row of index?.historia??[])if(Object.keys(seasons[row.id].gangi).length!==row.gangow)fail();
 return {index,activeId,seasonIds,seasons};
}
