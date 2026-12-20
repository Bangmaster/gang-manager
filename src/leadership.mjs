// FAMILY LEADERSHIP: deterministic read-only calculations. Historical names
// are displayed as recorded, never merged into a present-day identity.
import {canonical,timestamp,validDamage} from "./intelligence.mjs";
import {collectionProgress} from "./collectionProgress.mjs";
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const name=v=>typeof v==="string"&&v.trim()===v&&v.length>0;
const key=v=>name(v)?v:Number.isSafeInteger(v)?String(v):null;
const avg=a=>a.reduce((s,x)=>s+x.damage,0)/a.length;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function leadershipTrend(points,n){
 if(![5,10,20].includes(n))return null;
 const latest=points.slice(-n),previous=points.slice(-2*n,-n);
 const currentMean=latest.length===n?avg(latest):null;
 const previousMean=points.length>=2*n?avg(previous):null;
 return {n,count:points.length,currentMean,previousMean,change:currentMean!==null&&previousMean>0?100*(currentMean/previousMean-1):null};
}
export function verifiedBattles(walki,now){
 const map=new Map();let invalid=0;
 if(!Array.isArray(walki))return {rows:[],invalid:1};
 for(const w of walki){
  const id=key(w?.id),ts=timestamp(w?.data);
  if(!id||ts===null||ts>now||!Array.isArray(w.gracze)){invalid++;continue;}
  const old=map.get(id);
  if(old){if(!same(old.w,w)){old.conflict=true;invalid++;}continue;}
  map.set(id,{w,id,ts,conflict:false});
 }
 return {rows:[...map.values()].filter(x=>!x.conflict).sort((a,b)=>a.ts-b.ts||a.id.localeCompare(b.id)),invalid};
}
export function cleanRows(w){
 const groups=new Map();let invalid=0;
 for(const g of w.gracze){
  if(!object(g)||!name(g.nazwa)){invalid++;continue;}
  const k=canonical(g.nazwa),arr=groups.get(k)||[];
  arr.push(g);groups.set(k,arr);
 }
 const rows=[];
 for(const arr of groups.values()){
  if(arr.some(g=>!same(g,arr[0]))){invalid++;continue;}
  rows.push(arr[0]);
 }
 return {rows,invalid};
}
export const usable=g=>validDamage(g)&&!g.sugestiaNicku&&!g.duplikatOdczytu;
export function summarize(walki,roster,now,{independentAttendance=false,damageOk=usable}={}){
 const scan=verifiedBattles(walki,now),members=new Map();let excluded=scan.invalid;
 if(roster){
  for(const m of roster){
   if(!name(m?.nazwa)||key(m.id)===null)continue;
   if(roster.filter(x=>name(x?.nazwa)&&canonical(x.nazwa)===canonical(m.nazwa)).length!==1||roster.filter(x=>key(x?.id)===key(m.id)).length!==1)continue;
   members.set(m.nazwa,{id:m.id,name:m.nazwa,points:[],attendance:[],invalid:0});
  }
 }
 for(const b of scan.rows){
  const r=cleanRows(b.w);excluded+=r.invalid;
  const seen=new Set();
  for(const g of r.rows){
   if(!roster&&!members.has(g.nazwa))members.set(g.nazwa,{id:null,name:g.nazwa,points:[],attendance:[],invalid:0});
   const m=members.get(g.nazwa);
   if(!m)continue;
   if(roster&&["memberId","identityManualMemberId","identityOverlapMemberId"].some(k=>g[k]!=null&&key(g[k])!==key(m.id))){m.invalid++;continue;}
   if(g.sugestiaNicku||(!independentAttendance&&(g.konfliktOdczytu||g.duplikatOdczytu))){m.invalid++;continue;}
   seen.add(m.name);
   m.attendance.push({id:b.id,won:b.w.wygrana,important:b.w.wazna,status:(!independentAttendance||!g.konfliktAktywnosci)&&[true,false,"U"].includes(g.bylNaWalce)?g.bylNaWalce:null});
   if(damageOk(g))m.points.push({id:b.id,ts:b.ts,damage:g.obrazenia,label:b.w.nazwa||"Walka"});
   else if(!g.tylkoAktywnosc)m.invalid++;
  }
  // Missing row is unknown, not an absence or a continuation of a series.
  for(const m of members.values())if(!seen.has(m.name))m.attendance.push({id:b.id,status:null});
 }
 return {members:[...members.values()].map(m=>{
  let series=0,best=0;
  for(const a of m.attendance){series=a.status===true?series+1:0;best=Math.max(best,series);}
  const known=m.attendance.filter(a=>a.status===true||a.status===false),present=known.filter(a=>a.status===true).length;
  return {...m,known:known.length,present,best,record:m.points.length?Math.max(...m.points.map(p=>p.damage)):null,total:m.points.length?m.points.reduce((s,p)=>s+p.damage,0):null,trends:[5,10,20].map(n=>leadershipTrend(m.points,n))};
 }),excluded,battles:scan.rows.length};
}
export function leadershipAwards(summary){
 const out=[];
 if(summary.excluded)return out;
 const best=(id,title,icon,score,eligible,unit,rule)=>{
  const candidates=summary.members.filter(m=>m.invalid===0&&eligible(m)).map(m=>({m,value:score(m)})).filter(x=>Number.isFinite(x.value)&&x.value>0);
  if(!candidates.length)return;
  const max=Math.max(...candidates.map(x=>x.value));
  for(const {m,value} of candidates.filter(x=>x.value===max))out.push({id,title,icon,memberId:m.id,name:m.name,value,unit,rule});
 };
 best("don","DON FAMILY","♛",m=>m.total,m=>m.points.length>=3,"damage","Najwięcej zapisanych poprawnych obrażeń · min. 3 wpisy");
 best("record","EGZEKUTOR","⚔",m=>m.record,m=>m.points.length>=1,"damage","Największy pojedynczy poprawny wynik");
 best("streak","NIEZŁOMNY","⬟",m=>m.best,m=>m.best>=5,"walks","Najdłuższa potwierdzona seria · min. 5 walk");
 best("progress","FENIKS","✦",m=>m.trends[0].change,m=>m.trends[0].change>0,"pct","Wzrost średniej · 5 ostatnich vs 5 wcześniejszych wpisów");
 return out;
}
export function leadershipCollection(talie,roster,posiadane){
 if(!Array.isArray(talie)||!Array.isArray(roster)||!object(posiadane)||!talie.length||
    !roster.every(m=>name(m?.nazwa)&&key(m.id)!==null&&Number.isSafeInteger(m.krag??1)&&(m.krag??1)>0)||
    new Set(roster.map(m=>key(m.id))).size!==roster.length||
    new Set(roster.map(m=>canonical(m.nazwa))).size!==roster.length||
    !talie.every(t=>key(t?.id)!==null&&name(t.nazwa)&&Array.isArray(t.karty)&&t.karty.length>0&&t.karty.every(k=>name(k?.nazwa))&&new Set(t.karty.map(k=>k.nazwa)).size===t.karty.length)||
    new Set(talie.map(t=>key(t.id))).size!==talie.length||
    Object.values(posiadane).some(v=>typeof v!=="boolean"))return null;
 return collectionProgress(talie,roster,posiadane);
}
export function verifiedLeadershipSeasons(walki,archive,now){
 const seasons=[],ids=new Map(),conflicts=new Set();
 // Do not assign archival awards to modern accounts, even for equal nicknames.
 for(const s of Array.isArray(archive)?archive:[]){
  if(!Array.isArray(s?.walki)||!name(s.sezon)||timestamp(s.data)===null||timestamp(s.data)>now)continue;
  const k=String(s.data);
  if(ids.has(k)&&!same(ids.get(k),s))conflicts.add(k);
  else ids.set(k,s);
 }
 const currentIds=new Set(verifiedBattles(walki,now).rows.map(b=>b.id));
 const counts=new Map();
 for(const s of ids.values())for(const b of verifiedBattles(s.walki,timestamp(s.data)).rows)counts.set(b.id,(counts.get(b.id)||0)+1);
 for(const [k,s] of ids){
  if(conflicts.has(k))continue;
  const scan=verifiedBattles(s.walki,timestamp(s.data));
  if(scan.invalid||scan.rows.some(b=>currentIds.has(b.id)||counts.get(b.id)>1))continue;
  seasons.push({key:k,label:s.sezon,ts:timestamp(s.data),walki:s.walki});
 }
 seasons.sort((a,b)=>b.ts-a.ts);
 return seasons;
}
export function buildLeadership({walki,roster,archive,talie,posiadane,ready=false,now=Date.now()}={}){
 if(!ready||!Number.isFinite(now)||!Array.isArray(roster)||!Array.isArray(walki))return {ready:false,players:[],awards:[],seasons:[],excluded:0};
 const current=summarize(walki,roster,now);
 const collections=leadershipCollection(talie,roster,posiadane);
 const seasons=verifiedLeadershipSeasons(walki,archive,now).map(({key,label,ts,walki:rows})=>({key,label,ts,awards:leadershipAwards(summarize(rows,null,ts)).filter(a=>a.id==="don"||a.id==="record")}));
 const awards=leadershipAwards(current);
 if(collections?.total&&collections.stats.length){
  const max=collections.stats[0].kartyLacznie;
  if(max>0)for(const m of collections.stats.filter(m=>m.kartyLacznie===max))awards.push({id:"collector",title:"KOLEKCJONER",icon:"♦",memberId:m.id,name:m.nazwa,value:max,unit:"cards",rule:"Najwięcej kart z ukończonymi kręgami · kolekcja główna"});
 }
 const records=[...awards.filter(a=>a.id==="record").map(a=>({...a,season:"Aktualny sezon"})),
  ...seasons.flatMap(s=>s.awards.filter(a=>a.id==="record").map(a=>({...a,season:s.label})))];
 const max=records.length?Math.max(...records.map(a=>a.value)):null;
 return {ready:true,players:current.members,awards,seasons,records:records.filter(a=>a.value===max),excluded:current.excluded,collections};
}
