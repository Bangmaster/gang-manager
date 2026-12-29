// FAMILY V5: derived, read-only season results. No persistence or account merging.
import {summarize,verifiedBattles,cleanRows,usable,leadershipCollection,verifiedLeadershipSeasons,leadershipTrend} from "./leadership.mjs";
import {canonical,validDamage} from "./intelligence.mjs";
import {resolveWarStatistics} from "./warStatistics.mjs";
import {shiftDay,weekKey} from "./warWeek.mjs";
export {weekKey};
const family=(id,title,icon,rule,targets,unit)=>Object.freeze({id,title,icon,rule,targets:Object.freeze(targets),unit});
// Scale set 2026-12-29 from the owner's anonymous season summary: a full season has 26-34 battles,
// so every tier must be reachable within one season and legend stays for the very best.
export const LEGACY_FAMILIES=Object.freeze([
 family("war","Wojownik","⚔","Aktywne walki",[10,18,25,30],"walki"),
 family("streak","Niezłomny","⬟","Seria obecności",[5,10,20,28],"walki"),
 family("damage","Niszczyciel","✷","Suma poprawnych DMG",[50e6,150e6,400e6,1e9],"DMG"),
 family("record","Egzekutor","✦","Rekord DMG",[20e6,60e6,150e6,300e6],"DMG"),
 family("wins","Zwycięzca","♜","Obecność w wygranych walkach",[8,15,20,25],"walki"),
 family("priority","Elita","♛","Aktywność w ważnych walkach",[1,3,6,10],"walki"),
 family("circles","Kolekcjoner","♦","Ukończone kręgi",[2,3,4,6],"kręgi"),
 family("cards","Skarbiec","✧","Zebrane karty z kręgami",[300,450,600,900],"karty"),
 family("decks","Mistrz talii","▤","Zamknięte talie bieżącego kręgu",[3,6,10,15],"talie"),
 family("trend","Feniks","♨","Wzrost średniej DMG · 5 vs 5 wpisów",[25,75,200,500],"%")
]);
export const LEGACY_TIERS=Object.freeze(["Brązowa","Srebrna","Złota","Legendarna"]);
const numeric=n=>Number.isFinite(n)?n:null;
const max=values=>values.length?Math.max(...values):null;
const sum=values=>{const n=values.reduce((a,b)=>a+b,0);return values.every(Number.isSafeInteger)&&Number.isSafeInteger(n)?n:null;};
const pointsSum=values=>numeric(values.reduce((a,b)=>a+b,0));
// Only V5 uses independent evidence. Existing Hall and team trophy code retain their stricter contract.
const validKey=v=>typeof v==="string"&&v.trim()===v&&v.length>0?v:Number.isSafeInteger(v)?String(v):null;
const idFields=["memberId","identityManualMemberId","identityOverlapMemberId"];
const evidenceIds=g=>idFields.filter(k=>g?.[k]!=null).map(k=>validKey(g[k]));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// scalGraczy sets both flags for an overlap. Explicit conflict=false is a matching merged read,
// not an additional row; unspecified conflict remains unverified.
const v5DamageOk=g=>usable(g)||(g.duplikatOdczytu===true&&g.konfliktOdczytu===false&&!g.sugestiaNicku&&validDamage(g));
function v5Evidence(walki,roster,now){
 const scanned=verifiedBattles(walki,now),rawIds=new Map(),conflicts=new Set();
 // Do not rescue a valid-looking duplicate with a malformed counterpart.
 for(const w of walki){
  const k=validKey(w?.id);if(k===null)continue;
  if(rawIds.has(k)&&!same(rawIds.get(k),w))conflicts.add(k);else if(!rawIds.has(k))rawIds.set(k,w);
 }
 const membersByName=new Map(),memberIdCounts=new Map();
 for(const m of roster||[]){
  if(typeof m?.nazwa!=="string"||!m.nazwa.trim())continue;
  const k=canonical(m.nazwa),id=validKey(m.id),list=membersByName.get(k)||[];
  list.push({name:m.nazwa,id});membersByName.set(k,list);if(id!==null)memberIdCounts.set(id,(memberIdCounts.get(id)||0)+1);
 }
 const rows=[];
 for(const b of scanned.rows){
  if(conflicts.has(b.id))continue;
  const clean=cleanRows(b.w),idNames=new Map();
  for(const g of b.w.gracze){
   if(typeof g?.nazwa!=="string"||!g.nazwa.trim())continue;
   for(const id of evidenceIds(g).filter(v=>v!==null)){
    const names=idNames.get(id)||new Set();names.add(canonical(g.nazwa));idNames.set(id,names);
   }
  }
  const eligible=clean.rows.filter(g=>{
   if(g.sugestiaNicku)return false;
   const ids=evidenceIds(g);
   if(ids.includes(null)||new Set(ids).size>1||ids.some(id=>idNames.get(id)?.size>1))return false;
   const candidates=membersByName.get(canonical(g.nazwa))||[];
   if(candidates.length>1)return false;
   if(candidates.length===1){
    const m=candidates[0];
    if(m.name!==g.nazwa||m.id===null||memberIdCounts.get(m.id)!==1||ids.some(id=>id!==m.id))return false;
   }
   return true;
  });
  rows.push({...b,w:{...b.w,gracze:eligible},observations:clean.rows.length+clean.invalid});
 }
 return {rows,sourceInvalid:scanned.invalid+scanned.rows.filter(b=>conflicts.has(b.id)).length};
}
const v5Summary=(evidence,roster,now)=>{
 // Historical individual rankings use recorded names only. If a name has conflicting
 // explicit IDs in the archive, its individual metrics cannot be attributed safely.
 const idsByName=new Map();
 if(!roster)for(const b of evidence.rows)for(const g of b.w.gracze){
  const ids=idsByName.get(g.nazwa)||new Set();for(const id of evidenceIds(g))ids.add(id);idsByName.set(g.nazwa,ids);
 }
 const rows=evidence.rows.map(b=>roster?b.w:{...b.w,gracze:b.w.gracze.filter(g=>!(idsByName.get(g.nazwa)?.size>1))});
 return summarize(rows,roster,now,{independentAttendance:true,damageOk:v5DamageOk});
};
// Badges read the same recorded WALKI snapshot as Records: a doubtful reading never removes a player.
export function recordedBadgeValues(statistics){
 const runs=new Map();let importantKnown=false,resultKnown=false;
 for(const w of statistics.rows){
  const here=new Set();
  if(typeof w.wazna==="boolean")importantKnown=true;
  if(typeof w.wygrana==="boolean")resultKnown=true;
  for(const g of w.gracze)if(g.bylNaWalce===true){
   const r=runs.get(g.nazwa)||{run:0,best:0,wins:0,priority:0};
   here.add(g.nazwa);r.run++;r.best=Math.max(r.best,r.run);if(w.wygrana===true)r.wins++;if(w.wazna===true)r.priority++;runs.set(g.nazwa,r);
  }
  for(const [n,r] of runs)if(!here.has(n))r.run=0;
 }
 return new Map(statistics.wszyscy.map(g=>{
  const r=runs.get(g.nazwa),known=(g.obecnosciLacznie||0)+(g.nieobecnosciLacznie||0)>0,hits=g.historiaObr.map(h=>h.obr);
  return [g.nazwa,{war:known?g.obecnosciLacznie||0:null,streak:known?r?.best??0:null,damage:g.damageTotal,record:max(hits),
   wins:known&&resultKnown?r?.wins??0:null,priority:known&&importantKnown?r?.priority??0:null,trend:leadershipTrend(hits.map(damage=>({damage})),5).change}];
 }));
}
const playerAwards=(m,c)=>{
 const values=[m?.war,m?.streak,m?.damage,m?.record,m?.wins,m?.priority,c?c.krag-1:null,c?.kartyLacznie,c?.zamkniete,m?.trend];
 return LEGACY_FAMILIES.flatMap((f,i)=>f.targets.map((target,tier)=>{
  const value=numeric(values[i]);
  return {...f,tier,target,value,earned:value!==null&&value>=target,progress:value===null?null:Math.min(100,Math.max(0,value/target*100))};
 }));
};
const teamMetrics=(walki,now)=>{
 const scan=verifiedBattles(walki,now);
 if(scan.invalid||!scan.rows.length)return null;
 let streak=0,best=0,wins=0,losses=0,active=0,knownPresence=false;
 const dmg=[],presence=[];
 // A clean battle is required for a total; activity-only rows cannot silently contribute zero damage.
 for(const b of scan.rows){
  const w=b.w,r=cleanRows(w);
  if(w.wygrana===true){wins++;streak++;best=Math.max(best,streak);}
  else {if(w.wygrana===false)losses++;streak=0;}
  if(r.invalid||!r.rows.length)continue;
  const rows=r.rows.filter(g=>!g.konfliktOdczytu&&!g.sugestiaNicku&&!g.duplikatOdczytu);
  if(rows.length!==r.rows.length)continue;
  if(rows.every(usable)){const total=pointsSum(rows.map(g=>g.obrazenia));if(total!==null)dmg.push(total);}
  if(rows.some(g=>g.bylNaWalce===true||g.bylNaWalce===false)){
   knownPresence=true;const count=rows.filter(g=>g.bylNaWalce===true).length;
   presence.push(count);if(count>0)active++;
  }
 }
 return {battles:scan.rows.length,wins,losses,unknown:scan.rows.length-wins-losses,streak:wins+losses?best:null,damage:max(dmg),damageTotal:dmg.length?pointsSum(dmg):null,damageBattles:dmg.length,presence:max(presence),active:knownPresence?active:null};
};
const trophyDefs=[
 ["wins","Najwięcej zwycięstw","🏆","Wygrane z dostępnymi wynikami."],
 ["streak","Seria zwycięstw","⚔","Nieznany wynik przerywa serię."],
 ["damage","Rekord obrażeń","✷","Największa suma poprawnych zapisanych DMG w jednej walce."],
 ["presence","Pełna mobilizacja","⬟","Najwięcej potwierdzonych obecności w jednym zapisie walki."],
 ["cards","Potęga kolekcji","♦","Bieżąca liczba kart z uwzględnieniem kręgów. Nie archiwum."],
 ["active","Aktywne walki","♛","Walki z co najmniej jedną potwierdzoną obecnością."]
];
const bestNames=(players,score,eligible)=>{
 const rows=players.filter(eligible).map(p=>({name:p.name,value:score(p)})).filter(p=>Number.isFinite(p.value)&&p.value>0);
 const value=max(rows.map(p=>p.value));return value===null?null:{value,names:rows.filter(p=>p.value===value).map(p=>p.name).sort((a,b)=>a.localeCompare(b,"pl"))};
};
const topNames=(players,eligible)=>{
 const rows=players.filter(eligible).map(p=>({name:p.name,value:p.total})).filter(p=>Number.isFinite(p.value)&&p.value>0);
 return rows.map(p=>({...p,rank:1+rows.filter(q=>q.value>p.value).length})).filter(p=>p.rank<=3).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,"pl"));
};
function weeklyMetrics(rows,now){
 const baseline=teamMetrics(rows.map(b=>b.w),now);
 const results=[];let damageRows=0,observations=0,completeDamageBattles=0;
 for(const b of rows){
  const valid=b.w.gracze.filter(v5DamageOk),total=valid.length?pointsSum(valid.map(g=>g.obrazenia)):null;
  observations+=b.observations;
  if(total===null)continue;
  damageRows+=valid.length;
  const complete=valid.length===b.observations;
  if(complete)completeDamageBattles++;
  results.push({total,complete});
 }
 const damage=max(results.map(r=>r.total));
 return {...baseline,damage,damageTotal:results.length?pointsSum(results.map(r=>r.total)):null,damageBattles:results.length,
  damageRows,observations,completeDamageBattles,recordPartial:damage!==null&&results.some(r=>r.total===damage&&!r.complete)};
}
function weekIssues(season,evidence,summary,now){
 const weeks=new Map();
 for(const b of evidence.rows){const key=weekKey(b.ts),list=weeks.get(key)||[];list.push(b);weeks.set(key,list);}
 return [...weeks.entries()].map(([start,rows])=>{
  const metrics=weeklyMetrics(rows,season.ts);
  const players=summary.members.map(p=>{
   const current=p.points.filter(r=>weekKey(r.ts)===start),previous=p.points.filter(r=>weekKey(r.ts)<start);
   const comparison=current.length>=5&&previous.length>=5?leadershipTrend([...previous.slice(-5),...current.slice(-5)],5):null;
   return {name:p.name,points:current,total:current.length?pointsSum(current.map(r=>r.damage)):null,change:comparison?.change??null};
  });
  const hero=bestNames(players,p=>p.total,p=>p.points.length>=3);
  const progress=bestNames(players,p=>p.change,p=>p.change!==null&&p.change>0);
  return {key:season.key+":"+start,season:season.label,start,end:shiftDay(start,6),ongoing:start===weekKey(now),metrics,hero,progress,top:topNames(players,p=>p.points.length>=3),
   comparable:players.some(p=>Number.isFinite(p.change)),sourceInvalid:evidence.sourceInvalid};
 });
}
export function buildFamilyV5({walki,roster,archive,talie,posiadane,ready=false,now=Date.now(),statistics}={}){
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||!Number.isFinite(now)||!Number.isFinite(new Date(now).getTime()))return {ready:false,players:[],trophies:[],issues:[]};
 const currentEvidence=v5Evidence(walki,roster,now),summary=v5Summary(currentEvidence,roster,now),collections=leadershipCollection(talie,roster,posiadane);
 const peers=new Map((collections?.stats||[]).map(c=>[c.id,c]));
 const badges=recordedBadgeValues(resolveWarStatistics(statistics,{walki,roster,ready,now}));
 const players=summary.members.map(m=>({id:m.id,name:m.name,awards:playerAwards(badges.get(m.name),peers.get(m.id))}));
 const current={key:"current",label:"Bieżący sezon",ts:now,walki};
 const seasons=[current,...verifiedLeadershipSeasons(walki,archive,now)];
 const stats=seasons.map(s=>({key:s.key,label:s.label,metrics:teamMetrics(s.walki,s.ts)}));
 const cards=collections&&collections.stats.length?sum(collections.stats.map(s=>s.kartyLacznie)):null;
 const trophies=trophyDefs.map(([id,title,icon,rule])=>{
  const candidates=id==="cards"?[{key:"current",label:current.label,value:cards}]:stats.map(s=>({key:s.key,label:s.label,value:id==="wins"&&s.metrics&&s.metrics.wins+s.metrics.losses===0?null:s.metrics?.[id]??null}));
  const value=max(candidates.map(c=>c.value).filter(v=>Number.isFinite(v)&&v>0));
  return {id,title,icon,rule,value,seasons:value===null?[]:candidates.filter(c=>c.value===value).map(({key,label})=>({key,label}))};
 });
 const issues=seasons.flatMap(s=>{const current=s.key==="current",evidence=current?currentEvidence:v5Evidence(s.walki,null,s.ts);return weekIssues(s,evidence,current?summary:v5Summary(evidence,null,s.ts),now);}).sort((a,b)=>b.start.localeCompare(a.start)||Number(b.key.startsWith("current:"))-Number(a.key.startsWith("current:"))||a.key.localeCompare(b.key));
 return {ready:true,players,trophies,issues,excluded:currentEvidence.sourceInvalid+currentEvidence.rows.reduce((n,b)=>n+b.observations-b.w.gracze.length,0),archiveAvailable:Array.isArray(archive)};
}
