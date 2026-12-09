// Browser journal for the isolated secure-session fixture. Not an authorization boundary.
// No tokens, credentials, legacy App integration or automatic dispatch.
// Explicit releaseLab mode is isolated; ordinary v1 callers never delete or unlock.
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const str=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const id=x=>str(x)||Number.isSafeInteger(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const fields={confirm:['type','requestId','expectedRevision','roundId','roundVersion','memberId','value','eventEpoch'],card:['type','requestId','expectedRevision','collection','memberId','deckId','cardName','field','value','eventEpoch']};
function canonical(x){
 if(!x||!Object.hasOwn(fields,x.type)||!exact(x,fields[x.type])||typeof x.requestId!=='string'||!/^[A-Za-z0-9_-]{16,80}$/.test(x.requestId)||!positive(x.expectedRevision)||!id(x.memberId)||!(x.eventEpoch===null||str(x.eventEpoch)))fail('invalid-command');
 if(x.type==='confirm'){
  if(!id(x.roundId)||!Number.isSafeInteger(x.roundVersion)||x.roundVersion<0||typeof x.value!=='boolean')fail('invalid-command');
 }else if(!['main','event'].includes(x.collection)||!id(x.deckId)||!str(x.cardName)||!['owned','duplicate'].includes(x.field)||!(x.value===null||typeof x.value==='boolean'))fail('invalid-command');
 return Object.freeze(Object.fromEntries(fields[x.type].map(k=>[k,x[k]])));
}
const scopeKeys=['uid','login','rola','membershipVersion'];
function scope(x){
 if(!x||!str(x.uid)||!str(x.login)||!['admin','zastepca','czlonek'].includes(x.rola)||!positive(x.membershipVersion))fail('session-denied');
 return Object.freeze(Object.fromEntries(scopeKeys.map(k=>[k,x[k]])));
}
const sameScope=(a,b)=>scopeKeys.every(k=>a[k]===b[k]);
// Record schema is independent of the existing IndexedDB store layout. Do not
// create a second database to bypass an unresolved v1 record for this UID.
const nonceOK=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
// Namespace/digest may contain underscores; use the anchored capture for sequence.
function fencedId(x){
 const p=typeof x==='string'&&/^F_([A-Za-z0-9_-]{22})_([1-9a-z][0-9a-z]{0,10})_([A-Za-z0-9_-]{43})$/.exec(x);
 if(!p)return false;
 const n=parseInt(p[2],36);return positive(n)&&n<Number.MAX_SAFE_INTEGER&&n.toString(36)===p[2];
}
function newNonce(){
 const bytes=new Uint8Array(16);
 if(typeof window==='undefined'||typeof window.crypto?.getRandomValues!=='function')fail('journal-unavailable');
 window.crypto.getRandomValues(bytes);
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
function readRecord(record,uid){
 const v1=exact(record,['uid','actor','intent']);
 const v2=exact(record,['uid','actor','intent','recordVersion','nonce'])&&record.recordVersion===2&&nonceOK(record.nonce);
 if((!v1&&!v2)||record.uid!==uid||!exact(record.actor,scopeKeys))fail('journal-corrupt');
 let actor,intent;
 try{actor=scope(record.actor);intent=canonical(record.intent);}catch{fail('journal-corrupt');}
 if(actor.uid!==uid||(v2&&!fencedId(intent.requestId)))fail('journal-corrupt');
 return Object.freeze({uid,actor,intent,recordVersion:v2?2:1,nonce:v2?record.nonce:null});
}
const sameRecord=(a,b)=>a.recordVersion===2&&b.recordVersion===2&&a.uid===b.uid&&a.nonce===b.nonce&&sameScope(a.actor,b.actor)&&JSON.stringify(a.intent)===JSON.stringify(b.intent);
const proofKeys=['status','requestId','releaseConfirmed','slotState','nextIntentPossible','snapshot'];
const sharedViews=['collections','event','round','history','battles'];
function releaseProof(out,intent){
 if(!out||out.requestId!==intent.requestId||!['unknown','retired','committed','unchanged','cancelled'].includes(out.status)||typeof out.releaseConfirmed!=='boolean'||typeof out.nextIntentPossible!=='boolean'||!['empty','same','other'].includes(out.slotState))fail('proof-invalid');
 const terminal=['committed','unchanged','cancelled'].includes(out.status);
 const hasRevision=out.status==='committed'||out.status==='unchanged';
 if(!exact(out,hasRevision?[...proofKeys,'outcomeRevision']:proofKeys))fail('proof-invalid');
 if(hasRevision&&(!positive(out.outcomeRevision)||out.outcomeRevision!==intent.expectedRevision+(out.status==='committed'?1:0)))fail('proof-invalid');
 if((!terminal&&out.releaseConfirmed)||(out.releaseConfirmed&&out.slotState==='same')||(terminal&&!out.releaseConfirmed&&out.slotState!=='same'))fail('proof-invalid');
 const eligible=terminal&&out.releaseConfirmed&&out.slotState==='empty';
 if(out.nextIntentPossible!==eligible)fail('proof-invalid');
 if(!eligible){if(out.snapshot!==null)fail('proof-invalid');return null;}
 if(!exact(out.snapshot,['revision','views'])||!positive(out.snapshot.revision)||!exact(out.snapshot.views,sharedViews)||sharedViews.some(k=>out.snapshot.views[k]!==null&&typeof out.snapshot.views[k]!=='object')||(hasRevision&&out.snapshot.revision<out.outcomeRevision))fail('proof-invalid');
 return Object.freeze({status:'released',requestId:intent.requestId,revision:out.snapshot.revision});
}
export const JOURNAL_NAME='family-secure-journal-lab-v1';
export function createBrowserJournal({controller,indexedDB=(typeof window==='undefined'?undefined:window.indexedDB),name=JOURNAL_NAME,releaseLab=false}){
 if(!controller||typeof controller.getSnapshot!=='function'||!indexedDB)fail('journal-unavailable');
 const ready=()=>{const s=controller.getSnapshot();if(s?.status!=='ready')fail('session-denied');return {s,actor:scope(s.user)};};
 const still=s=>{if(controller.getSnapshot()!==s)fail('session-changed');};
 function open(provision=false){
  return new Promise((resolve,reject)=>{
   let r,settled=false;
   const bad=()=>{if(!settled){settled=true;reject(Error('journal-unavailable'));}};
   try{r=indexedDB.open(name,1);}catch{bad();return;}
   r.onupgradeneeded=e=>{
    if(!provision||e.oldVersion!==0){r.transaction.abort();return;}
    r.result.createObjectStore('pending',{keyPath:'uid'});
    const meta=r.result.createObjectStore('meta');
    meta.add({schema:1},'schema');
   };
   r.onblocked=bad;r.onerror=bad;
   r.onsuccess=()=>{
    const db=r.result;
    if(settled||!db.objectStoreNames.contains('pending')||!db.objectStoreNames.contains('meta')){db.close();bad();return;}
    settled=true;db.onversionchange=()=>db.close();resolve(db);
   };
  });
 }
 async function transaction(mode,provision,work,guard=null){
  const db=await open(provision);
  try{
   return await new Promise((resolve,reject)=>{
    let tx,result,problem=null,unsubscribe=null;
    try{tx=mode==='readwrite'?db.transaction(['pending','meta'],mode,{durability:'strict'}):db.transaction(['pending','meta'],mode);}catch{reject(Error('journal-unavailable'));return;}
    const abort=e=>{problem=e;try{tx.abort();}catch{}};
    const cleanup=()=>{if(unsubscribe)unsubscribe();};
    tx.oncomplete=()=>{cleanup();problem?reject(problem):resolve(result);};
    tx.onabort=()=>{cleanup();reject(problem||Error('journal-unavailable'));};
    if(guard){
     const check=()=>{try{still(guard);}catch(e){abort(e);}};
     try{unsubscribe=controller.subscribe(check);check();}catch(e){abort(e);}
    }
    tx.onerror=()=>{};
    const meta=tx.objectStore('meta').get('schema');
    meta.onsuccess=()=>{
     try{if(!exact(meta.result,['schema'])||meta.result.schema!==1)fail('journal-corrupt');work(tx.objectStore('pending'),v=>{result=v;},abort);}catch(e){abort(e);}
    };
   });
  }finally{db.close();}
 }
 // Explicit lab provisioning only. Never called by recovery or reserve.
 const provision=()=>transaction('readonly',true,(_store,done)=>done(true));
 async function reserve(input){
  const {s,actor}=ready(),intent=canonical(input);
  if(releaseLab===true&&!fencedId(intent.requestId))fail('invalid-command');
  const entry=releaseLab===true?{uid:actor.uid,actor,intent,recordVersion:2,nonce:newNonce()}:{uid:actor.uid,actor,intent};
  await transaction('readwrite',false,(store,done,abort)=>{
   const get=store.get(actor.uid);
   get.onsuccess=()=>{
    try{
     if(get.result!==undefined)fail('pending-exists');
     still(s);
     store.add(entry);done(true);
    }catch(e){abort(e);}
   };
  });
  // A changed session cannot dispatch; committed reservation remains quarantined.
  still(s);
  return intent;
 }
 async function inspect(inspectOutcome){
  const {s,actor}=ready();
  const record=await transaction('readonly',false,(store,done)=>{
   const get=store.get(actor.uid);get.onsuccess=()=>done(get.result);
  });
  still(s);
  if(record===undefined)return {status:'empty'};
  const {actor:original,intent}=readRecord(record,actor.uid);
  if(!sameScope(original,actor))return {status:'quarantined'};
  if(typeof inspectOutcome!=='function')fail('journal-unavailable');
  const out=await inspectOutcome(intent,s);
  still(s);
  if(exact(out,['status'])&&out.status==='unknown')return {status:'unknown'};
  if(!exact(out,['status','revision'])||!['committed','unchanged'].includes(out.status)||!positive(out.revision)||out.revision!==intent.expectedRevision+(out.status==='committed'?1:0))fail('outcome-invalid');
  // Historical server outcome is NOT permission to clear or to issue a replacement.
  return {status:out.status,revision:out.revision};
 }
 // A trusted lab adapter supplies a fresh proof for this exact input/session.
 // Never accept a caller-provided outcome object or use the legacy outcome route.
 async function reconcileRelease(readProof){
  const {s,actor}=ready();
  if(typeof controller.subscribe!=='function'||typeof readProof!=='function')fail('journal-unavailable');
  const raw=await transaction('readonly',false,(store,done)=>{
   const get=store.get(actor.uid);get.onsuccess=()=>done(get.result);
  });
  still(s);
  if(raw===undefined)return {status:'empty-blocked'};
  const entry=readRecord(raw,actor.uid);
  if(!sameScope(entry.actor,actor))return {status:'quarantined'};
  if(entry.recordVersion!==2)return {status:'legacy-blocked'};
  const out=await readProof(Object.freeze({requestId:entry.intent.requestId,input:entry.intent}),s);
  still(s);
  const released=releaseProof(out,entry.intent);
  if(!released)return {status:'blocked'};
  await transaction('readwrite',false,(store,done,abort)=>{
   const get=store.get(actor.uid);
   get.onsuccess=()=>{
    try{
     still(s);
     if(get.result===undefined||!sameRecord(entry,readRecord(get.result,actor.uid)))fail('journal-changed');
     const deletion=store.delete(actor.uid);
     deletion.onsuccess=()=>{try{still(s);done(true);}catch(e){abort(e);}};
    }catch(e){abort(e);}
   };
  },s);
  // A commit may precede session invalidation. Do not recreate the deleted
  // record or publish readiness. Any next action needs fresh server admission.
  still(s);
  return released;
 }
 return Object.freeze(releaseLab===true?{provision,reserve,inspect,reconcileRelease}:{provision,reserve,inspect});
}
