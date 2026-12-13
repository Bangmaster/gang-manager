import {analyze} from './v4Analysis.mjs';
import {validateEventV4} from './eventV4Priority.mjs';
import {unknownReward} from './circleRewards.mjs';
const id=x=>String(x);
const key=(p,t,c)=>p.id+'_'+t.id+'_'+c.nazwa;
const count=(t,p,owned)=>t.karty.filter(c=>owned[key(p,t,c)]===true).length;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function report(members,decks,owned,rows,{event=false,score,analysis}={}){
 const byId=new Map(members.map(p=>[id(p.id),p])),byDeck=new Map(decks.map(t=>[id(t.id),t]));
 const received=new Map(),used=new Set();
 for(const r of rows){
  const p=byId.get(id(r.receiverId)),d=byId.get(id(r.donorId)),t=byDeck.get(id(r.deckId)),c=t?.karty.find(x=>x.nazwa===r.card);
  if(!p||!d||!t||!c||p===d||used.has(id(d.id))||owned[key(p,t,c)]===true)throw Error('Nieprawidłowa pozycja podsumowania.');
  used.add(id(d.id));const list=received.get(id(p.id))||[];
  if(list.some(x=>x.deckId===id(t.id)&&x.card===c.nazwa))throw Error('Powtórzona karta.');
  list.push({deckId:id(t.id),card:c.nazwa,donor:d.nazwa,deck:t.nazwa});received.set(id(p.id),list);
 }
 const players=members.flatMap(p=>{
  const cards=received.get(id(p.id));if(!cards)return [];
  const run=event?p.kragEvent??1:p.krag??1;
  const before=decks.reduce((n,t)=>n+count(t,p,owned),0),total=decks.reduce((n,t)=>n+t.karty.length,0);
  const old=analysis?.players.find(x=>x.id===id(p.id));
  const groups=decks.flatMap(t=>{
   const gifts=cards.filter(x=>x.deckId===id(t.id));if(!gifts.length)return [];
   const start=count(t,p,owned),end=start+gifts.length,complete=end===t.karty.length;
   const closure=score?.closures.find(x=>x.memberId===id(p.id)&&x.deckId===id(t.id));
   const reward=old?.closedDecks.find(x=>x.talia===t.nazwa);
   if(complete&&event&&!closure)throw Error('Niespójne domknięcie EVENT.');
   return [{id:id(t.id),name:t.nazwa,cards:gifts,before:start,after:end,total:t.karty.length,complete,priority:closure?.priority,ammo:reward&&!unknownReward(t,run)?reward.ammo:null}];
  });
  const circle=before<total&&before+cards.length===total;
  if(event&&circle!==score.circleRecipients.includes(id(p.id)))throw Error('Niespójne domknięcie kręgu.');
  return [{id:id(p.id),name:p.nazwa,run,before,after:before+cards.length,total,circle,exception:event&&circle&&cards.length===4,cards,groups,crossed:event?[5,15,25,35,45,55,63].filter(n=>before<n&&n<=before+cards.length).map(n=>({n,ammo:null})):old?.crossed||[]}];
 });
 const closures=players.flatMap(p=>p.groups.filter(g=>g.complete).map(g=>({...g,player:p.name,run:p.run})));
 return {event,players,closures,circles:players.filter(p=>p.circle).length,sends:rows.length,receivers:players.length,maxReceived:Math.max(0,...players.map(p=>p.cards.length)),knownAmmo:!event?closures.reduce((n,g)=>n+(g.ammo??0),0)+players.reduce((n,p)=>n+p.crossed.reduce((s,t)=>s+t.ammo,0),0):null,unknownAmmo:!event&&closures.some(g=>g.ammo===null)};
}
export function eventReport(data,input,rows){
 const score=validateEventV4(input,rows);
 return {...report(data.members,input.talieEvent,input.posiadaneEvent,rows,{event:true,score}),score};
}
export function ordinaryReport(input,rows){
 const analysis=analyze(input,rows);
 const people=new Map(input.allMembers.map(p=>[p.nazwa,p.id])),decks=new Map(input.allDecks.map(t=>[t.nazwa,t.id]));
 return report(input.allMembers,input.allDecks,input.params.posiadane,rows.map(r=>({donorId:people.get(r.od),receiverId:people.get(r.do),deckId:decks.get(r.talia),card:r.karta})),{analysis});
}
// V1 comparison only; its own engine is unchanged. Same filters and upper limits.
// V1 has no final-mode or engagement policy. Never publish from this adapter.
export function eventBaselineParams(data,input){
 const members=data.members.map(p=>({...p,krag:p.kragEvent??1}));
 const included=(values,x)=>values===undefined||values.map(id).includes(id(x));
 const talie=input.talieEvent.filter(t=>included(input.activeDeckIds,t.id));
 const czlonkowie=members.filter(p=>included(input.receiverIds,p.id));
 const wszyscyCzlonkowie=members.filter(p=>included(input.donorIds,p.id));
 const limitKartOsoby=Object.fromEntries(czlonkowie.map(p=>{
  const missing=input.talieEvent.reduce((n,t)=>n+t.karty.length-count(t,p,input.posiadaneEvent),0);
  const configured=own(input.receiveLimits??{},id(p.id))?input.receiveLimits[id(p.id)]:4;
  return [id(p.id),Math.min(configured,missing===4?4:3)];
 }));
 return {talie,czlonkowie,wszyscyCzlonkowie,posiadane:input.posiadaneEvent,duplikaty:input.duplikatyEvent,typWymiany:'event',tryb:'priorytet',sprawiedliwe:false,maxKartNaOsobe:3,limitKartOsoby,ignorujTrudne:false};
}
export function baselineRows(data,input,rows){
 if(!Array.isArray(rows))throw Error('Brak wyniku V1.');
 const people=new Map(data.members.map(p=>[p.nazwa,id(p.id)])),decks=new Map(input.talieEvent.map(t=>[t.nazwa,id(t.id)]));
 if(people.size!==data.members.length||decks.size!==input.talieEvent.length)throw Error('Niejednoznaczne nazwy.');
 const converted=rows.map(r=>({donorId:people.get(r.od),receiverId:people.get(r.do),deckId:decks.get(r.talia),card:r.karta}));
 // Reject rather than silently repair a legacy result that violates EVENT V4 rules.
 validateEventV4(input,converted);
 return converted;
}
