import {timestamp} from "../src/intelligence.mjs";
import {LEGACY_FAMILIES,buildFamilyV5,recordedBadgeValues} from "../src/familyV5.mjs";
import {buildLeadership,leadershipCollection,summarize} from "../src/leadership.mjs";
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
const badgeValues=stats=>[...recordedBadgeValues(stats).values()];
const OLD={war:[10,25,50,100],streak:[5,10,20,40],damage:[5e6,20e6,50e6,100e6],record:[5e5,1e6,2e6,5e6],wins:[5,15,30,60],podium:null,circles:[1,3,5,10],cards:[100,250,500,1000],decks:[3,6,10,15],trend:[10,25,50,100]};
export const quantile=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),p=(s.length-1)*q,i=Math.floor(p);return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(p-i);};
export function analyse(data){
 const now=Date.now(),records=buildRecords({...data,now}),current=buildWarStatistics({walki:data.walki,roster:data.roster,now});
 const seen=new Set(),old=data.archive.filter(s=>s&&Array.isArray(s.walki)&&timestamp(s.data)!==null&&!seen.has(s.data)&&seen.add(s.data)).map(s=>buildWarStatistics({walki:s.walki,roster:[],now})).filter(s=>s.rows.length>0);
 const c=leadershipCollection(data.talie,data.roster,data.posiadane),cards=(c?.stats||[]).map(s=>({circles:s.krag-1,cards:s.kartyLacznie,decks:s.zamkniete}));
 const cur=badgeValues(current),archived=old.map(badgeValues);
 const families=LEGACY_FAMILIES.map(f=>{
  const collection=["circles","cards","decks"].includes(f.id),pick=rows=>rows.map(r=>r[f.id]).filter(Number.isFinite);
  const here=pick(collection?cards:cur),sets=collection?[]:archived.map(pick);
  const next=f.targets,old=OLD[f.id];
  const show=v=>f.unit==="DMG"?formatWarDamage(v):v.toLocaleString("pl-PL",{maximumFractionDigits:1})+(f.unit==="%"?"%":"");
  const count=t=>t.map(x=>here.filter(v=>v>=x).length);
  return {id:f.id,title:f.title,rule:f.rule,show,old,next,oldCount:old&&count(old),nextCount:count(next),setCounts:sets.map(v=>next.map(x=>v.filter(y=>y>=x).length)),here,sets};
 });
 const direct=current.rows.reduce((n,w)=>n+w.gracze.reduce((s,g)=>s+(g.damageKnown?g.obrazenia:0),0),0),shown=current.wszyscy.reduce((n,g)=>n+(g.damageTotal??0),0);
 const strict=summarize(data.walki,data.roster,now),hall=buildLeadership({...data,now});
 const weekly=buildFamilyV5({...data,now}).issues.filter(i=>i.key.startsWith("current:")).reduce((n,i)=>n+(i.metrics.damageTotal??0),0);
 const check={ok:Math.abs(direct-weekly)<1&&Math.abs(direct-shown)<1&&Math.abs(direct-(records.seasons[0].damage??0))<1,
  oldPlayers:hall.excluded?0:strict.members.filter(m=>m.invalid===0&&m.points.length>=3).length,newPlayers:records.players.find(r=>r.id==="don").rows.length};
 const line=(a,show)=>a.length?[a.length,...[0,.25,.5,.75,1].map(q=>show(quantile(a,q)))].join(" | "):"brak";
 const summary=["FAMILY PROGI v3",
  "Gracze w kartotece: "+data.roster.length+"; walki teraz: "+current.rows.length+"; walki w archiwach: "+(old.map(s=>s.rows.length).join(", ")||"brak"),
  "Sumy DMG zgodne: "+(check.ok?"tak":"NIE")+"; ranking DMG dawniej/teraz: "+check.oldPlayers+"/"+check.newPlayers+"; pominięte całe walki: "+records.skipped,
  "Kolumny: ile osób | min | 25% | środek | 75% | max",
  ...families.flatMap(f=>["","["+f.title+"]","teraz: "+line(f.here,f.show),...f.sets.map((s,i)=>"archiwum "+(i+1)+": "+line(s,f.show)),
   f.old?"stare progi: "+f.old.map(f.show).join(" / ")+" -> osoby "+f.oldCount.join("/"):"stare progi: brak, nowa zasada","nowe progi: "+f.next.map(f.show).join(" / ")+" -> osoby "+f.nextCount.join("/")+(f.setCounts.length?"; w archiwach "+f.setCounts.map(c=>c.join("/")).join(", "):"")])].join("\n");
 return {families,check,summary};
}
