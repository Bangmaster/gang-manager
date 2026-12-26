// Read-only capture adapter. Never awaits analytics in a trade transaction.
import {previewDetail} from './exchangeIntelligenceDetails.mjs';
export const EXCHANGE_ORIGIN='https://gang-manager-beta.vercel.app';
const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200;
const int=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export function exchangeRowSignature(rows,eventV4=false){
 if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid rows');
 const donors=new Set(),slots=new Set(),result=[];
 for(const r of rows){
  const values=eventV4?[r?.donorId,r?.receiverId,r?.deckId,r?.card??r?.karta]:[r?.od,r?.do,r?.talia,r?.karta];
  if(!values.every(text)||values[0]===values[1]||donors.has(values[0]))throw Error('Invalid row');
  const slot=JSON.stringify(values.slice(1));if(slots.has(slot))throw Error('Duplicate slot');
  donors.add(values[0]);slots.add(slot);result.push(values);
 }
 return JSON.stringify(result);
}
export function exchangeRowCounts(signature){
 const rows=JSON.parse(signature),receivers=new Map();
 for(const [,p] of rows)receivers.set(p,(receivers.get(p)||0)+1);
 return {sends:rows.length,receivers:receivers.size,maxReceived:Math.max(0,...receivers.values())};
}
// Summary is already calculated by the existing preview; this never calls an engine.
export function analyticsPlan(report,kind){
 try{
  if(!report||!Array.isArray(report.players)||!Array.isArray(report.closures))return null;
  const {sends,receivers,maxReceived,circles}=report;
  const prepared=report.players.filter(p=>[5,6].includes(p.total-p.before)&&p.total-p.after===4).length;
  const ammo=kind==='event'||report.unknownAmmo===true||!int(report.knownAmmo,1000000000)?null:report.knownAmmo;
  if(![sends,receivers,maxReceived,circles,prepared,report.closures.length].every(v=>int(v,20)))return null;
  return {sends,receivers,maxReceived,decks:report.closures.length,circles,prepared,ammo};
 }catch{return null;}
}
export function analyticsComparison(v1,v4,kind){
 const a=analyticsPlan(v1,kind),b=analyticsPlan(v4,kind);
 return a&&b?{v1:a,v4:b}:null;
}
// Build optional anonymous diagnostics from the already calculated reports only.
export function analyticsDiagnostics(v1,v4,choice,kind,requests){
 try{
  const a=previewDetail(v1,analyticsPlan(v1,kind),kind,requests),b=previewDetail(v4,analyticsPlan(v4,kind),kind,requests);
  return {selected:choice==='v1'?a:b,comparison:a&&b?{v1:a,v4:b}:null};
 }catch{return null;}
}
const browser=()=>typeof window==='undefined'?null:window;
export async function exchangeAnalyticsRequest(body,{fetcher=browser()?.fetch?.bind(browser()),origin=browser()?.location?.origin}={}){
 if(origin!==EXCHANGE_ORIGIN||typeof fetcher!=='function')return {ok:false,code:'unavailable'};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  const res=await fetcher('/api/exchange-intelligence',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  if(!res.ok)return {ok:false,code:res.status===401?'session':res.status===503?'disabled':'unavailable'};
  const data=await res.json();return data?.ok===true?data:{ok:false,code:'unavailable'};
 }catch{return {ok:false,code:'unavailable'};}finally{clearTimeout(timer);}
}
// Everything including argument processing is deferred beyond the successful write.
export function captureExchangeAfterCommit(roundId,rows,eventV4,telemetry){
 void Promise.resolve().then(async()=>{
  const scope=browser();
  if(scope?.location?.origin!==EXCHANGE_ORIGIN||!scope.crypto?.subtle)return;
  const signature=exchangeRowSignature(rows,eventV4);
  const bytes=await scope.crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature));
  const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  await exchangeAnalyticsRequest({action:'capture',roundId,digest,telemetry:telemetry??null,buildId:process.env.REACT_APP_BUILD_ID??null});
 }).catch(()=>{});
}
export function finalizeExchangeAfterCommit(roundId){
 if(typeof roundId!=='string')return;
 void Promise.resolve().then(()=>exchangeAnalyticsRequest({action:'close',roundId})).catch(()=>{});
}
export function logoutExchangeAnalytics(){void Promise.resolve().then(()=>exchangeAnalyticsRequest({action:'logout'})).catch(()=>{});}
