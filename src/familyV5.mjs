// FAMILY V5: derived, read-only season results. No persistence or account merging.
import {summarize,verifiedBattles,cleanRows,usable,leadershipCollection,verifiedLeadershipSeasons} from "./leadership.mjs";
const family=(id,title,icon,rule,targets,unit)=>Object.freeze({id,title,icon,rule,targets:Object.freeze(targets),unit});
export const LEGACY_FAMILIES=Object.freeze([
 family("war","Wojownik","⚔","Aktywne walki",[10,25,50,100],"walki"),
 family("streak","Niezłomny","⬟","Seria obecności",[5,10,20,40],"walki"),
 family("damage","Niszczyciel","✷","Suma poprawnych DMG",[5e6,20e6,50e6,100e6],"DMG"),
 family("record","Egzekutor","✦","Rekord DMG",[5e5,1e6,2e6,5e6],"DMG"),
 family("wins","Zwycięzca","♜","Obecność w wygranych walkach",[5,15,30,60],"walki"),
 family("priority","Elita","♛","Aktywność w ważnych walkach",[5,10,20,40],"walki"),
 family("circles","Kolekcjoner","♦","Ukończone kręgi",[1,3,5,10],"kręgi"),
 family("cards","Skarbiec","✧","Zebrane karty z kręgami",[100,250,500,1000],"karty"),
 family("decks","Mistrz talii","▤","Zamknięte talie bieżącego kręgu",[3,6,10,15],"talie"),
 family("trend","Feniks","♨","Wzrost średniej DMG · 5 vs 5 wpisów",[10,25,50,100],"%")
]);
export const LEGACY_TIERS=Object.freeze(["Brązowa","Srebrna","Złota","Legendarna"]);
const numeric=n=>Number.isFinite(n)?n:null;
const max=values=>values.length?Math.max(...values):null;
const sum=values=>{const n=values.reduce((a,b)=>a+b,0);return values.every(Number.isSafeInteger)&&Number.isSafeInteger(n)?n:null;};
const pointsSum=values=>numeric(values.reduce((a,b)=>a+b,0));
const playerAwards=(m,c,excluded)=>{
 // Unknown or conflicting identity/results do not turn into zero.
 const known=!excluded&&!m.invalid&&m.known>0,damage=!excluded&&!m.invalid&&m.points.length>0;
 const completedWins=known&&m.attendance.some(a=>a.status===true&&typeof a.won==="boolean")?m.attendance.filter(a=>a.status===true&&a.won===true).length:null;
 const priority=known&&m.attendance.some(a=>a.status===true&&typeof a.important==="boolean")?m.attendance.filter(a=>a.status===true&&a.important===true).length:null;
 const values=[known?m.present:null,known?m.best:null,damage?m.total:null,damage?m.record:null,completedWins,priority,c?c.krag-1:null,c?.kartyLacznie??null,c?.zamkniete??null,damage?m.trends[0].change:null];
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
const dateFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Warsaw",year:"numeric",month:"2-digit",day:"2-digit"});
const isoDate=ts=>{const parts=Object.fromEntries(dateFmt.formatToParts(ts).map(p=>[p.type,p.value]));return parts.year+"-"+parts.month+"-"+parts.day;};
const shiftDay=(day,n)=>new Date(Date.parse(day+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
export function weekKey(ts){const day=isoDate(ts);return shiftDay(day,-((new Date(day+"T00:00:00Z").getUTCDay()+6)%7));}
const bestNames=(players,score,eligible)=>{
 const rows=players.filter(p=>p.invalid===0&&eligible(p)).map(p=>({name:p.name,value:score(p)})).filter(p=>Number.isFinite(p.value)&&p.value>0);
 const value=max(rows.map(p=>p.value));return value===null?null:{value,names:rows.filter(p=>p.value===value).map(p=>p.name).sort((a,b)=>a.localeCompare(b,"pl"))};
};
function weekIssues(season,roster,now){
 const scan=verifiedBattles(season.walki,season.ts);
 if(scan.invalid)return [];
 const weeks=new Map();
 for(const b of scan.rows){const key=weekKey(b.ts),list=weeks.get(key)||[];list.push(b.w);weeks.set(key,list);}
 return [...weeks.entries()].map(([start,rows])=>{
  const metrics=teamMetrics(rows,season.ts),s=summarize(rows,roster,season.ts);
  const hero=s.excluded?null:bestNames(s.members,p=>p.total,p=>p.points.length>=3);
  const progress=s.excluded?null:bestNames(s.members,p=>p.trends[0].change,p=>p.trends[0].change>0);
  return {key:season.key+":"+start,season:season.label,start,end:shiftDay(start,6),ongoing:start===weekKey(now),metrics,hero,progress};
 });
}
export function buildFamilyV5({walki,roster,archive,talie,posiadane,ready=false,now=Date.now()}={}){
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster)||!Number.isFinite(now)||!Number.isFinite(new Date(now).getTime()))return {ready:false,players:[],trophies:[],issues:[]};
 const summary=summarize(walki,roster,now),collections=leadershipCollection(talie,roster,posiadane);
 const peers=new Map((collections?.stats||[]).map(c=>[c.id,c]));
 const players=summary.members.map(m=>({id:m.id,name:m.name,awards:playerAwards(m,peers.get(m.id),summary.excluded)}));
 const current={key:"current",label:"Bieżący sezon",ts:now,walki};
 const seasons=[current,...verifiedLeadershipSeasons(walki,archive,now)];
 const stats=seasons.map(s=>({key:s.key,label:s.label,metrics:teamMetrics(s.walki,s.ts)}));
 const cards=collections&&collections.stats.length?sum(collections.stats.map(s=>s.kartyLacznie)):null;
 const trophies=trophyDefs.map(([id,title,icon,rule])=>{
  const candidates=id==="cards"?[{key:"current",label:current.label,value:cards}]:stats.map(s=>({key:s.key,label:s.label,value:id==="wins"&&s.metrics&&s.metrics.wins+s.metrics.losses===0?null:s.metrics?.[id]??null}));
  const value=max(candidates.map(c=>c.value).filter(v=>Number.isFinite(v)&&v>0));
  return {id,title,icon,rule,value,seasons:value===null?[]:candidates.filter(c=>c.value===value).map(({key,label})=>({key,label}))};
 });
 const issues=seasons.flatMap(s=>weekIssues(s,s.key==="current"?roster:null,now)).sort((a,b)=>b.start.localeCompare(a.start)||Number(b.key.startsWith("current:"))-Number(a.key.startsWith("current:"))||a.key.localeCompare(b.key));
 return {ready:true,players,trophies,issues,excluded:summary.excluded,archiveAvailable:Array.isArray(archive)};
}
