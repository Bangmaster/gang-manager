import {validateEventV4} from './eventV4Priority.mjs';
function controllerFactory(validate){
 function start(input,{workerFactory,timeoutMs=5000,maxStates=2500}={}){
  if(typeof workerFactory!=="function"||!Number.isFinite(timeoutMs)||timeoutMs<=0)throw Error("Invalid preview worker options");
  let worker,timer,settled=false,resolve;
  const snapshot=JSON.parse(JSON.stringify(input));
  const promise=new Promise(r=>{resolve=r});
  function finish(status,result=null,error=null){
   if(settled)return;settled=true;clearTimeout(timer);
   if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate()}
   resolve({status,result,error});
  }
  try{
   worker=workerFactory();
   worker.onmessage=({data})=>{
    if(data?.type!=="result"){finish("error",null,String(data?.error||"Nieprawidłowa odpowiedź workera."));return}
    try{
     const score=validate(snapshot,data.result.rows),search=data.result.search;
     if(!search||typeof search.globalOptimalityProven!=="boolean"||typeof search.truncated!=="boolean"||!Number.isSafeInteger(search.states)||search.states<1||search.states>maxStates)throw Error("Nieprawidłowe metadane obliczeń.");
     finish("done",{rows:data.result.rows,score,search});
    }catch(e){finish("error",null,String(e.message||e))}
   };
   worker.onerror=e=>finish("error",null,String(e.message||"Błąd workera."));
   worker.onmessageerror=()=>finish("error",null,"Nieprawidłowa wiadomość workera.");
   timer=setTimeout(()=>finish("timeout",null,"Przekroczono limit czasu obliczeń."),timeoutMs);
   worker.postMessage({input:snapshot,maxStates});
  }catch(e){finish("error",null,String(e.message||e))}
  return {promise,cancel:()=>finish("cancelled")};
 }
 return {startEventPreview:start};
}
export const {startEventPreview}=controllerFactory(validateEventV4);
