// FAMILY V5: derived, read-only season results. No persistence or account merging.
import {summarize,verifiedBattles,cleanRows,usable,leadershipCollection,verifiedLeadershipSeasons,leadershipTrend} from "./leadership.mjs";
import {timestamp} from "./intelligence.mjs";
import {resolveWarStatistics,topThreeCount} from "./warStatistics.mjs";
import {seasonList} from "./familySeasons.mjs";
import {shiftDay,weekKey} from "./warWeek.mjs";
export {weekKey};
const family=(id,title,icon,rule,targets,unit)=>Object.freeze({id,title,icon,rule,targets:Object.freeze(targets),unit});
// Scale set 2026-12-29 from the owner's anonymous season summary: a full season has 26-34 battles,
// so every tier must be reachable within one season and legend stays for the very best.
export const LEGACY_FAMILIES=Object.freeze([
 family("war","Wojownik","⚔","Aktywne walki",[10,18,25,30],"walki"),
 family("streak","Niezłomny","⬟","Seria obecności",[5,10,20,28],"walki"),
 family("damage","Niszczyciel","✷","Suma DMG w sezonie",[50e6,150e6,400e6,1e9],"DMG"),
 family("record","Egzekutor","✦","Rekord DMG",[20e6,60e6,150e6,300e6],"DMG"),
 family("wins","Zwycięzca","♜","Obecność w wygranych walkach",[8,15,20,25],"walki"),
 family("podium","Elita","♛","Miejsca w TOP 3 walki",[1,5,10,20],"miejsca"),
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
// Badges read the same recorded WALKI snapshot as Records: a doubtful reading never removes a player.
export function recordedBadgeValues(statistics){
 const runs=new Map();let resultKnown=false;
 for(const w of statistics.rows){
  const here=new Set();
  if(typeof w.wygrana==="boolean")resultKnown=true;
  for(const g of w.gracze)if(g.bylNaWalce===true){
   const r=runs.get(g.nazwa)||{run:0,best:0,wins:0};
   here.add(g.nazwa);r.run++;r.best=Math.max(r.best,r.run);if(w.wygrana===true)r.wins++;runs.set(g.nazwa,r);
  }
  for(const [n,r] of runs)if(!here.has(n))r.run=0;
 }
 return new Map(statistics.wszyscy.map(g=>{
  const r=runs.get(g.nazwa),known=(g.obecnosciLacznie||0)+(g.nieobecnosciLacznie||0)>0,hits=g.historiaObr.map(h=>h.obr);
  return [g.nazwa,{war:known?g.obecnosciLacznie||0:null,streak:known?r?.best??0:null,damage:g.damageTotal,record:max(hits),
   wins:known&&resultKnown?r?.wins??0:null,podium:topThreeCount(g),trend:leadershipTrend(hits.map(damage=>({damage})),5).change}];
 }));
}
const playerAwards=(m,c)=>{
 const values=[m?.war,m?.streak,m?.damage,m?.record,m?.wins,m?.podium,c?c.krag-1:null,c?.kartyLacznie,c?.zamkniete,m?.trend];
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
const bestNames=(players,score)=>{
 const rows=players.map(p=>({name:p.name,value:score(p)})).filter(p=>Number.isFinite(p.value)&&p.value>0);
 const value=max(rows.map(p=>p.value));return value===null?null:{value,names:rows.filter(p=>p.value===value).map(p=>p.name).sort((a,b)=>a.localeCompare(b,"pl"))};
};
const topNames=players=>{
 const rows=players.map(p=>({name:p.name,value:p.total})).filter(p=>Number.isFinite(p.value)&&p.value>0);
 return rows.map(p=>({...p,rank:1+rows.filter(q=>q.value>p.value).length})).filter(p=>p.rank<=3).sort((a,b)=>a.rank-b.rank||a.name.localeCompare(b.name,"pl"));
};
// FAMILY TIMES reads the recorded WALKI rows of one season. Nobody is left out;
// rows without recorded DMG are counted as missing, never as zero.
function weeklyMetrics(rows){
 let wins=0,losses=0,damageRows=0,observations=0,completeDamageBattles=0;const results=[];
 for(const w of rows){
  const known=w.gracze.filter(g=>g.damageKnown),complete=known.length===w.gracze.length;
  if(w.wygrana===true)wins++;else if(w.wygrana===false)losses++;
  observations+=w.gracze.length;
  if(!known.length)continue;
  damageRows+=known.length;if(complete)completeDamageBattles++;
  results.push({total:pointsSum(known.map(g=>g.obrazenia)),complete});
 }
 const damage=max(results.map(r=>r.total));
 return {battles:rows.length,wins,losses,unknown:rows.length-wins-losses,damage,damageTotal:results.length?pointsSum(results.map(r=>r.total)):null,damageBattles:results.length,
  damageRows,observations,completeDamageBattles,recordPartial:damage!==null&&results.some(r=>r.total===damage&&!r.complete)};
}
function weekIssues(season,now){
 const weeks=new Map(),known=new Map();
 // Calendar conversion once per battle, not once per player.
 const weekOf=data=>{if(!known.has(data))known.set(data,weekKey(timestamp(data)));return known.get(data);};
 for(const w of season.statistics.rows){const key=weekOf(w.data),list=weeks.get(key)||[];list.push(w);weeks.set(key,list);}
 const history=season.statistics.wszyscy.map(g=>({name:g.nazwa,points:g.historiaObr.map(h=>({week:weekOf(h.data),damage:h.obr}))}));
 return [...weeks.entries()].map(([start,rows])=>{
  const players=history.map(p=>{
   const current=p.points.filter(r=>r.week===start),previous=p.points.filter(r=>r.week<start);
   const comparison=current.length>=5&&previous.length>=5?leadershipTrend([...previous.slice(-5),...current.slice(-5)],5):null;
   return {name:p.name,total:current.length?pointsSum(current.map(r=>r.damage)):null,change:comparison?.change??null};
  });
  return {key:season.key+":"+start,season:season.label,start,end:shiftDay(start,6),ongoing:start===weekKey(now),metrics:weeklyMetrics(rows),
   hero:bestNames(players,p=>p.total),progress:bestNames(players,p=>p.change),top:topNames(players),
   comparable:players.some(p=>Number.isFinite(p.change)),sourceInvalid:season.skipped};
 });
}
export function buildFamilyV5({walki,roster,archive,talie,posiadane,ready=false,now=Date.now(),statistics}={}){
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||!Number.isFinite(now)||!Number.isFinite(new Date(now).getTime()))return {ready:false,players:[],trophies:[],issues:[]};
 const war=resolveWarStatistics(statistics,{walki,roster,ready,now}),summary=summarize(walki,roster,now),collections=leadershipCollection(talie,roster,posiadane);
 const peers=new Map((collections?.stats||[]).map(c=>[c.id,c]));
 const badges=recordedBadgeValues(war);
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
 const issues=seasonList(war,walki,archive,now).flatMap(s=>weekIssues(s,now)).sort((a,b)=>b.start.localeCompare(a.start)||Number(b.key.startsWith("current:"))-Number(a.key.startsWith("current:"))||a.key.localeCompare(b.key));
 return {ready:true,players,trophies,issues,archiveAvailable:Array.isArray(archive)};
}
