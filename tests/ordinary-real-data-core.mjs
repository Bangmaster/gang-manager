import {snapshot,comparisonInput} from '../src/v4Safety.mjs';
import {unknownRewards} from '../src/circleRewards.mjs';
import {ordinaryReport} from '../src/exchangeSummary.mjs';
import {adapt} from '../public/v4/adapter.mjs';
import {evaluate} from '../public/v4/evaluator.mjs';
import {smartAmmoReport} from '../public/v4/smart-ammo.mjs';
export const MAX_BYTES=20*1024*1024;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function loadBackup(raw){
 if(!obj(raw)||(!obj(raw.main)&&!obj(raw.dane))||(raw.main&&raw.dane))throw Error('Wybierz pełny backup z kolekcją główną (main lub dane).');
 const data=snapshot(raw.main??raw.dane);
 return {data,unknown:unknownRewards(data.talie,data.czlonkowie,data.posiadane).length,active:!!(raw.main??raw.dane).aktywnaWymiana};
}
export function inputFor(loaded,kind,{excludedD=[],excludedR=[],targets={}}={}){
 if(loaded.unknown)throw Error('Brak wartości AMMO nagród K6+ — uzupełnij dane przed porównaniem.');
 const ids=loaded.data.czlonkowie.map(p=>String(p.id));
 return comparisonInput(loaded.data,kind,null,{strategy:'balanced',receiverIds:ids.filter(p=>!excludedR.includes(p)),donorIds:ids.filter(p=>!excludedD.includes(p)),requestedCounts:targets});
}
export function commonReport(input,rows){
 if(!Array.isArray(rows))throw Error('Brak wyniku.');
 const a=adapt(input),plan=a.fromLegacy(rows),m=evaluate(a.s,plan);
 if(!m.valid)throw Error('Plan nielegalny.');
 const smart=smartAmmoReport(a.s,plan),summary=ordinaryReport(input,a.toPreview(plan));
 return {...m,preparedNew:smart.prepared,tiers:smart.closedByReward,max:Math.max(0,...Object.values(m.received)),summary,
  slots:plan.map(x=>JSON.stringify(x)).sort()};
}
export function differences(prod,cand){
 const tiers=[...new Set([...prod.tiers,...cand.tiers].map(x=>x.reward))].sort((a,b)=>b-a);
 let a=0,b=0;const losses=[];
 for(const t of tiers){a+=prod.tiers.find(x=>x.reward===t)?.count??0;b+=cand.tiers.find(x=>x.reward===t)?.count??0;if(b<a)losses.push(t);}
 return {losses,ammo:cand.ammo-prod.ammo,deckAmmo:cand.ammo_decks-prod.ammo_decks,circles:cand.circles-prod.circles,
  prepared:cand.preparedNew-prod.preparedNew,sends:cand.sends-prod.sends,receivers:cand.receivers-prod.receivers,
  same:JSON.stringify(prod.slots)===JSON.stringify(cand.slots)};
}
// The solver's internal BALANCED reference is not the separately timed
// production worker. Confirm the reported tradeoff against the independent
// legal result; do not imply that undiscovered variants are impossible.
export function validateTradeoff(t,report){
 const fail=()=>{throw Error('Niespójne metryki SMART AMMO 1.1.');};
 const fields=['baseAmmo','baseDeckAmmo','baseReceivers','ammoGain','deckAmmoGain','receiversDelta','receiverLossLimit','ammoPerLostReceiver'];
 if(!obj(t)||!fields.every(k=>Number.isFinite(t[k]))||
  !Number.isInteger(t.baseReceivers)||t.baseReceivers<0||t.baseReceivers>20||
  t.baseAmmo<t.baseDeckAmmo||t.baseDeckAmmo<0||t.ammoPerLostReceiver!==2000||
  t.receiverLossLimit!==Math.min(2,Math.floor(t.baseReceivers*.2))||
  report.ammo-t.baseAmmo!==t.ammoGain||report.ammo_decks-t.baseDeckAmmo!==t.deckAmmoGain||
  report.receivers-t.baseReceivers!==t.receiversDelta)fail();
 const lost=Math.max(0,-t.receiversDelta);
 if(lost>t.receiverLossLimit||t.ammoGain<lost*2000||t.deckAmmoGain<lost*2000||!Array.isArray(t.variants))fail();
 const buckets=new Set();
 for(const v of t.variants){
  if(!obj(v)||!Number.isInteger(v.lost)||v.lost<0||v.lost>t.receiverLossLimit||buckets.has(v.lost)||
   !Number.isInteger(v.receivers)||v.receivers<0||v.receivers>20||Math.max(0,t.baseReceivers-v.receivers)!==v.lost||
   !Number.isFinite(v.ammo)||!Number.isFinite(v.deckAmmo)||v.ammo<v.deckAmmo||
   v.ammo-t.baseAmmo<v.lost*2000||v.deckAmmo-t.baseDeckAmmo<v.lost*2000)fail();
  buckets.add(v.lost);
 }
 if(!buckets.has(0)||!t.variants.some(v=>v.ammo===report.ammo&&v.deckAmmo===report.ammo_decks&&v.receivers===report.receivers))fail();
 return t;
}
