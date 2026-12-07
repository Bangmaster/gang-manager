// PUBLICATION RECORDER 1.0: offline reference contract only; no app or Firebase wiring.
// Inputs representing completed workers and committed transactions are trusted LAB fixtures.
import {encodeSnapshot,decodeSnapshot,snapshotKey as packedKey,buildRoundRecord} from './seasonRecorder.mjs';
import {comparisonInput,publicationPayload,snapshotKey} from './v4Safety.mjs';
import {buildCommittedRecord,integrateCommittedEvent} from './seasonRecorderIntegrationLab.mjs';
import {validateRecord} from './seasonRecorderSafety.mjs';
import {analyze} from './v4Analysis.mjs';
import {unknownRewards} from './circleRewards.mjs';
import {normalizeRewardModel,REWARD_V2} from '../public/v4/rewardProfile.mjs';
const check=(v,m)=>{if(!v)throw Error('Publication LAB: '+m);};
const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const time=x=>typeof x==='number'?x:typeof x==='string'?Date.parse(x):NaN;
const validTime=x=>Number.isSafeInteger(time(x))&&time(x)>0&&time(x)<=8640000000000000;
const kindOk=x=>['złote','diamentowe'].includes(x);
const copy=x=>JSON.parse(JSON.stringify(x));
const rowKeys=['od','do','talia','karta'];
const rows=x=>{check(Array.isArray(x)&&x.length<=20&&x.every(r=>r&&rowKeys.every(k=>id(r[k]))),'błędne wiersze');return x.map(r=>Object.fromEntries(rowKeys.map(k=>[k,r[k]])));};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reasons=new Set(['ammo','deck','circle','fairness','other']);
const reason=x=>{check(x==null||reasons.has(x),'nieznany jawny powód wyboru');return x??null;};
function season(s){check(id(s?.seasonId)&&validTime(s.seasonStart),'brak wiarygodnego sezonu');return {seasonId:s.seasonId,seasonStart:time(s.seasonStart)};}
function signalInfo(signal,signalAt,s,packed){
 check(validTime(signalAt)&&time(signalAt)>=s.seasonStart,'błędny czas sygnału');
 const ids=packed.members.map(p=>String(p.id));
 check(signal&&signal.engagement&&Object.keys(signal.engagement).length===ids.length&&ids.every(p=>Object.hasOwn(signal.engagement,p)&&Number.isFinite(signal.engagement[p])&&signal.engagement[p]>=0&&signal.engagement[p]<=1)&&Number.isFinite(signal.coverage)&&signal.coverage>=0&&signal.coverage<=1&&Number.isSafeInteger(signal.observations)&&signal.observations>=0,'błędny sygnał');
 return {signal:{engagement:Object.fromEntries(ids.map(p=>[p,signal.engagement[p]])),coverage:signal.coverage,observations:signal.observations},signalAt:time(signalAt)};
}
const fullScope=p=>({donorIds:p.members.map(x=>String(x.id)),receiverIds:p.members.map(x=>String(x.id)),deckIds:p.decks.map(x=>String(x.id)),maxReceive:0,limits:{}});
// Capture once when the comparison starts; no new generation at publication.
export function capturePublicationContext({seasonId,seasonStart,data,kind,signal,signalAt,algorithmVersion,comparisonId,rewardModel}={}){
 const s=season({seasonId,seasonStart});
 check(kindOk(kind)&&id(algorithmVersion)&&id(comparisonId)&&!data?.aktywnaWymiana,'błędny kontekst porównania');
 const packed=encodeSnapshot(data),sig=signalInfo(signal,signalAt,s,packed);
 normalizeRewardModel(rewardModel);return copy({...s,kind,algorithmVersion,comparisonId,...(rewardModel===undefined?{}:{rewardModel}),packed,key:snapshotKey(data),...sig});
}
export function prepareComparisonChoice(context,completed,selected,choiceReason=null){
 check(context&&id(context.comparisonId)&&completed?.comparisonId===context.comparisonId&&completed?.status==='done'&&completed?.result?.phase==='final'&&completed.result.v1?.valid===true&&completed.result.v4?.valid===true&&['v1','v4'].includes(selected),'porównanie nie zakończone');
 const p=context.packed,s=season(context),sig=signalInfo(context.signal,context.signalAt,s,p);
 check(normalizeRewardModel(completed.rewardModel)===normalizeRewardModel(context.rewardModel),'zmiana modelu nagród porównania');
 const data=decodeSnapshot(p),plans={v1:rows(completed.result.rows1),v4:rows(completed.result.rows4)};
 const scope=fullScope(p),settings={tryb:'priorytet',sprawiedliwe:false,maxKartNaOsobe:0,limitKartOsoby:{},ignorujTrudne:false,engagement:sig.signal.engagement,coverage:sig.signal.coverage,observations:sig.signal.observations,signalAt:sig.signalAt,scopeVersion:'full-comparison-v1',choiceReason:reason(choiceReason),...(context.rewardModel===undefined?{}:{rewardModel:context.rewardModel})};
 // Validate BOTH alternatives now, selected non-empty; no storage or domain writes.
 buildRoundRecord({seasonId:s.seasonId,roundId:'lab-validation',at:sig.signalAt,data,kind:context.kind,plans,selected,algorithmVersion:context.algorithmVersion,scope,settings});
 publicationPayload({data,expected:context.key,kind:context.kind,rows:plans[selected],algorithm:selected});
 return copy({context,plans,selected,scope,settings});
}
function committedMeta(c){
 check(c?.status==='committed'&&c.category==='ordinary'&&id(c.roundId)&&validTime(c.at),'brak potwierdzonej publikacji');
 const s=season(c),e=c.exchange;
 check(time(c.at)>=s.seasonStart&&e?.idRozpiski===c.roundId&&time(e.data)===time(c.at)&&kindOk(e.typWymiany),'niespójna tożsamość publikacji');
 return {seasonId:s.seasonId,eventId:c.roundId,at:time(c.at),phase:'published',kind:e.typWymiany};
}
export function buildComparisonReceipt(choice,commit){
 const event=committedMeta(commit),c=choice.context,p=encodeSnapshot(commit.before),s=season(commit);
 check(normalizeRewardModel(commit.rewardModel)===normalizeRewardModel(c.rewardModel),'zmiana modelu nagród publikacji');
 check(s.seasonId===c.seasonId&&s.seasonStart===c.seasonStart&&event.kind===c.kind&&event.at>=c.signalAt&&!commit.before.aktywnaWymiana,'zmiana sezonu lub stanu aktywnej rozpiski');
 check(packedKey(p)===packedKey(c.packed)&&snapshotKey(commit.before)===c.key,'zmiana kolekcji po porównaniu');
 check(equal(signalInfo(commit.signal,commit.signalAt,s,p),{signal:c.signal,signalAt:c.signalAt}),'zmiana sygnału po porównaniu');
 check(commit.exchange.algorytm===choice.selected&&equal(rows(commit.exchange.wymiany),choice.plans[choice.selected]),'zatwierdzona rozpiska różna od wyboru');
 // Rebuild rather than trust derived settings/scope from caller.
 const fresh=prepareComparisonChoice(c,{comparisonId:c.comparisonId,rewardModel:c.rewardModel,status:'done',result:{phase:'final',v1:{valid:true},v4:{valid:true},rows1:choice.plans.v1,rows4:choice.plans.v4}},choice.selected,choice.settings.choiceReason);
 check(equal(fresh.scope,choice.scope)&&equal(fresh.settings,choice.settings),'zmiana ustawień porównania');
 const receipt={status:'committed',category:'ordinary',event,payload:{before:commit.before,plans:fresh.plans,selected:fresh.selected,algorithmVersion:c.algorithmVersion,scope:fresh.scope,settings:fresh.settings,committedRows:rows(commit.exchange.wymiany)}};
 buildCommittedRecord(receipt);return copy(receipt);
}
// Classic publication: retain only the actual committed plan, never fabricate a comparison.
// Scope remains unknown pending a separate audit of classical modes/limits.
export function buildClassicReceipt(commit,{algorithmVersion,choiceReason=null}={}){
 const event=committedMeta(commit),selected=commit.exchange.algorytm;
 check(normalizeRewardModel(commit.rewardModel)!==REWARD_V2,'klasyczne algorytmy nie obsługują modelu v2');
 check(['v1','v3','targetedV1'].includes(selected)&&id(algorithmVersion),'nieznany klasyczny algorytm');
 const committedRows=rows(commit.exchange.wymiany);
 const receipt={status:'committed',category:'ordinary',event,payload:{before:commit.before,plans:{[selected]:committedRows},selected,algorithmVersion,scope:null,settings:{choiceReason:reason(choiceReason)},committedRows}};
 buildCommittedRecord(receipt);return copy(receipt);
}
export async function recordPublication({choice,commit,classic,store,now}={}){
 const domainStatus=commit?.status??'unknown';
 if(domainStatus!=='committed')return {domainStatus,recordStatus:'not-attempted',needsReview:domainStatus==='unknown'};
 if(commit.category==='event')return {domainStatus,recordStatus:'out-of-scope',needsReview:false};
 let receipt;
 try{receipt=classic?buildClassicReceipt(commit,classic):buildComparisonReceipt(choice,commit);}
 catch(e){return {domainStatus,recordStatus:'invalid',needsReview:true,reason:e.message};}
 return integrateCommittedEvent({receipt,store,now});
}
// Derived read-only facts from recorded plans, not a second optimization or claimed human motivation.
export function explainPublication(record){
 const r=validateRecord(record);check(r.phase==='published','to nie publikacja');
 const data=decodeSnapshot(r.snapshot),input=comparisonInput(data,r.kind),rewardModel=normalizeRewardModel(r.settings?.rewardModel);
 const incompleteRewards=unknownRewards(data.talie,data.czlonkowie,data.posiadane).length>0;
 const plans=Object.fromEntries(Object.entries(r.plans).map(([name,plan])=>{
  if(plan===null)return [name,null];
  const a=analyze(input,plan,{rewardModel});
  return [name,{metrics:a.metrics,recipients:a.players.filter(p=>p.cards.length).map(p=>({id:p.id,name:p.name,cards:p.cards.length,closedDecks:p.closedDecks,thresholds:p.crossed,ammo:p.ammo}))}];
 }));
 const available=Object.keys(plans).filter(k=>plans[k]!==null),selected=plans[r.selected];
 const alternatives=available.filter(k=>k!==r.selected).map(k=>({algorithm:k,deltaAmmo:incompleteRewards?null:selected.metrics.ammo-plans[k].metrics.ammo,deltaDecks:selected.metrics.decks-plans[k].metrics.decks,deltaCircles:selected.metrics.circles-plans[k].metrics.circles,...(rewardModel===REWARD_V2?{deltaDiamondRewards:selected.metrics.diamond_rewards-plans[k].metrics.diamond_rewards}:{})}));
 return {recordId:r.recordId,rewardModel,selected:r.selected,manualReason:r.settings?.choiceReason??null,available,plans,alternatives,incompleteRewards,ammoBestAmongRecorded:incompleteRewards||available.length<2?null:available.every(k=>selected.metrics.ammo>=plans[k].metrics.ammo),optimality:'not-proven',scopeKnown:r.scope!==null};
}
