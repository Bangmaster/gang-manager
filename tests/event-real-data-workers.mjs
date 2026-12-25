import {eventBaselineParams,metrics} from './event-real-data-core.mjs';
import {startEventPreview} from '../src/eventV4PreviewController.mjs';

export function blobWorker(source){
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
}
function v1Job(snapshot,source){
 let worker,timer,settled=false,resolve;
 const promise=new Promise(r=>{resolve=r;});
 const done=(status,report=null,error=null)=>{
  if(settled)return;settled=true;clearTimeout(timer);if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();}
  resolve({status,report,error});
 };
 try{
  worker=blobWorker(source);
  worker.onmessage=({data})=>{
   if(data?.id!=='real-data-v1')return;
   try{if(data.ok!==true)throw Error(data.error||'Błąd V1.');done('done',metrics(snapshot,data.wynik?.planoweWymiany,true));}
   catch(e){done('error',null,e.message);}
  };
  worker.onerror=()=>done('error',null,'Błąd workera V1.');
  worker.onmessageerror=()=>done('error',null,'Nieprawidłowa odpowiedź V1.');
  timer=setTimeout(()=>done('timeout',null,'Limit czasu V1.'),45000);
  worker.postMessage({id:'real-data-v1',wersja:'v1',parametry:eventBaselineParams(snapshot.data,snapshot.input)});
 }catch(e){done('error',null,e.message);}
 return {promise,cancel:()=>done('cancelled')};
}
function v4Job(snapshot,source){
 const job=startEventPreview(snapshot.input,{workerFactory:()=>blobWorker(source),waitStreak:snapshot.waitStreak,timeoutMs:45000,maxStates:2500});
 return {cancel:job.cancel,promise:job.promise.then(r=>{
  if(r.status!=='done')return {...r,report:null};
  try{return {status:'done',report:metrics(snapshot,r.result.rows),search:r.result.search};}
  catch(e){return {status:'error',report:null,error:e.message};}
 })};
}
export function startComparison(snapshot,sources){
 // Shared snapshot is not mutated. Each worker receives its own structured clone.
 const jobs=[v1Job(snapshot,sources.v1),v4Job(snapshot,sources.production),v4Job(snapshot,sources.candidate)];
 return {promise:Promise.all(jobs.map(j=>j.promise)),cancel:()=>jobs.forEach(j=>j.cancel())};
}
