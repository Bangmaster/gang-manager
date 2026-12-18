import {seasonReward,unknownReward} from "./circleRewards.mjs";

// Postęp uses all completed circles for rank, but the bars only show the current circle.
export function collectionProgress(talie,czlonkowie,posiadane){
 const total=talie.reduce((sum,t)=>sum+t.karty.length,0);
 const maxAmmo=talie.reduce((sum,t)=>sum+(t.nagroda_amunicja||0),0);
 const closedByDeck=talie.map(()=>0);
 const stats=czlonkowie.map(osoba=>{
  const krag=osoba.krag||1;
  let zamkniete=0,ammo=0,kartyPosiadane=0,ammoIncomplete=false,nearest=null;
  talie.forEach((talia,i)=>{
   const count=talia.karty.length;
   if(!count)return;
   const owned=talia.karty.filter(k=>posiadane[osoba.id+"_"+talia.id+"_"+k.nazwa]).length;
   kartyPosiadane+=owned;
   const missing=count-owned;
   const unknown=unknownReward(talia,krag);
   if(missing===0){
    zamkniete++;closedByDeck[i]++;
    ammo+=seasonReward(talia,krag);
    ammoIncomplete=ammoIncomplete||unknown;
   }else if(!nearest||missing<nearest.missing){
    nearest={deck:talia.nazwa,missing,reward:unknown?null:seasonReward(talia,krag)};
   }
  });
  return {id:osoba.id,nazwa:osoba.nazwa,krag,zamkniete,ammo,ammoIncomplete,kartyPosiadane,
   kartyLacznie:(krag-1)*total+kartyPosiadane,pct:total?Math.round(kartyPosiadane/total*100):null,nearest};
 }).sort((a,b)=>b.kartyLacznie-a.kartyLacznie);
 const owned=stats.reduce((sum,s)=>sum+s.kartyPosiadane,0);
 const capacity=total*czlonkowie.length;
 const nearest=stats.filter(s=>s.nearest).sort((a,b)=>a.nearest.missing-b.nearest.missing).slice(0,3);
 const deckStats=talie.map((t,i)=>({...t,zamkniete:closedByDeck[i],
  pct:czlonkowie.length&&t.karty.length?Math.round(closedByDeck[i]/czlonkowie.length*100):null}))
  .sort((a,b)=>(b.pct??-1)-(a.pct??-1));
 return {total,maxAmmo,stats,owned,capacity,pct:capacity?Math.round(owned/capacity*100):null,nearest,deckStats};
}
