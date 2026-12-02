export const buildId = typeof process!=="undefined" ? process.env.REACT_APP_BUILD_ID : undefined;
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
