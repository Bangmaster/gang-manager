import {prepareEventReplacementEvaluator} from './eventV4Lifecycle.mjs';
import {seasonReward} from './circleRewards.mjs';
import {compareEventScores} from './eventV4Priority.mjs';
// Suggestions only. The real write always revalidates the live season, revision and stock.
export function eventAlternatives({round,row,members,eventData,actor,ready,limit=8}){
 if(!ready||!row||!['admin','zastepca'].includes(actor?.rola)||round.potwierdzone?.[row.od]===true)return {items:[],more:false};
 const policy=round.eventPolicy,owned=eventData?.posiadaneEvent||{},duplicates=eventData?.duplikatyEvent||{},decks=eventData?.talieEvent||[];
 const pending=round.wymiany.filter(r=>r.rowId!==row.rowId&&round.potwierdzone?.[r.od]!==true);
 const scheduled=new Set(pending.map(r=>r.receiverId+'_'+r.deckId+'_'+r.karta));
 const main={czlonkowie:members,aktywnaWymiana:round},season={seasonId:round.seasonId,seasonStart:round.seasonStart};
 const has=(p,t,c)=>owned[p+'_'+t+'_'+c]===true||scheduled.has(p+'_'+t+'_'+c);
 const candidates=[];
 for(const p of members){
  const pid=String(p.id);if(pid===row.donorId||!policy.receiverIds.includes(pid))continue;
  const missing=decks.reduce((n,t)=>n+t.karty.filter(c=>!has(pid,String(t.id),c.nazwa)).length,0);
  for(const t of decks){
   const tid=String(t.id);if(!policy.activeDeckIds.includes(tid))continue;
   const gaps=t.karty.filter(c=>!has(pid,tid,c.nazwa));
   for(const c of gaps){
    const donorKey=row.donorId+'_'+tid+'_'+c.nazwa;
    if(c.typ!=='diamentowa'||owned[donorKey]!==true||duplicates[donorKey]!==true||(pid===row.receiverId&&tid===row.deckId&&c.nazwa===row.karta))continue;
    candidates.push({replacement:{receiverId:pid,deckId:tid,card:c.nazwa},do:p.nazwa,talia:t.nazwa,karta:c.nazwa,nagroda:seasonReward(t,p.kragEvent??1,true),zamknieTalie:gaps.length===1,circle:missing===1,progBonus:0,beforeDeck:t.karty.length-gaps.length,afterDeck:t.karty.length-gaps.length+1,deckSize:t.karty.length});
   }
  }
 }
 const ranked=[];
 let evaluate;try{evaluate=prepareEventReplacementEvaluator({main,event:eventData,season,actor,ready:true,request:{id:round.idRozpiski,revision:round.wersjaRozpiski,action:'replace',rowId:row.rowId}});}catch{return {items:[],more:false};}
 for(const alt of candidates){
  try{const plan=evaluate(alt.replacement);
   ranked.push({...alt,vector:plan.score.vector});}
  catch{continue;}
 }
 // All candidates share the same reconstructed snapshot and neutral engagement;
 // compare complete legal round vectors before slicing, not nominal deck values.
 ranked.sort((a,b)=>compareEventScores(b.vector,a.vector)||a.do.localeCompare(b.do)||a.talia.localeCompare(b.talia)||a.karta.localeCompare(b.karta));
 return {items:ranked.slice(0,limit).map(({vector,...alt})=>alt),more:ranked.length>limit};
}
