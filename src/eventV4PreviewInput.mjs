import {buildEventEngagement} from './eventV4Engagement.mjs';
import {validateEventV4} from './eventV4Priority.mjs';
import {guardEventIdentity} from './eventV4Identity.mjs';
function adapterFactory(build,validate){
 function prepare({eventData,members,walki=[],seasonStart,now,ready=false,memberSince={},identityApprovals=[],lastRound=false,receiverIds,donorIds,activeDeckIds,receiveLimits}={}){
  if(!eventData||typeof eventData.eventEpoch!=="string"||!eventData.eventEpoch.trim()||eventData.eventEpoch==="legacy")throw Error("Brak potwierdzonej epoki eventu.");
  if(!Array.isArray(members))throw Error("Brak składu.");
  const guarded=guardEventIdentity({members,walki,seasonStart,now,ready,memberSince,identityApprovals});
  const signal=build({members,walki:guarded.walki,seasonStart,now,ready:ready===true});
  signal.identityBasis="owner-reviewed-snapshot-v1";
  signal.identityIssues=guarded.issues;
  signal.acceptedIdentityRows=guarded.acceptedRows;
  const input={eventEpoch:eventData.eventEpoch,talieEvent:eventData.talieEvent,czlonkowie:members.map(p=>({id:p.id,kragEvent:p.kragEvent??1})),posiadaneEvent:eventData.posiadaneEvent,duplikatyEvent:eventData.duplikatyEvent,lastRound,engagement:signal.engagement,...(receiverIds===undefined?{}:{receiverIds}),...(donorIds===undefined?{}:{donorIds}),...(activeDeckIds===undefined?{}:{activeDeckIds}),...(receiveLimits===undefined?{}:{receiveLimits})};
  // Detached snapshot, never mutate caller state or carry live callbacks to the worker.
  validate(input,[]);
  return {input:JSON.parse(JSON.stringify(input)),signal,verifiedMembers:guarded.verifiedMembers};
 }
 return {prepareEventPreview:prepare};
}
export const {prepareEventPreview}=adapterFactory(buildEventEngagement,validateEventV4);
