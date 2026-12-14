/* global globalThis */
// Optional third comparison, independent of the existing two-worker controller.
export function startTargeted(input,targets,{WorkerClass=globalThis.Worker,timeoutMs=45000}={}){
 const id=globalThis.crypto.randomUUID();let worker,timer,settled=false,resolve;
 const promise=new Promise(r=>{resolve=r;});
 const finish=(status,rows,error)=>{if(settled)return;settled=true;clearTimeout(timer);if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();}resolve({status,rows,error});};
 try{
  const valid=new Set(input.allMembers.map(p=>String(p.id)));
  if(!Object.entries(targets).length||Object.entries(targets).some(([p,n])=>!valid.has(p)||!Number.isInteger(n)||n<1||n>4))throw Error('Nieprawidłowe cele');
  worker=new WorkerClass('/algorytmWorker.js?v=20261206-event-circles');worker.onmessage=({data})=>{if(data?.id!==id)return;if(data.ok!==true||!Array.isArray(data.wynik?.planoweWymiany)){finish('error',null,data.error||'Błędny wynik V1');return;}finish('done',data.wynik.planoweWymiany);};
  worker.onerror=e=>finish('error',null,e.message||'Błąd workera');worker.onmessageerror=()=>finish('error',null,'Błędna wiadomość workera');
  timer=setTimeout(()=>finish('timeout',null,'Limit czasu V1 celowany'),timeoutMs);
  worker.postMessage({id,wersja:'v1',parametry:{...input.params,tryb:'celowany',celowaKolejka:{...targets},sprawiedliwe:false}});
 }catch(e){finish('error',null,e.message);}
 return {promise,cancel:()=>finish('cancelled',null,'Anulowano')};
}
