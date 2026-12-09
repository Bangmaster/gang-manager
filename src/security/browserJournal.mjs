// Browser journal for the isolated secure-session fixture. Not an authorization boundary.
// No tokens, credentials, legacy App integration, automatic dispatch, deletion or unlock.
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
export const JOURNAL_NAME='family-secure-journal-lab-v1';
export function createBrowserJournal({controller,indexedDB=(typeof window==='undefined'?undefined:window.indexedDB),name=JOURNAL_NAME}){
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
 async function transaction(mode,provision,work){
  const db=await open(provision);
  try{
   return await new Promise((resolve,reject)=>{
    let tx,result,problem=null;
    try{tx=mode==='readwrite'?db.transaction(['pending','meta'],mode,{durability:'strict'}):db.transaction(['pending','meta'],mode);}catch{reject(Error('journal-unavailable'));return;}
    const abort=e=>{problem=e;try{tx.abort();}catch{}};
    tx.oncomplete=()=>problem?reject(problem):resolve(result);
    tx.onabort=()=>reject(problem||Error('journal-unavailable'));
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
  await transaction('readwrite',false,(store,done,abort)=>{
   const get=store.get(actor.uid);
   get.onsuccess=()=>{
    try{
     if(get.result!==undefined)fail('pending-exists');
     still(s);
     store.add({uid:actor.uid,actor,intent});done(true);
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
  if(!exact(record,['uid','actor','intent'])||record.uid!==actor.uid||!exact(record.actor,scopeKeys))fail('journal-corrupt');
  const original=scope(record.actor),intent=canonical(record.intent);
  if(original.uid!==actor.uid)fail('journal-corrupt');
  if(!sameScope(original,actor))return {status:'quarantined'};
  if(typeof inspectOutcome!=='function')fail('journal-unavailable');
  const out=await inspectOutcome(intent,s);
  still(s);
  if(exact(out,['status'])&&out.status==='unknown')return {status:'unknown'};
  if(!exact(out,['status','revision'])||!['committed','unchanged'].includes(out.status)||!positive(out.revision)||out.revision!==intent.expectedRevision+(out.status==='committed'?1:0))fail('outcome-invalid');
  // Historical server outcome is NOT permission to clear or to issue a replacement.
  return {status:out.status,revision:out.revision};
 }
 return Object.freeze({provision,reserve,inspect});
}
