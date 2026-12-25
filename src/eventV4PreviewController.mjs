import {validateEventV4,compareEventScores} from './eventV4Priority.mjs';
function controllerFactory(validate){
 function start(input,{workerFactory,timeoutMs=10000,maxStates=2500,waitStreak={}}={}){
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
     const guard=search.strategyGuard;
     const nonneutral=Object.values(snapshot.engagement??{}).some(v=>Math.round(v*1000)!==500);
     const custom=snapshot.strategy!==undefined&&(snapshot.strategy!=="max-profit"||Object.keys(snapshot.requestedCounts??{}).length>0);
     if(custom){if(search.strategyApplied!==snapshot.strategy||search.globalOptimalityProven||guard!==undefined)throw Error("Nieprawidłowe metadane strategii.");}
     else if(!search.globalOptimalityProven&&nonneutral){
      if(!guard||!["engaged","neutral-baseline"].includes(guard.selected)||guard.engagedStates!==search.states||![guard.baselineStates,guard.engagedStates].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=maxStates)||guard.totalStates!==guard.baselineStates+guard.engagedStates||!Array.isArray(guard.baselineVector)||guard.baselineVector.length!==score.vector.length||!guard.baselineVector.every(Number.isSafeInteger)||compareEventScores(score.vector,guard.baselineVector)<0||(guard.selected==="neutral-baseline"&&compareEventScores(score.vector,guard.baselineVector)!==0))throw Error("Nieprawidłowa ochrona priorytetów.");
     }else if(guard!==undefined)throw Error("Nieoczekiwane metadane ochrony priorytetów.");
     finish("done",{rows:data.result.rows,score,search});
    }catch(e){finish("error",null,String(e.message||e))}
   };
   worker.onerror=e=>finish("error",null,String(e.message||"Błąd workera."));
   worker.onmessageerror=()=>finish("error",null,"Nieprawidłowa wiadomość workera.");
   timer=setTimeout(()=>finish("timeout",null,"Przekroczono limit czasu obliczeń."),timeoutMs);
   worker.postMessage({input:snapshot,maxStates,waitStreak:snapshot.strategy==='balanced'?JSON.parse(JSON.stringify(waitStreak)): {}});
  }catch(e){finish("error",null,String(e.message||e))}
  return {promise,cancel:()=>finish("cancelled")};
 }
 return {startEventPreview:start};
}
export const {startEventPreview}=controllerFactory(validateEventV4);
