import {timestamp} from "../src/intelligence.mjs";
import {LEGACY_FAMILIES} from "../src/familyV5.mjs";
import {buildLeadership,leadershipCollection,leadershipTrend,summarize} from "../src/leadership.mjs";
import {buildWarStatistics} from "../src/warStatistics.mjs";
import {buildRecords} from "../src/familyRecords.mjs";
import {formatWarDamage} from "../src/walkiSeason.js";
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
export function parseBackup(text){
 let b;try{b=JSON.parse(text);}catch{throw Error("To nie jest prawidłowy plik JSON.");}
 if(!object(b)||!object(b.main)||!Array.isArray(b.main.walki)||!Array.isArray(b.main.czlonkowie))throw Error("To nie wygląda na pełny backup FAMILY 2.0 (BACKUP w aplikacji).");
 const m=b.main;
 return {walki:m.walki,roster:m.czlonkowie,archive:Array.isArray(m.archiwumWalk)?m.archiwumWalk:[],talie:m.talie??null,posiadane:m.posiadane??null,ready:true};
}
// Badge values from the recorded WALKI snapshot, in LEGACY_FAMILIES order for war badges.
export function badgeValues(stats){
 const runs=new Map();
 for(const w of stats.rows){
  const here=new Set();
  for(const g of w.gracze)if(g.bylNaWalce===true){here.add(g.nazwa);const r=runs.get(g.nazwa)||{run:0,best:0,wins:0,priority:0};r.run++;r.best=Math.max(r.best,r.run);if(w.wygrana===true)r.wins++;if(w.wazna===true)r.priority++;runs.set(g.nazwa,r);}
  for(const [n,r] of runs)if(!here.has(n))r.run=0;
 }
 return stats.wszyscy.map(g=>{const r=runs.get(g.nazwa),known=!!((g.obecnosciLacznie||0)+(g.nieobecnosciLacznie||0)),h=g.historiaObr;
  return {war:known?g.obecnosciLacznie||0:null,streak:known?r?.best??0:null,damage:g.damageTotal,record:h.length?Math.max(...h.map(x=>x.obr)):null,wins:known?r?.wins??0:null,priority:known?r?.priority??0:null,trend:leadershipTrend(h.map(x=>({damage:x.obr})),5).change};});
}
export const quantile=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),p=(s.length-1)*q,i=Math.floor(p);return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(p-i);};
export function nice(v){
 if(v<=10)return Math.max(1,Math.round(v));
 const e=10**Math.floor(Math.log10(v)),steps=[1,1.2,1.5,2,2.5,3,4,5,6,7.5,10];
 return Math.round(steps.reduce((b,x)=>Math.abs(x*e-v)<Math.abs(b*e-v)?x:b)*e);
}
// About 3/4 of players reach bronze, half silver, a fifth gold and only the very best legend.
export function propose(values){
 const v=values.filter(x=>Number.isFinite(x)&&x>0);
 if(v.length<8)return null;
 const out=[.25,.5,.8,.97].map(q=>nice(quantile(v,q)));
 for(let i=1;i<4;i++)if(out[i]<=out[i-1])out[i]=out[i-1]+(out[i-1]>10?nice(out[i-1]*.25):1);
 return out;
}
export function analyse(data){
 const now=Date.now(),records=buildRecords({...data,now}),current=buildWarStatistics({walki:data.walki,roster:data.roster,now});
 const seen=new Set(),old=data.archive.filter(s=>s&&Array.isArray(s.walki)&&timestamp(s.data)!==null&&!seen.has(s.data)&&seen.add(s.data)).map(s=>buildWarStatistics({walki:s.walki,roster:[],now})).filter(s=>s.rows.length>0);
 const c=leadershipCollection(data.talie,data.roster,data.posiadane),cards=(c?.stats||[]).map(s=>({circles:s.krag-1,cards:s.kartyLacznie,decks:s.zamkniete}));
 const cur=badgeValues(current),archived=old.map(badgeValues);
 const families=LEGACY_FAMILIES.map(f=>{
  const collection=["circles","cards","decks"].includes(f.id),pick=rows=>rows.map(r=>r[f.id]).filter(Number.isFinite);
  const here=pick(collection?cards:cur),sets=collection?[]:archived.map(pick);
  // Finished seasons set the scale; the running one only when there is nothing else.
  const pool=sets.flat().filter(x=>x>0).length>=8?sets.flat():here,fit=propose(pool);
  // The owner asked to raise thresholds, so none may get easier; growth in % does not depend on the DMG scale.
  const next=f.id==="trend"?[...f.targets]:fit&&fit.map((x,i)=>Math.max(x,f.targets[i]));
  const show=v=>f.unit==="DMG"?formatWarDamage(v):v.toLocaleString("pl-PL",{maximumFractionDigits:1})+(f.unit==="%"?"%":"");
  const count=t=>t.map(x=>here.filter(v=>v>=x).length);
  return {id:f.id,title:f.title,rule:f.rule,show,old:[...f.targets],next,oldCount:count(f.targets),nextCount:next&&count(next),here,sets};
 });
 const direct=current.rows.reduce((n,w)=>n+w.gracze.reduce((s,g)=>s+(g.damageKnown?g.obrazenia:0),0),0),shown=current.wszyscy.reduce((n,g)=>n+(g.damageTotal??0),0);
 const strict=summarize(data.walki,data.roster,now),hall=buildLeadership({...data,now});
 const check={ok:Math.abs(direct-shown)<1&&Math.abs(direct-(records.seasons[0].damage??0))<1,
  oldPlayers:hall.excluded?0:strict.members.filter(m=>m.invalid===0&&m.points.length>=3).length,newPlayers:records.players.find(r=>r.id==="don").rows.length};
 const line=(a,show)=>a.length?[a.length,...[0,.25,.5,.75,1].map(q=>show(quantile(a,q)))].join(" | "):"brak";
 const summary=["FAMILY PROGI v1",
  "Gracze w kartotece: "+data.roster.length+"; walki teraz: "+current.rows.length+"; walki w archiwach: "+(old.map(s=>s.rows.length).join(", ")||"brak"),
  "Sumy DMG zgodne: "+(check.ok?"tak":"NIE")+"; ranking DMG dawniej/teraz: "+check.oldPlayers+"/"+check.newPlayers+"; pominięte całe walki: "+records.skipped,
  "Kolumny: ile osób | min | 25% | środek | 75% | max",
  ...families.flatMap(f=>["","["+f.title+"]","teraz: "+line(f.here,f.show),...f.sets.map((s,i)=>"archiwum "+(i+1)+": "+line(s,f.show)),
   "progi dziś: "+f.old.map(f.show).join(" / ")+" -> osoby "+f.oldCount.join("/"),"propozycja: "+(f.next?f.next.map(f.show).join(" / ")+" -> osoby "+f.nextCount.join("/"):"za mało danych")])].join("\n");
 return {families,check,summary};
}
