// Who will send nothing in a round: read-only hint from the cards marked in the app.
// It never excludes anybody by itself.
import {ORDINARY_KINDS} from './ordinaryFairHistory.mjs';
// state 'none': no spare card in play; 'unneeded': spare cards that nobody lacks.
// Judged against the whole roster, so switching one member off never changes another's state.
function nonSenders({decks,members,owned,spares,inPlay=()=>true}){
 return members.map(p=>{
  let spare=0,needed=0,missing=0;
  for(const t of decks)for(const c of t.karty){
   if(!inPlay(c))continue;
   const suffix=`_${t.id}_${c.nazwa}`;
   if(owned[p.id+suffix]!==true){missing++;continue;}
   if(spares[p.id+suffix]!==true)continue;
   spare++;
   if(members.some(q=>q!==p&&owned[q.id+suffix]!==true))needed++;
  }
  return {id:String(p.id),name:p.nazwa,spare,needed,missing,state:spare===0?'none':needed===0?'unneeded':null};
  // A member with nothing left to receive needs no decision.
 }).filter(r=>r.state!==null&&r.missing>0)
  .sort((a,b)=>(a.state==='none'?0:1)-(b.state==='none'?0:1)||a.name.localeCompare(b.name,'pl'));
}
export function ordinaryNonSenders({input,kind}){
 const type=ORDINARY_KINDS[kind];if(!type)return [];
 return nonSenders({decks:input.allDecks,members:input.allMembers,owned:input.params.posiadane,spares:input.params.duplikaty,inPlay:c=>c.typ===type});
}
// EVENT sends any card type, but only from decks that are switched on.
export function eventNonSenders({members,eventData,activeDeckIds}){
 const active=activeDeckIds?new Set(activeDeckIds.map(String)):null;
 return nonSenders({decks:eventData.talieEvent.filter(t=>!active||active.has(String(t.id))),members,owned:eventData.posiadaneEvent,spares:eventData.duplikatyEvent});
}
