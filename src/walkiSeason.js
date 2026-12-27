// Read-only season calculations; the source arrays and rows are never mutated.
const time=w=>{const t=new Date(w.data).getTime();return Number.isFinite(t)?t:Number.NEGATIVE_INFINITY;};
const amount=n=>Number.isFinite(n)&&n>=0?n:0;
export function uporzadkujWalki(walki=[]){
 return (Array.isArray(walki)?walki.filter(w=>w&&typeof w==="object"&&!Array.isArray(w)):[]).sort((a,b)=>time(a)-time(b)||String(a.id).localeCompare(String(b.id))).map(w=>{
  const rows=new Map();
  for(const g of Array.isArray(w.gracze)?w.gracze:[]){
   if(typeof g?.nazwa!=="string"||!g.nazwa)continue;
   const prev=rows.get(g.nazwa);
   if(!prev||amount(g.obrazenia)>prev.obrazenia)rows.set(g.nazwa,{...g,obrazenia:amount(g.obrazenia),tarcze:amount(g.tarcze)});
  }
  return {...w,gracze:[...rows.values()]};
 });
}
export function statystykiWarRoom(walki,wszyscy=[]){
 const rows=uporzadkujWalki(walki);
 const wygrane=rows.filter(w=>w.wygrana===true).length,przegrane=rows.filter(w=>w.wygrana===false).length;
 const rozstrzygniete=wygrane+przegrane;
 const totals=rows.map(w=>({id:w.id,nazwa:w.nazwa,wynik:w.wygrana,obrazenia:w.gracze.reduce((s,g)=>s+g.obrazenia,0)}));
 const wazne=rows.filter(w=>w.wazna===true);
 const priorytet=wszyscy.map(({nazwa})=>{
  const out={nazwa,obrazenia:0,wpisy:0,byl:0,nieByl:0,usp:0,brak:0};
  for(const w of wazne){
   const g=w.gracze.find(g=>g.nazwa===nazwa);
   if(g){out.wpisy++;out.obrazenia+=g.obrazenia;}
   if(g?.bylNaWalce===true)out.byl++;else if(g?.bylNaWalce===false)out.nieByl++;else if(g?.bylNaWalce==="U")out.usp++;else out.brak++;
  }
  return out;
 }).sort((a,b)=>b.obrazenia-a.obrazenia||a.nazwa.localeCompare(b.nazwa));
 return {walki:rows.length,wygrane,przegrane,rozstrzygniete,nieznane:rows.length-rozstrzygniete,skutecznosc:rozstrzygniete?Math.round(1000*wygrane/rozstrzygniete)/10:null,obrazenia:totals.reduce((s,w)=>s+w.obrazenia,0),ostatnie:totals.slice(-5),wazne,priorytet};
}
export function pozycjeWspolnychWalk(g){
 const h=g.historiaPozyc||[];
 if(h.length<2)return null;
 const first=h[0],last=h[h.length-1];
 if(first.walkaId===last.walkaId)return null;
 // Each rank refers to its actual battle, not other players' unrelated snapshots.
 if(Number.isFinite(first.pozycja)&&Number.isFinite(last.pozycja))return first.pozycja-last.pozycja;
 return null;
}

export const WAR_RANK_CRITERIA = Object.freeze([["damage","Łączne obrażenia"],["average","Średnie obrażenia"],["priority","Ważne walki"],["attendance","Frekwencja"],["level","Progres poziomu"],["shields","Zdjęte tarcze"]]);
export function formatWarDamage(n){
 if(!Number.isFinite(n))return "—";
 const [d,u]=n>=1e9?[1e9," mld"]:n>=1e6?[1e6,"M"]:n>=1e3?[1e3,"k"]:[1,""];
 return (n/d).toLocaleString("pl-PL",{minimumFractionDigits:d===1?0:2,maximumFractionDigits:d===1?0:2,useGrouping:false})+u;
}
export function archiveChronology(archive=[]){return [...archive].sort((a,b)=>(Number(b.data)||0)-(Number(a.data)||0));}
export function seasonMetrics(walki){
 const rows=uporzadkujWalki(walki),war=statystykiWarRoom(rows);
 let byl=0,nieByl=0,usp=0,brak=0;
 for(const w of rows)for(const g of w.gracze){
  if(g.bylNaWalce===true)byl++;else if(g.bylNaWalce===false)nieByl++;else if(g.bylNaWalce==="U")usp++;else brak++;
 }
 return {...war,srednia:war.walki?war.obrazenia/war.walki:null,frekwencja:byl+nieByl?100*byl/(byl+nieByl):null,byl,nieByl,usp,brak};
}
export function compareWarSeasons(current,previous){
 const now=seasonMetrics(current),old=seasonMetrics(previous);
 const pct=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&y>0?100*(x/y-1):null;
 const pp=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)?x-y:null;
 return {now,old,damage:now.walki&&old.walki?pct(now.obrazenia,old.obrazenia):null,average:pct(now.srednia,old.srednia),wins:pp(now.skutecznosc,old.skutecznosc),attendance:pp(now.frekwencja,old.frekwencja)};
}
export function warLevelProgress(g){
 return g.levelStats?.delta??null;
}
export function smartWarRanking(players,criterion,priority=[]){
 const map=new Map(priority.map(g=>[g.nazwa,g]));
 const value=g=>{
  const p=map.get(g.nazwa),known=(g.obecnosciLacznie||0)+(g.nieobecnosciLacznie||0);
  switch(criterion){
   case "average":{const n=g.damageSamples??g.uczestnictwa;return n?g.obrazeniaLacznie/n:null;}
   case "priority":return p?.wpisy?p.obrazenia:null;
   case "attendance":return known?100*(g.obecnosciLacznie||0)/known:null;
   case "level":return warLevelProgress(g);
   case "shields":return g.tarczeLacznie;
   default:return Object.prototype.hasOwnProperty.call(g,"damageTotal")?g.damageTotal:g.obrazeniaLacznie;
  }
 };
 const rows=players.map((g,i)=>({g,value:value(g),i})).sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity)||a.i-b.i);
 let rank=0,prior;
 return rows.map((r,i)=>{
  if(r.value===null)return {...r,rank:null};
  if(i===0||r.value!==prior)rank=i+1;
  prior=r.value;return {...r,rank};
 });
}
export function recentWarTrend(g){
 const h=[...(g.historiaObr||[])].sort((a,b)=>new Date(a.data)-new Date(b.data));
 if(h.length<6)return null;
 const avg=rows=>rows.reduce((s,x)=>s+x.obr,0)/rows.length;
 const before=avg(h.slice(-6,-3)),after=avg(h.slice(-3));
 return before>0?100*(after/before-1):null;
}
export function warCommandCenter(players,roster,walki){
 const rows=uporzadkujWalki(walki),byName=new Map(players.map(g=>[g.nazwa,g]));
 const result={absences:[],falling:[],rising:[],missing:[]};
 for(const n of new Set((roster||[]).map(g=>g.nazwa).filter(Boolean))){
  const g=byName.get(n),first=rows.findIndex(w=>w.gracze.some(x=>x.nazwa===n));
  let absence=0,missing=0;
  for(const w of first<0?[]:rows.slice(first)){
   const status=w.gracze.find(x=>x.nazwa===n)?.bylNaWalce;
   if(w.wazna===true&&status===false)absence++;
   if(status!==true&&status!==false&&status!=="U")missing++;
  }
  if(absence)result.absences.push({nazwa:n,value:absence});
  if(missing||(first<0&&rows.length))result.missing.push({nazwa:n,value:missing,noEntries:first<0});
  const trend=g?recentWarTrend(g):null;
  if(trend!==null&&trend<=-25)result.falling.push({nazwa:n,value:trend});
  if(trend!==null&&trend>=25)result.rising.push({nazwa:n,value:trend});
 }
 result.absences.sort((a,b)=>b.value-a.value);result.falling.sort((a,b)=>a.value-b.value);result.rising.sort((a,b)=>b.value-a.value);result.missing.sort((a,b)=>b.value-a.value);
 return result;
}

export function premiumWarAwards(players,war){
 const awards=[];
 const best=(title,icon,score,eligible,description)=>{
  const candidates=players.filter(eligible).map(g=>({g,value:score(g)})).filter(x=>Number.isFinite(x.value)&&x.value>0).sort((a,b)=>b.value-a.value);
  if(!candidates.length)return;
  for(const x of candidates.filter(x=>x.value===candidates[0].value))awards.push({nazwa:x.g.nazwa,tytul:title,ikona:icon,opis:description(x.value)});
 };
 const p=new Map(war.priorytet.map(x=>[x.nazwa,x]));
 best("Mistrz ważnych walk","⭐",g=>p.get(g.nazwa)?.obrazenia,()=>war.wazne.length>0,n=>formatWarDamage(n)+" obrażeń w ważnych walkach.");
 const leaders=players.filter(g=>warLevelProgress(g)>0);
 const maxGrowth=leaders.length?Math.max(...leaders.map(warLevelProgress)):null;
 if(maxGrowth!==null&&leaders.filter(g=>warLevelProgress(g)===maxGrowth).every(g=>g.levelStats?.verified===true))
  best("Największy progres","⬆️",warLevelProgress,g=>g.levelStats?.verified===true,n=>"+"+n+" poziomów między potwierdzonymi odczytami.");
 best("Snajper sezonu","🎯",g=>g.obrazeniaLacznie/g.uczestnictwa,g=>g.uczestnictwa>=3,n=>formatWarDamage(n)+" średnio na wpis (min. 3).");
 best("Elitarny żołnierz","🦁",g=>(g.historiaPozyc||[]).filter(h=>h.pozycja<=3).length,g=>g.uczestnictwa>=3,n=>n+" zapisanych miejsc w TOP 3.");
 best("Rakieta formy","⚡",recentWarTrend,g=>g.uczestnictwa>=6,n=>"+"+n.toFixed(1)+"% średnich obrażeń (ostatnie 3 vs poprzednie 3 wpisy).");
 best("Weteran walk","🎖️",g=>g.obecnosciLacznie||0,()=>war.walki>=3,n=>n+" potwierdzonych obecności.");
 for(const g of players){const x=p.get(g.nazwa);if(war.wazne.length>=2&&x?.byl===war.wazne.length)awards.push({nazwa:g.nazwa,tytul:"Gwardia FAMILY",ikona:"🛡️",opis:"Potwierdzona obecność na wszystkich "+war.wazne.length+" ważnych walkach."});}
 return awards;
}
