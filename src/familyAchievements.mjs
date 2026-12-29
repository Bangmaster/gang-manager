// Achievements tab: read-only view models over buildFamilyV5/buildLeadership. No persistence.
import {LEGACY_FAMILIES} from "./familyV5.mjs";

export const ACHIEVEMENTS_TAB="osiagniecia";
export const TIER_LABELS=Object.freeze(["Brąz","Srebro","Złoto","Legenda"]);
export const TIER_CLASSES=Object.freeze(["bronze","silver","gold","legend"]);
const TIER_GENITIVE=["brązu","srebra","złota","legendy"];
// Only totals that never drop when a single battle goes badly may promise "X more to go".
// A streak, a single-hit record and the DMG trend can reset, so a remainder would mislead.
const CUMULATIVE=new Set(["war","damage","wins","podium","circles","cards","decks"]);
export const NOUNS={walki:["walka","walki","walk"],"kręgi":["krąg","kręgi","kręgów"],karty:["karta","karty","kart"],talie:["talia","talie","talii"],miejsca:["miejsce","miejsca","miejsc"]};

export function plural(n,forms){
 if(n===1)return forms[0];
 const ten=n%10,hundred=n%100;
 return ten>=2&&ten<=4&&!(hundred>=12&&hundred<=14)?forms[1]:forms[2];
}
const amount=(v,unit,damage)=>unit==="DMG"?damage(v)+" DMG":unit==="%"?v.toLocaleString("pl-PL",{maximumFractionDigits:1})+"%":v.toLocaleString("pl-PL",{maximumFractionDigits:1});

// One row per badge family: highest reached tier plus the next threshold.
export function badgeRows(awards){
 return LEGACY_FAMILIES.map(f=>{
  const tiers=(Array.isArray(awards)?awards:[]).filter(a=>a.id===f.id).sort((a,b)=>a.tier-b.tier);
  const level=tiers.filter(a=>a.earned).length,next=tiers.find(a=>!a.earned)||null;
  return {id:f.id,title:f.title,rule:f.rule,unit:f.unit,targets:f.targets,level,next,value:tiers[0]?.value??null,
   tier:level?TIER_LABELS[level-1]:"Jeszcze brak",tierClass:level?TIER_CLASSES[level-1]:"none"};
 });
}
export function badgeSummary(awards){
 const rows=badgeRows(awards);
 return {rows,total:rows.reduce((n,r)=>n+r.level,0),max:rows.length*TIER_LABELS.length,
  tiers:TIER_LABELS.map((label,i)=>({label,tierClass:TIER_CLASSES[i],count:rows.filter(r=>r.level>i).length}))};
}
export function progressText(row,damage,showValue=true){
 if(!showValue)return "Dokładny postęp widzi gracz i kierownictwo";
 if(row.value===null)return "Brak potwierdzonych danych";
 if(!row.next)return "Najwyższy próg zdobyty: "+amount(row.value,row.unit,damage);
 return (row.unit==="DMG"?damage(row.value):amount(row.value,row.unit,damage))+" z "+amount(row.next.target,row.unit,damage)+" do "+TIER_GENITIVE[row.next.tier];
}
export function nearestBadge(rows,damage){
 const row=rows.filter(r=>CUMULATIVE.has(r.id)&&r.next&&r.next.progress!==null&&r.next.progress>0)
  .reduce((best,r)=>!best||r.next.progress>best.next.progress?r:best,null);
 if(!row)return null;
 const left=row.next.target-row.value;
 return {row,progress:row.next.progress,text:row.title+": jeszcze "+(row.unit==="DMG"?damage(left)+" DMG":left+" "+plural(left,NOUNS[row.unit]))+" do "+TIER_GENITIVE[row.next.tier]};
}
export function rankPlayers(players){
 return players.map(p=>{
  const s=badgeSummary(p.awards),top=[...s.tiers].reverse().find(t=>t.count>0);
  return {id:p.id,name:p.name,...s,best:top?top.label+" × "+top.count:"Jeszcze bez odznak"};
 }).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,"pl"));
}
// Ex aequo winners of one award become one entry.
export function groupAwards(awards){
 const out=[];
 for(const a of awards){const same=out.find(o=>o.id===a.id);if(same)same.names.push(a.name);else out.push({...a,names:[a.name]});}
 return out;
}
const issueDate=s=>s.split("-").reverse().join(".");
export function weekView(issue,damage){
 const m=issue.metrics,partial=m.completeDamageBattles<m.battles||issue.sourceInvalid>0;
 const range=issueDate(issue.start)+" – "+issueDate(issue.end);
 const title=m.wins>m.losses?"FAMILY na fali":m.wins<m.losses?"Rodzina walczy dalej":"Tydzień z FAMILY";
 const progress=issue.progress?issue.progress.names.join(", ")+": +"+issue.progress.value.toLocaleString("pl-PL",{maximumFractionDigits:1})+"% średniego DMG":issue.comparable?"Brak dodatniego progresu":"Za mało walk do porównania (5 + 5)";
 const coverage=m.damageRows+"/"+m.observations+" wpisów z zapisanym DMG, "+m.damageBattles+"/"+m.battles+" walk z DMG";
 const damageNote=partial?"Niepełny zapis — suma obejmuje tylko zapisane DMG.":"Wszystkie wpisy mają zapisane DMG.";
 const sourceNote=issue.sourceInvalid?"W sezonie są nieczytelne lub sprzeczne zapisy całych walk, których nie da się policzyć.":"";
 const record=damage(m.damage)+(m.recordPartial?" (niepełny zapis)":"");
 const score=m.wins+":"+m.losses;
 const text=["FAMILY TIMES",range,issue.season,title,"Wygrane: "+m.wins+" / przegrane: "+m.losses+" / nieznane: "+m.unknown,
  "Zapisane DMG: "+damage(m.damageTotal),"Rekord w jednej walce: "+record,
  ...(issue.top.length?["Najwięcej DMG:",...issue.top.map(t=>t.rank+". "+t.name+" "+damage(t.value))]:["Najwięcej DMG: brak zapisów"]),
  "Progres tygodnia: "+progress,coverage,damageNote,sourceNote].filter(Boolean).join("\n");
 return {range,title,score,progress,coverage,damageNote,sourceNote,record,partial,text};
}
