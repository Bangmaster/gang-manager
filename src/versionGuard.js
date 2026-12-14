export const buildId = process.env.REACT_APP_BUILD_ID;
export const validBuildId = id => typeof id==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function needsUpdate(current,remote) {
  return validBuildId(current)&&validBuildId(remote?.id)&&current!==remote.id;
}
let pending=0;
const listeners=new Set();
export function pendingConfirmationWrites(){return pending;}
export function subscribeConfirmationWrites(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
function notify(){for(const fn of listeners)fn(pending);}
export async function withConfirmationWrite(fn){
  pending++;notify();
  try{return await fn();}
  finally{pending--;notify();}
}

export function createVersionMonitor({current,fetchVersion,onResult,visible=()=>true,now=()=>Date.now()}){
  let stopped=false,running=false,queued=false,found=false;
  async function check(force=false){
    if(stopped||(!force&&!visible()))return;
    if(running){queued=true;return;}
    running=true;
    try{
      const remote=await fetchVersion(now());
      if(stopped)return;
      if(!validBuildId(remote?.id))throw Error("Nieprawidłowa odpowiedź wersji");
      found=found||needsUpdate(current,remote);
      onResult({remote:remote.id,checkedAt:now(),error:null,update:found});
    }catch(e){if(!stopped)onResult({checkedAt:now(),error:String(e?.message||e),update:found});}
    finally{running=false;if(queued&&!stopped){queued=false;void check(true);}}
  }
  return {check,stop(){stopped=true;queued=false;}};
}

const drafts=new Set(),draftListeners=new Set();
export function pendingBattleDrafts(){return drafts.size;}
export function subscribeBattleDrafts(fn){draftListeners.add(fn);return ()=>draftListeners.delete(fn);}
export function setBattleDraft(token,dirty){
  const before=drafts.size;
  if(dirty)drafts.add(token);else drafts.delete(token);
  if(before!==drafts.size)for(const fn of draftListeners)fn(drafts.size);
}
export function updateMode(update,pending,draft){
  return !update?"normal":pending||draft?"deferred":"required";
}
export function canReloadForUpdate(){return pendingConfirmationWrites()===0&&pendingBattleDrafts()===0;}
export function withProtectedOperation(fn){return withConfirmationWrite(fn);}

 
// Local diagnostic timings: no player data, network requests or persistent storage.
const performanceEntries=[];
const performanceClock=()=>typeof performance!=="undefined"&&typeof performance.now==="function"?performance.now():Date.now();
export function readPerformance(){return performanceEntries.map(entry=>({...entry}));}
export async function measurePerformance(label,fn,isOk=()=>true){
  const start=performanceClock();
  let ok=false;
  try{const result=await fn();ok=!!isOk(result);return result;}
  finally{
    performanceEntries.push({label,ms:Math.max(0,Math.round(performanceClock()-start)),ok});
    if(performanceEntries.length>20)performanceEntries.shift();
  }
}
// Register the backup as a separate protected operation before releasing the save.
// The app's update remains deferred; the saved form need not wait for cleanup.
export function startProtectedBackup(label,backup,onFailure){
  return withProtectedOperation(async()=>{
    const warn=e=>{e.preventDefault();e.returnValue="";};
    const hasWindow=typeof window!=="undefined";
    if(hasWindow)window.addEventListener("beforeunload",warn);
    let ok=false;
    try{
      ok=await measurePerformance(label,backup,result=>result===true)===true;
    }catch(error){console.warn("Nie udało się wykonać kopii zapasowej.",error);}
    finally{if(hasWindow)window.removeEventListener("beforeunload",warn);}
    if(!ok){
      try{onFailure?.();}catch(error){console.warn("Nie udało się wyświetlić ostrzeżenia o kopii.",error);}
    }
    return ok;
  });
}
