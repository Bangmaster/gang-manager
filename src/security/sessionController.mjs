// UI session boundary. All identity and role data must come from verified server profile.
const closed=Object.freeze({status:'signed-out',user:null,error:null});
const busy=Object.freeze({status:'checking',user:null,error:null});
const roleMap=Object.freeze({admin:'admin',deputy:'zastepca',member:'czlonek'});
// Only a trusted transport adapter may classify an unavailable profile request.
export class SessionTransportUnavailable extends Error{
 constructor(){super('session-unavailable');this.name='SessionTransportUnavailable';}
}
const sameScope=(a,b)=>a&&b&&a.uid===b.uid&&a.login===b.login&&a.rola===b.rola&&a.membershipVersion===b.membershipVersion;
export function createSessionController({identity,request}){
 if(!identity||typeof request!=='function')throw Error('missing-session-adapter');
 let state=closed,epoch=0,tail=Promise.resolve(),verified=null;
 const listeners=new Set();
 const emit=s=>{state=Object.freeze(s);for(const fn of listeners)fn();};
 async function profile(){
  const current=await identity.current();
  if(!current?.uid||!current.token)throw Error('session-denied');
  const p=await request('profile',{},current.token);
  const after=await identity.current();
  if(!after||after.uid!==current.uid||p?.uid!==current.uid||typeof p.login!=='string'||!p.login.trim()||!Object.hasOwn(roleMap,p.role)||!Number.isSafeInteger(p.membershipVersion)||p.membershipVersion<1)throw Error('session-denied');
  return Object.freeze({uid:p.uid,login:p.login,rola:roleMap[p.role],membershipVersion:p.membershipVersion});
 }
 function enqueue(work,initial=busy,error='Nie udało się potwierdzić sesji. Zaloguj się ponownie.',expected=null){
  const gen=++epoch;
  if(!expected)verified=null;
  emit(initial);
  const result=tail.then(async()=>{
   if(gen!==epoch)return;
   try{
    const user=await work();
    if(gen!==epoch)return;
    if(expected&&!sameScope(expected,user))throw Error('session-denied');
    verified=user;
    emit(user?{status:'ready',user,error:null}:closed);
   }catch(e){
    if(gen!==epoch)return;
    if(expected&&e instanceof SessionTransportUnavailable){
     // No trusted public user or protected view until successful re-verification.
     emit({status:'suspended',user:null,error:'Nie można teraz zweryfikować sesji. Sprawdź połączenie.'});
     return;
    }
    verified=null;
    try{await identity.signOut();}catch{/* UI remains closed even if local SDK cleanup fails. */}
    if(gen===epoch)emit({status:'signed-out',user:null,error});
   }
  });
  tail=result.catch(()=>{});
  return result;
 }
 const login=(nick,password)=>enqueue(async()=>{
  await identity.signOut();
  const result=await request('login',{nick,password});
  if(typeof result?.token!=='string'||!result.token)throw Error('session-denied');
  await identity.signIn(result.token);
  return profile();
 },busy,'Nie udało się zalogować. Sprawdź dane lub spróbuj ponownie później.');
 const activate=(nick,code,password)=>enqueue(async()=>{
  await identity.signOut();
  await request('activate',{nick,code,password});
  // Activation never creates a trusted local session. Explicit login follows.
  return null;
 },busy,'Nie udało się aktywować konta. Sprawdź dane i kod zaproszenia.');
 const refresh=()=>verified&&['ready','suspended'].includes(state.status)?enqueue(profile,busy,undefined,verified):Promise.resolve();
 const logout=()=>enqueue(async()=>{await identity.signOut();return null;},closed);
 return Object.freeze({getSnapshot:()=>state,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},login,activate,refresh,logout});
}
