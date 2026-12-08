// SECURE DATA 1.7: private historical backup inventory, NOT restore validation.
import {projectGangCore,seasonId} from './gang-projection.mjs';
const fail=()=>{throw Error('backup-schema-review');};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=allowed){if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail();}
const str=v=>typeof v==='string';
const stamp=v=>Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
const rootId=v=>str(v)&&/^[A-Za-z0-9]{20}$/.test(v);
const sections=['historia','kalendarz','taktyka','chat'];
const protectedReasons=new Set(['przed_importem_skanu','przed_przywracaniem']);
const scalar=(v,fn)=>{if(!fn(v))fail();return v;};
// Preserve JSON-safe payloads privately, not as approved restore data. Reject unsupported
// values instead of coercing or silently omitting them. Actual Firestore export codec pending.
function json(v,depth=0){
 if(depth>40)fail();
 if(v===null||typeof v==='boolean'||str(v)||typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0))return v;
 if(Array.isArray(v))return v.map(x=>json(x,depth+1));
 if(!plain(v))fail();
 return Object.fromEntries(Object.entries(v).map(([k,x])=>{
  if(['__proto__','constructor','prototype'].includes(k))fail();
  return [k,json(x,depth+1)];
 }));
}
function payload(v){
 if(!plain(v))fail();return json(v);
}
function mainPayload(v){
 fields(v,['czlonkowie','talie','posiadane','duplikaty','walki','walkiAliasy','archiwumWalk','aktywnaWymiana','_rev'],['czlonkowie','talie','posiadane','duplikaty']);
 if(!Array.isArray(v.czlonkowie)||!Array.isArray(v.talie)||!plain(v.posiadane)||!plain(v.duplikaty))fail();
 return payload(v);
}
function eventPayload(v){
 fields(v,['talieEvent','posiadaneEvent','duplikatyEvent','eventEpoch','_rev'],['talieEvent','posiadaneEvent','duplikatyEvent']);
 if(!Array.isArray(v.talieEvent)||!plain(v.posiadaneEvent)||!plain(v.duplikatyEvent))fail();
 return payload(v);
}
export function projectBackupCore(rows){
 if(!Array.isArray(rows))fail();
 const docs=new Map();
 for(const row of rows){
  fields(row,['id','data']);const id=scalar(row.id,x=>str(x)&&/^[A-Za-z0-9]{20}(?:_(?:event|historia|kalendarz|taktyka|chat))?$/.test(x));
  if(docs.has(id)||!plain(row.data))fail();docs.set(id,row.data);
 }
 const used=new Set(),index=[],contents=[];
 for(const [id,v] of docs){
  if(v.kind==='event')continue;
  if(!rootId(id))fail();
  fields(v,['timestamp','powod','data','main','eventBackupId','extraBackupIds'],['timestamp','powod','data','main','eventBackupId']);
  const timestamp=scalar(v.timestamp,stamp),powod=scalar(v.powod,str),date=scalar(v.data,str);
  const main=mainPayload(v.main),content={main},linked=[];
  const child=(key,ref)=>{
   if(ref!==id+'_'+key||used.has(ref)||!docs.has(ref))fail();
   const c=docs.get(ref),field=key==='event'?'event':'section';
   fields(c,['timestamp','kind',field]);
   if(c.kind!=='event'||c.timestamp!==timestamp)fail();
   used.add(ref);linked.push(ref);
   content[key]=key==='event'?eventPayload(c[field]):payload(c[field]);
  };
  if(v.eventBackupId!==null)child('event',v.eventBackupId);
  if(own(v,'extraBackupIds')){
   fields(v.extraBackupIds,sections,[]);
   for(const k of sections)if(own(v.extraBackupIds,k))child(k,v.extraBackupIds[k]);
  }
  used.add(id);
  index.push({id,timestamp,powod,data:date,protected:protectedReasons.has(powod),sections:Object.keys(content),linked});
  contents.push({id,content});
 }
 if(used.size!==docs.size)fail();
 index.sort((a,b)=>b.timestamp-a.timestamp||(a.id===b.id?0:a.id>b.id?-1:1));
 const cleanupCandidates=index.filter(x=>!x.protected).slice(10).map(x=>({ids:[x.id,...x.linked]}));
 return {index,contents,cleanupCandidates,raw:json(rows)};
}
// Full file formats: validate envelope/shape for private inspection only.
export function inspectFullBackup(v){
 fields(v,['wersja','data','main','dane','event',...sections],['data']);
 if(own(v,'main')===own(v,'dane')||!str(v.data))fail();
 if(own(v,'wersja')&&!str(v.wersja))fail();
 mainPayload(v.main??v.dane);
 if(own(v,'event'))eventPayload(v.event);
 for(const k of sections)if(own(v,k))payload(v[k]);
 return {format:own(v,'main')?'main':'dane',sections:[own(v,'main')?'main':'dane',...['event',...sections].filter(k=>own(v,k))],raw:json(v)};
}
export function inspectGangBackup(v){
 fields(v,['typ','wersja','data','aktualny','historia']);
 if(v.typ!=='family-gangi'||v.wersja!==1||!stamp(v.data)||!Array.isArray(v.historia)||v.historia.length>100)fail();
 fields(v.aktualny,['id','gangi']);if(!seasonId(v.aktualny.id))fail();
 const history=v.historia.map(s=>{
  fields(s,['id','gangi','zakonczono','gangow','importKey','odzyskany'],['id','gangi','zakonczono','gangow']);
  const {gangi,...row}=s;return row;
 });
 const all=[v.aktualny,...v.historia];
 if(new Set(all.map(s=>s.id)).size!==all.length||all.some(s=>!seasonId(s.id)))fail();
 projectGangCore({index:{aktywny:v.aktualny.id,historia:history},seasons:Object.fromEntries(all.map(s=>[s.id,{gangi:s.gangi}]))});
 return {format:'family-gangi',mode:'append-archives-only',raw:json(v)};
}
