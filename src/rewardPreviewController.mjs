/* global globalThis */
import {startComparison} from './v4Controller.mjs';
// No fallback on the UI thread, no partial result presented as final.
export function startRewardPreview(input,{WorkerClass=globalThis.Worker,startOld=startComparison,timeout=10000,budgetMs=2200,onStage=()=>{}}={}){
 let old,worker,timer,settled=false,resolve;
 const promise=new Promise(r=>{resolve=r;});
 const finish=(status,result=null,error=null)=>{if(settled)return;settled=true;clearTimeout(timer);old?.cancel();if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();}resolve({status,result,error});};
 try{
  old=startOld(input,{WorkerClass,budgetMs,onStage});
  old.promise.then(out=>{
   if(settled)return;
   if(out.status!=='done'||out.result?.phase!=='final'){finish(out.status,null,out.error);return;}
   try{
    onStage('reward');
    const id=globalThis.crypto.randomUUID();
    worker=new WorkerClass('/v4/reward-preview-worker.mjs?v=decision-explainer-1',{type:'module'});
    worker.onmessage=({data})=>{
     if(settled||data?.id!==id)return;
     const r=data.result;
     if(data.ok!==true||!r||![r.v1,r.old,r.next].every(m=>m?.valid===true)||![r.rows1,r.rowsOld,r.rowsNext].every(Array.isArray)){finish('error',null,data.error||'Błędny wynik porównania');return;}
     finish('done',r);
    };
    worker.onerror=e=>finish('error',null,e.message||'Błąd workera');
    worker.onmessageerror=()=>finish('error',null,'Niepoprawna wiadomość workera');
    timer=setTimeout(()=>finish('timeout',null,'Limit czasu REWARD 2.0'),timeout);
    worker.postMessage({id,input,legacy:out.result.rows1,oldV4:out.result.rows4,budgetMs});
   }catch(e){finish('error',null,String(e.message||e));}
  }).catch(e=>finish('error',null,String(e.message||e)));
 }catch(e){finish('error',null,String(e.message||e));}
 return {promise,cancel:()=>finish('cancelled')};
}
