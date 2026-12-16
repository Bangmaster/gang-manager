import {buildEventEngagement} from './eventV4Engagement.mjs';
import {validateEventV4} from './eventV4Priority.mjs';
import {guardEventIdentity} from './eventV4Identity.mjs';
import {continuityEvidence,normalizeContinuitySource} from './eventV4Continuity.mjs';
function adapterFactory(build,validate){
 function prepare({eventData,members,walki=[],seasonStart,now,ready=false,memberSince={},identityApprovals=[],continuity,lastRound=false,receiverIds,donorIds,activeDeckIds,receiveLimits,strategy,requestedCounts}={}){
  if(!eventData||typeof eventData.eventEpoch!=="string"||!eventData.eventEpoch.trim()||eventData.eventEpoch==="legacy")throw Error("Brak potwierdzonej epoki eventu.");
  if(!Array.isArray(members))throw Error("Brak składu.");
  const source=continuity?normalizeContinuitySource(continuity.source):null;
  const guarded=continuity?continuityEvidence({members,source,approvals:continuity.approvals}):guardEventIdentity({members,walki,seasonStart,now,ready,memberSince,identityApprovals});
  const signal=build({members,walki:guarded.walki,seasonStart:continuity?source?.seasonStart:seasonStart,now:continuity?source?.now:now,ready:continuity?!!source:ready===true});
  signal.identityBasis=continuity?'owner-continuity-session-v1':'owner-reviewed-snapshot-v1';
  signal.identityIssues=guarded.issues;
  signal.acceptedIdentityRows=guarded.acceptedRows;
  signal.approvedIds=guarded.approvedIds;
  signal.identityEvidenceRevision=JSON.stringify(guarded.walki);
  const input={eventEpoch:eventData.eventEpoch,talieEvent:eventData.talieEvent,czlonkowie:members.map(p=>({id:p.id,kragEvent:p.kragEvent??1})),posiadaneEvent:eventData.posiadaneEvent,duplikatyEvent:eventData.duplikatyEvent,lastRound,engagement:signal.engagement,...(receiverIds===undefined?{}:{receiverIds}),...(donorIds===undefined?{}:{donorIds}),...(activeDeckIds===undefined?{}:{activeDeckIds}),...(receiveLimits===undefined?{}:{receiveLimits}),...(strategy===undefined?{}:{strategy}),...(requestedCounts===undefined?{}:{requestedCounts})};
  // Detached snapshot, never mutate caller state or carry live callbacks to the worker.
  validate(input,[]);
  return {input:JSON.parse(JSON.stringify(input)),signal,verifiedMembers:guarded.verifiedMembers};
 }
 return {prepareEventPreview:prepare};
}
export const {prepareEventPreview}=adapterFactory(buildEventEngagement,validateEventV4);
