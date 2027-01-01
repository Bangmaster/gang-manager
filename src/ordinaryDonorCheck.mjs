// Ordinary (gold/diamond) exchanges: who will send nothing in a round of this kind.
// Read-only hint from the cards marked in the app. It never excludes anybody by itself.
import {ORDINARY_KINDS} from './ordinaryFairHistory.mjs';
// state 'none': no spare card of this kind; 'unneeded': spare cards that nobody lacks.
// Judged against the whole roster, so switching one member off never changes another's state.
export function ordinaryNonSenders({input,kind}){
 const type=ORDINARY_KINDS[kind];if(!type)return [];
 const {allDecks,allMembers,params:{posiadane,duplikaty}}=input;
 return allMembers.map(p=>{
  let spare=0,needed=0,missing=0;
  for(const t of allDecks)for(const c of t.karty){
   if(c.typ!==type)continue;
   const suffix=`_${t.id}_${c.nazwa}`;
   if(posiadane[p.id+suffix]!==true){missing++;continue;}
   if(duplikaty[p.id+suffix]!==true)continue;
   spare++;
   if(allMembers.some(q=>q!==p&&posiadane[q.id+suffix]!==true))needed++;
  }
  return {id:String(p.id),name:p.nazwa,spare,needed,missing,state:spare===0?'none':needed===0?'unneeded':null};
  // A member with nothing left to receive needs no decision.
 }).filter(r=>r.state!==null&&r.missing>0)
  .sort((a,b)=>(a.state==='none'?0:1)-(b.state==='none'?0:1)||a.name.localeCompare(b.name,'pl'));
}
