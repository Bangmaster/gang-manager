/* global globalThis */
// Isolated two-stage job; never executes either algorithm on UI thread.
export const V4_COMPARISON_DEFAULTS=Object.freeze({baselineTimeout:45000,optimizationTimeout:10000,budgetMs:2200});
export function startComparison(input,{WorkerClass=globalThis.Worker,baselineTimeout=V4_COMPARISON_DEFAULTS.baselineTimeout,optimizationTimeout=V4_COMPARISON_DEFAULTS.optimizationTimeout,budgetMs=V4_COMPARISON_DEFAULTS.budgetMs,onStage=()=>{},onCandidate=()=>{}}={}){
 const id=globalThis.crypto.randomUUID();let worker,timer,settled=false,phase='v1',candidate=null,resolve,started=performance.now(),baselineMs=null;
 const promise=new Promise(r=>{resolve=r;});
 const clear=()=>{clearTimeout(timer);if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();worker=null;}};
 const finish=(status,error)=>{if(settled)return;settled=true;clear();resolve({status,error,result:status==='cancelled'?null:candidate,baselineMs,wallMs:performance.now()-started});};
 const spawn=(url,options,timeout,receive)=>{clear();const w=new WorkerClass(url,options);worker=w;w.onmessage=({data})=>{if(settled||worker!==w||data?.id!==id)return;try{receive(data);}catch(e){finish('error',String(e.message||e));}};w.onerror=e=>{if(worker===w)finish('error',e.message||'Błąd workera');};w.onmessageerror=()=>{if(worker===w)finish('error','Niepoprawna wiadomość workera');};timer=setTimeout(()=>finish('timeout',phase==='v1'?'Limit czasu V1':'Limit czasu V4'),timeout);return w;};
 try{
 const w=spawn('/algorytmWorker.js?v=20261206-event-circles',{},baselineTimeout,d=>{
  if(d.ok!==true||!Array.isArray(d.wynik?.planoweWymiany))throw Error(d.error||'Błędny wynik V1');
  baselineMs=performance.now()-started;phase='v4';onStage('v4');const v=spawn('/v4/compare-worker.mjs?v=strategy-4.2',{type:'module'},optimizationTimeout,x=>{
   if(x.type==='error')throw Error(x.error);if(!['candidate','done'].includes(x.type))return;
   const r=x.result;if(r?.v1?.valid!==true||r?.v4?.valid!==true||!Array.isArray(r.rows1)||!Array.isArray(r.rows4))throw Error('Brak zweryfikowanego wyniku');
   candidate=r;onCandidate(r);if(x.type==='done')finish('done');
  });v.postMessage({id,input,legacy:d.wynik,budgetMs});
 });onStage('v1');w.postMessage({id,wersja:'v1',parametry:input.params});
 }catch(e){finish('error',String(e.message||e));}
 return {promise,cancel:()=>finish('cancelled')};
}
