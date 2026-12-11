// Per-installation consent. Account labels are legacy UI identities, not server authentication.
export const PREF_KEY="family_push_registration_v2";
export const LOCK_NAME="family-push-registration-v2";
export const validAccount=a=>a&&typeof a.login==="string"&&a.login.trim()===a.login&&a.login.length>0&&a.login.length<=128&&["admin","zastepca","czlonek"].includes(a.rola);
const validId=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
const same=(a,b)=>a?.login===b?.login&&a?.rola===b?.rola;
export function readRegistration(storage){
 const raw=storage.getItem(PREF_KEY);if(raw===null)return null;
 const p=JSON.parse(raw);
 if(!p||p.version!==2||!validId(p.id)||!validAccount(p.account)||!["enabled","disabled","pending-off"].includes(p.mode))throw Error("INVALID_PREFERENCE");
 return p;
}
export function createRegistrationController({storage,uuid,lock,permission,requestPermission,obtainToken,revokeToken,saveDevice,removeDevice,supported,online}){
 const write=p=>{storage.setItem(PREF_KEY,JSON.stringify(p));return p;};
 const result=(status,extra={})=>({status,...extra});
 const state=()=>readRegistration(storage);
 async function cleanup(p){
  write({...p,mode:"pending-off"});
  if(!online())return result("pending-off");
  // Both independent operations must succeed before claiming disabled.
  const results=await Promise.allSettled([Promise.resolve().then(()=>removeDevice(p.id)),Promise.resolve().then(()=>revokeToken())]);
  if(results.some(x=>x.status!=="fulfilled"||x.value===false))return result("pending-off");
  write({...p,mode:"disabled"});
  return result("disabled");
 }
 async function register(p,stillCurrent){
  if(!stillCurrent())return result("idle");
  if(permission()!=="granted")return result(permission()==="denied"?"denied":"idle");
  if(!online())return result("offline");
  const token=await obtainToken();
  if(typeof token!=="string"||!token.trim())return result("error");
  if(!stillCurrent()||!same(state()?.account,p.account)||state()?.mode!=="enabled")return cleanup(p);
  if(await saveDevice(p.id,{schemaVersion:2,enabled:true,nick:p.account.login,accountRole:p.account.rola,token})===false)return result("error");
  if(!stillCurrent())return cleanup(p);
  return result("registered");
 }
 async function run(fn){
  if(!supported())return result("unsupported");
  try{return await lock(fn);}catch{return result("error");}
 }
 return {
  async sync(account,stillCurrent=()=>true){
   if(!validAccount(account))return result("idle");
   return run(async()=>{
    if(!stillCurrent())return result("idle");
    const p=state();
    if(!p)return result(permission()==="denied"?"denied":"idle");
    if(p.mode==="pending-off"||(!same(p.account,account)&&p.mode==="enabled")||(p.mode==="enabled"&&permission()!=="granted")){
      const r=await cleanup(p);return r.status==="disabled"?result(permission()==="denied"?"denied":"idle"):r;
    }
    if(!same(p.account,account)||p.mode==="disabled")return result(permission()==="denied"?"denied":"disabled");
    return register(p,stillCurrent);
   });
  },
  async enable(account,stillCurrent=()=>true){
   if(!validAccount(account)||!supported())return result("unsupported");
   try{
    // Called directly from the click; never ask permission on startup.
    const allowed=permission()==="default"?await requestPermission():permission();
    if(allowed!=="granted")return result(allowed==="denied"?"denied":"idle");
    return run(async()=>{
     if(!stillCurrent())return result("idle");
     let p=state();
     if(p&&(p.mode==="pending-off"||(p.mode==="enabled"&&!same(p.account,account)))){
       const r=await cleanup(p);if(r.status!=="disabled")return r;
     }
     const id=p?.id||uuid();if(!validId(id))throw Error("INVALID_ID");
     p=write({version:2,id,account:{login:account.login,rola:account.rola},mode:"enabled"});
     return register(p,stillCurrent);
    });
   }catch{return result("error");}
  },
  async disconnect(account){
   if(!validAccount(account))return result("idle");
   try{const p=state();if(!p||!same(p.account,account)||p.mode==="disabled")return result("idle");}catch{return result("error");}
   return this.disable(account);
  },
  async disable(account){
   if(!validAccount(account))return result("idle");
   return run(async()=>{
    const p=state();
    // Never let an outdated tab revoke another account's registration.
    if(p&&!same(p.account,account))return result("idle");
    if(!p){
      // Record explicit opt-out even before the first V2 registration.
      const id=uuid();if(!validId(id))throw Error("INVALID_ID");
      return cleanup(write({version:2,id,account:{login:account.login,rola:account.rola},mode:"pending-off"}));
    }
    if(p.mode==="disabled")return result("disabled");
    return cleanup(p);
   });
  }
 };
}
