// Records section: read-only rankings over the same recorded snapshot as WALKI.
// A doubtful reading never removes a player; a value that was not recorded is not a zero.
import {timestamp} from "./intelligence.mjs";
import {resolveWarStatistics,topThreeCount} from "./warStatistics.mjs";
import {seasonList} from "./familySeasons.mjs";
import {smartWarRanking,statystykiWarRoom} from "./walkiSeason.js";
import {leadershipCollection,leadershipTrend} from "./leadership.mjs";
import {levelProvisional} from "./levelProgress.mjs";
import {weekKey} from "./warWeek.mjs";

const byName=(a,b)=>a.name.localeCompare(b.name,"pl");
const finite=rows=>rows.filter(r=>Number.isFinite(r.value)&&r.value>0);
// Equal values share a rank, as in WALKI (1, 2, 2, 4).
export function rankRows(rows){
 const sorted=finite(rows).sort((a,b)=>b.value-a.value||byName(a,b));
 let rank=0;
 return sorted.map((r,i)=>{if(i===0||r.value!==sorted[i-1].value)rank=i+1;return {...r,rank};});
}
const def=(id,title,subtitle,unit,rule)=>Object.freeze({id,title,subtitle,unit,rule});
export const PLAYER_RECORDS=Object.freeze([
 def("don","Suma DMG","Wszystkie walki sezonu razem","damage","Suma DMG ze wszystkich walk sezonu."),
 def("record","Egzekutor","Najmocniejszy wynik w jednej walce","damage","Najwyższe DMG gracza w pojedynczej walce."),
 def("average","Snajper","Średnie DMG na walkę","damage","Suma DMG podzielona przez liczbę walk z zapisanym DMG."),
 def("priority","Mistrz ważnych walk","DMG w ważnych walkach","damage","Suma DMG z walk oznaczonych jako ważne."),
 def("podium","Elita","Miejsca w TOP 3 walki","times","Ile razy gracz był w pierwszej trójce DMG walki."),
 def("progress","Feniks","Wzrost średniego DMG","pct","5 ostatnich zapisów DMG w porównaniu z 5 wcześniejszymi."),
 def("presence","Weteran","Najwięcej obecności","battles","Walki z zaznaczoną obecnością."),
 def("attendance","Pewniak","Frekwencja","share","Obecności podzielone przez obecności i nieobecności. Usprawiedliwienia i braki się nie liczą."),
 def("streak","Niezłomny","Najdłuższa seria obecności","battles","Walki z obecnością z rzędu. Nieobecność, usprawiedliwienie i brak wpisu przerywają serię."),
 def("wins","Zwycięzca","Obecność w wygranych walkach","battles","Wygrane walki z zaznaczoną obecnością."),
 def("shields","Kruszyciel","Zdjęte tarcze","shields","Suma zdjętych tarcz z walk sezonu."),
 def("level","Rakieta","Zdobyte poziomy","levels","Różnica między pierwszym i ostatnim odczytem poziomu, jak w Walkach.")
]);
export const COLLECTION_RECORDS=Object.freeze([
 def("collector","Kolekcjoner","Karty razem z ukończonymi kręgami","cards","Główna kolekcja, stan na teraz."),
 def("decks","Mistrz talii","Zamknięte talie bieżącego kręgu","decks","Główna kolekcja, stan na teraz."),
 def("circles","Weteran kręgów","Ukończone kręgi","circles","Zapisany krąg minus jeden.")
]);

function battleFacts(rows){
 const players=new Map(),battles=[];let winRun=0,bestWinRun=0,decided=0;
 for(const w of rows){
  const known=w.gracze.filter(g=>g.damageKnown),here=new Set();
  let marked=false;
  for(const g of w.gracze){
   const p=players.get(g.nazwa)||{hit:null,run:0,best:0,wins:0,priority:null};
   if(g.damageKnown&&(!p.hit||g.obrazenia>p.hit.value))p.hit={value:g.obrazenia,battle:w.nazwa||"Walka",data:w.data};
   if(g.damageKnown&&w.wazna===true)p.priority=(p.priority??0)+g.obrazenia;
   if([true,false,"U"].includes(g.bylNaWalce))marked=true;
   if(g.bylNaWalce===true){here.add(g.nazwa);p.run++;p.best=Math.max(p.best,p.run);if(w.wygrana===true)p.wins++;}
   players.set(g.nazwa,p);
  }
  // A missing row is unknown, so it cannot extend a streak.
  for(const [n,p] of players)if(!here.has(n))p.run=0;
  if(w.wygrana===true){winRun++;bestWinRun=Math.max(bestWinRun,winRun);}else winRun=0;
  if(typeof w.wygrana==="boolean")decided++;
  battles.push({id:w.id,name:w.nazwa||"Walka",data:w.data,won:w.wygrana,damage:known.length?known.reduce((s,g)=>s+g.obrazenia,0):null,present:marked?here.size:null});
 }
 return {players,battles,winStreak:decided?bestWinRun:null};
}
const times=n=>n===1?"walki":"walk";
export function playerRecords(statistics,facts=battleFacts(statistics.rows)){
 const of=g=>facts.players.get(g.nazwa);
 const viaWalki=new Map(["damage","average","attendance","shields","level"].map(c=>[c,new Map(smartWarRanking(statistics.wszyscy,c).map(r=>[r.g.nazwa,r.value]))]));
 const recorded=c=>g=>viaWalki.get(c).get(g.nazwa);
 const value={
  don:recorded("damage"),average:recorded("average"),attendance:recorded("attendance"),shields:recorded("shields"),level:recorded("level"),
  record:g=>of(g)?.hit?.value,priority:g=>of(g)?.priority,podium:topThreeCount,
  progress:g=>leadershipTrend(g.historiaObr.map(h=>({damage:h.obr})),5).change,
  presence:g=>g.obecnosciLacznie,streak:g=>of(g)?.best,wins:g=>of(g)?.wins
 };
 const note={
  don:g=>"z "+g.damageSamples+" "+times(g.damageSamples),average:g=>"z "+g.damageSamples+" "+times(g.damageSamples),
  record:g=>of(g).hit.battle,
  attendance:g=>(g.obecnosciLacznie||0)+" z "+((g.obecnosciLacznie||0)+(g.nieobecnosciLacznie||0)),
  level:g=>levelProvisional(g.levelStats)?"odczyt do potwierdzenia":""
 };
 return PLAYER_RECORDS.map(d=>({...d,rows:rankRows(statistics.wszyscy.map(g=>({name:g.nazwa,value:value[d.id](g),g}))).map(({g,...r})=>({...r,note:note[d.id]?.(g)??""}))}));
}
export function collectionRecords(talie,roster,posiadane){
 const c=leadershipCollection(talie,roster,posiadane);
 if(!c)return COLLECTION_RECORDS.map(d=>({...d,rows:[]}));
 const value={collector:s=>s.kartyLacznie,decks:s=>s.zamkniete,circles:s=>s.krag-1};
 return COLLECTION_RECORDS.map(d=>({...d,rows:rankRows(c.stats.map(s=>({name:s.nazwa,value:value[d.id](s)}))).map(r=>({...r,note:""}))}));
}
const top=(rows,n=10)=>rankRows(rows).filter(r=>r.rank<=n).slice(0,n);
const AWARDS=[["don","DON FAMILY","♛"],["record","EGZEKUTOR","⚔"],["streak","NIEZŁOMNY","⬟"],["progress","FENIKS","✦"]];
// Titles for COMMAND and the player dossier: first places of the same rankings as Records.
// memberId is null for a recorded nick that is no longer in the roster.
export function recordedAwards(statistics,roster=[]){
 const ids=new Map((Array.isArray(roster)?roster:[]).map(m=>[m?.nazwa,m?.id])),records=new Map(playerRecords(statistics).map(r=>[r.id,r]));
 // A title for a series needs at least five battles, otherwise every Monday crowns everybody.
 return AWARDS.flatMap(([id,title,icon])=>{const r=records.get(id);return r.rows.filter(x=>x.rank===1&&(id!=="streak"||x.value>=5)).map(x=>({id,title,icon,memberId:ids.get(x.name)??null,name:x.name,value:x.value,unit:r.unit,rule:r.rule}));});
}
export function collectorAwards(talie,roster,posiadane){
 const r=collectionRecords(talie,roster,posiadane).find(x=>x.id==="collector");
 return r.rows.filter(x=>x.rank===1).map(x=>({id:"collector",title:"KOLEKCJONER",icon:"♦",memberId:roster.find(m=>m.nazwa===x.name)?.id??null,name:x.name,value:x.value,unit:r.unit,rule:"Najwięcej kart z ukończonymi kręgami."}));
}
export function buildRecords({walki,roster,archive,talie,posiadane,ready=false,now=Date.now(),statistics}={}){
 if(!ready||!Array.isArray(walki)||!Array.isArray(roster))return {ready:false,players:[],collection:[],gang:null,seasons:[]};
 const current=resolveWarStatistics(statistics,{walki,roster,ready,now});
 const seasons=seasonList(current,walki,archive,current.now).map(s=>{
  const facts=battleFacts(s.statistics.rows),war=statystykiWarRoom(s.statistics.rows);
  const damages=facts.battles.map(b=>b.damage).filter(Number.isFinite),present=facts.battles.map(b=>b.present).filter(Number.isFinite);
  return {...s,facts,records:playerRecords(s.statistics,facts),battles:war.walki,wins:war.wygrane,losses:war.przegrane,unknown:war.nieznane,winRate:war.skutecznosc,
   damage:damages.length?damages.reduce((a,b)=>a+b,0):null,winStreak:facts.winStreak,present:present.length?Math.max(...present):null};
 });
 const weeks=new Map();
 for(const s of seasons)for(const b of s.facts.battles){
  if(b.damage===null)continue;
  const start=weekKey(timestamp(b.data)),k=s.key+":"+start,w=weeks.get(k)||{name:start.split("-").reverse().join("."),value:0,season:s.label,battles:0};
  w.value+=b.damage;w.battles++;weeks.set(k,w);
 }
 const bySeason=pick=>top(seasons.map(s=>({name:s.label,value:pick(s),note:""})));
 // Names stay exactly as recorded; an old nickname is never joined with a present account.
 const hits=new Map();
 for(const s of seasons)for(const [name,p] of s.facts.players)if(p.hit&&(!hits.has(name)||hits.get(name).value<p.hit.value))hits.set(name,{name,value:p.hit.value,note:p.hit.battle+" · "+s.label});
 const gang=[
  {id:"battles",title:"Najmocniejsze walki",subtitle:"DMG całego gangu w jednej walce",unit:"damage",rule:"Suma zapisanych DMG w walce.",
   rows:top(seasons.flatMap(s=>s.facts.battles.map(b=>({name:b.name,value:b.damage,note:[b.won===true?"Wygrana":b.won===false?"Przegrana":"",s.label].filter(Boolean).join(" · ")}))))},
  {id:"hits",title:"Rekordziści wszech czasów",subtitle:"Najlepszy wynik gracza ze wszystkich sezonów",unit:"damage",rule:"Nick dokładnie z zapisu walki, bez łączenia dawnych nicków z obecnymi.",rows:top([...hits.values()])},
  {id:"season-damage",title:"Najlepsze sezony graczy",subtitle:"DMG gracza w jednym sezonie",unit:"damage",rule:"Suma DMG gracza osobno w każdym sezonie.",
   rows:top(seasons.flatMap(s=>s.records.find(r=>r.id==="don").rows.map(r=>({name:r.name,value:r.value,note:s.label}))))},
  {id:"weeks",title:"Najmocniejsze tygodnie",subtitle:"DMG gangu od poniedziałku do niedzieli",unit:"damage",rule:"Suma zapisanych DMG z walk tygodnia, osobno w każdym sezonie.",
   rows:top([...weeks.values()].map(w=>({name:"od "+w.name,value:w.value,note:w.battles+" "+(w.battles===1?"walka":w.battles%10>=2&&w.battles%10<=4&&!(w.battles%100>=12&&w.battles%100<=14)?"walki":"walk")+" · "+w.season})))},
  {id:"wins",title:"Wygrane w sezonie",subtitle:"Które sezony były najlepsze",unit:"battles",rule:"Wygrane z zapisanym wynikiem.",rows:bySeason(s=>s.wins)},
  {id:"win-streak",title:"Serie zwycięstw",subtitle:"Wygrane z rzędu w sezonie",unit:"battles",rule:"Przegrana i brak wyniku przerywają serię.",rows:bySeason(s=>s.winStreak)},
  {id:"mobilization",title:"Pełna mobilizacja",subtitle:"Najwięcej obecnych w jednej walce",unit:"people",rule:"Obecności zaznaczone w zapisie walki.",rows:bySeason(s=>s.present)}
 ];
 const totals={battles:seasons.reduce((n,s)=>n+s.battles,0),wins:seasons.reduce((n,s)=>n+s.wins,0),damage:seasons.some(s=>s.damage!==null)?seasons.reduce((n,s)=>n+(s.damage??0),0):null,seasons:seasons.filter(s=>s.battles>0).length};
 return {ready:true,players:seasons[0].records,collection:collectionRecords(talie,roster,posiadane),gang,totals,skipped:seasons.reduce((n,s)=>n+s.skipped,0),
  seasons:seasons.map(({facts,statistics:_,records,...s})=>({...s,records:records.filter(r=>["don","record","average"].includes(r.id))}))};
}
