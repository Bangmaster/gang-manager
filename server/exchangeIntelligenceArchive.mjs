// Server-only archive model. No raw player names, cards, collections or backups persisted.
import {createHash} from 'node:crypto';
import {exchangeRowSignature,exchangeRowCounts} from '../src/exchangeIntelligenceCapture.mjs';
import {capturePlanDetail,captureComparisonDetail,observedFinalDetail,normalizeArchiveDetails} from '../src/exchangeIntelligenceDetails.mjs';
import {normalizeExchangeSummary} from '../src/exchangeIntelligenceMetrics.mjs';
import {historyTime,historyConfirmation} from '../src/historySeason.mjs';
export const ARCHIVE_COLLECTION='family_exchange_intelligence_v1';
export const LIST_LIMIT=200;
const hash=s=>createHash('sha256').update(s).digest('hex');
export const validRoundId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/i.test(v)?v:null;
const build=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(v)?v:null;
const scopeId=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200?v:null;
const kinds=new Set(['złote','diamentowe','event']);
const strategies=new Set(['max-profit','balanced','fair-play']);
const algos=new Set(['v1','v3','v4','event-v4']);
const isEventV4=w=>w.algorytm==='event-v4';
const validHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const emptyPlan=counts=>({...counts,decks:null,circles:null,prepared:null,ammo:null});
const sameCounts=(p,c)=>p&&p.sends===c.sends&&p.receivers===c.receivers&&p.maxReceived===c.maxReceived;
const summaryKeys=['roundId','kind','seasonId','eventEpoch','publishedAt','closedAt','plan','final'];
function basic(w,seasonIndex){
 const publishedAt=historyTime(w?.data);
 if(!validRoundId(w?.idRozpiski)||!kinds.has(w?.typWymiany)||!publishedAt)return null;
 const start=historyTime(seasonIndex?.rozpoczeto);
 const explicit=scopeId(w.seasonId), inferred=start&&publishedAt>=start&&seasonIndex?.aktywny!=='legacy'?scopeId(seasonIndex?.aktywny):null;
 return {roundId:w.idRozpiski,kind:w.typWymiany,seasonId:explicit??inferred,eventEpoch:w.typWymiany==='event'?scopeId(w.eventEpoch):null,
  publishedAt,closedAt:null,plan:null,final:null};
}
function normalizedPlan(p,base){
 return normalizeExchangeSummary({...base,plan:p})?.plan??null;
}
export function captureArchiveRecord(active,seasonIndex,{roundId,digest,telemetry,buildId,serverSha,members}={}){
 if(active?.idRozpiski!==roundId||active?.wersjaRozpiski!==0||!validHash(digest))return null;
 const base=basic(active,seasonIndex);if(!base)return null;
 let sig;try{sig=exchangeRowSignature(active.wymiany,isEventV4(active));}catch{return null;}
 if(hash(sig)!==digest)return null;
 const counts=exchangeRowCounts(sig);if(!counts.sends)return null;
 const allowed=active.algorytm&&algos.has(active.algorytm)?active.algorytm:null;
 // Legacy name is captured as client attribution, never written to the active plan.
 const algorithm=allowed??(['v1','v3'].includes(telemetry?.algorithm)?telemetry.algorithm:null);
 const strategy=active.replacementPolicy?.strategy??active.eventPolicy?.strategy;
 const measured=normalizedPlan(telemetry?.plan,base);
 // Only guarded publications bind input consistency. Legacy plan counts are observed,
 // never assigned speculative rewards from the possibly stale legacy generator.
 const guard=allowed==='v4'||allowed==='v1'||allowed==='event-v4';
 const plan=guard&&sameCounts(measured,counts)?measured:emptyPlan(counts);
 let comparison=null;
 if(guard&&sameCounts(measured,counts)){
  const a=normalizedPlan(telemetry?.comparison?.v1,base),b=normalizedPlan(telemetry?.comparison?.v4,base);
  const selected=algorithm==='v1'?a:b;
  if(a&&b&&selected&&JSON.stringify(selected)===JSON.stringify(plan))comparison={v1:a,v4:b};
 }
 const policy=isEventV4(active)?active.eventPolicy:active.replacementPolicy;
 const planDetail=capturePlanDetail({signature:sig,policy,eventV4:isEventV4(active),members,plan,preview:guard&&sameCounts(measured,counts)?telemetry?.details?.selected:null,kind:base.kind});
 const details={plan:planDetail,previewComparison:captureComparisonDetail(telemetry?.details?.comparison,comparison,base.kind,algorithm,planDetail),final:null};
 return {...base,plan,algorithm,strategy:strategies.has(strategy)?strategy:null,buildId:build(buildId),serverSha:sha(serverSha),
  comparison,planDigest:digest,finalDigest:null,schema:2,details};
}
export function findClosedRound(history,active,roundId){
 if(!validRoundId(roundId)||!Array.isArray(history)||history.length>50||active?.idRozpiski===roundId)return null;
 const rows=history.filter(w=>w?.idRozpiski===roundId&&['zamkniecie','zamkniecie_niepelnej','nowa_rozpiska'].includes(w.powodZamkniecia));
 if(rows.length!==1)return null; // no conflicting final versions and no manual snapshots
 return rows[0];
}
function finalMetric(row){
 let sig;try{sig=exchangeRowSignature(row.wymiany,isEventV4(row));}catch{return null;}
 const statuses=row.wymiany.map(r=>historyConfirmation(row,r.od));
 const final={sends:statuses.length,confirmed:statuses.filter(v=>v===true).length,unknown:statuses.filter(v=>v===null).length};
 return {final,digest:hash(JSON.stringify([sig,statuses,row.id])),sig};
}
export function closeArchiveRecord(existing,row,serverSha){
 const base=basic(row,null),closedAt=historyTime(row?.id);
 if(!base||!closedAt||closedAt<base.publishedAt)return null;
 const metric=finalMetric(row);if(!metric)return null;
 if(existing){
  if(!publicArchiveRecord(existing))return null;
  if(existing.roundId!==base.roundId||existing.kind!==base.kind||existing.publishedAt!==base.publishedAt||
    (existing.seasonId&&base.seasonId&&existing.seasonId!==base.seasonId)||(existing.eventEpoch&&base.eventEpoch&&existing.eventEpoch!==base.eventEpoch))return null;
  if(existing.closedAt!==null)return existing.finalDigest===metric.digest?existing:null;
  const previous=publicArchiveRecord(existing).details;
  const changed=validHash(existing.planDigest)?existing.planDigest!==hash(metric.sig):null;
  const details={plan:previous?.plan??null,previewComparison:previous?.previewComparison??null,final:observedFinalDetail(metric.sig,row,changed)};
  return {...existing,closedAt,final:metric.final,finalDigest:metric.digest,schema:2,details};
 }
 return {...base,closedAt,final:metric.final,finalDigest:metric.digest,algorithm:algos.has(row.algorytm)?row.algorytm:null,
  strategy:null,buildId:null,serverSha:sha(serverSha),comparison:null,planDigest:null,schema:2,details:{plan:null,previewComparison:null,final:observedFinalDetail(metric.sig,row,null)}};
}
// Explicit whitelist for all API responses, even if a stored document is malformed.
export function publicArchiveRecord(record){
 if(![1,2].includes(record?.schema))return null;
 const base=normalizeExchangeSummary(Object.fromEntries(summaryKeys.map(k=>[k,record[k]])));
 if(!base)return null;
 const a=normalizedPlan(record.comparison?.v1,base),b=normalizedPlan(record.comparison?.v4,base);
 const selected=record.algorithm==='v1'?a:b;
 const comparison=a&&b&&base.plan&&selected&&JSON.stringify(selected)===JSON.stringify(base.plan)?{v1:a,v4:b}:null;
 return {...base,algorithm:algos.has(record.algorithm)?record.algorithm:null,strategy:strategies.has(record.strategy)?record.strategy:null,
  buildId:build(record.buildId),serverSha:sha(record.serverSha),comparison,details:record.schema===2?normalizeArchiveDetails(record.details,base,comparison,record.algorithm):null};
}
export function parseExchangeHistory(raw){
 if(typeof raw!=='string'||raw.length>1100000)return null;
 try{const h=JSON.parse(raw);return Array.isArray(h)&&h.length<=50?h:null;}catch{return null;}
}
