// FAMILY AUTH lab only: synthetic identities, local emulators, no HTTP endpoint.
// Never import this module into production or use live credentials.
import {randomBytes,randomUUID,createHash,timingSafeEqual,scrypt,generateKeyPairSync} from 'node:crypto';
import {promisify} from 'node:util';
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {requireOperation,validateConfirmation} from './permissions.mjs';
import {BUDGETS,BUDGET_WINDOW} from './api-shield.mjs';
import {validateUpload,uploadView,requireUpload,CHUNK_BYTES,UPLOAD_TTL,UPLOAD_BUDGET} from './upload-shield.mjs';
import {projectCollectionCore,rosterLinks,checkProjectionSize} from './collection-projection.mjs';
import {projectExchangeCore} from './exchange-projection.mjs';
import {projectBattleCore} from './battle-projection.mjs';
import {projectGangCore,seasonId} from './gang-projection.mjs';
import {projectUtilityCore} from './utility-projection.mjs';
import {projectDiagnosticCore,accountStatus} from './diagnostic-projection.mjs';
import {projectNotificationCore} from './notification-projection.mjs';
import {projectBackupCore,inspectFullBackup,inspectGangBackup} from './backup-projection.mjs';
import {prepareCore,stageCore,readCoreViews,DEFAULT_CORE_VIEWS} from './secure-core.mjs';
import {validateCoreCommand,executeCoreCommand,readCoreCommandOutcome,assertNoCoreAdmission,reserveCoreAdmission,inspectCoreAdmission,executeAdmittedCoreCommand,acknowledgeCoreAdmission,cancelCoreAdmission,recoverCoreAdmission,inspectCoreCommandOutcome,inspectCoreFence,provisionCoreFence,validateCoreProofRequest,readCoreServerProof} from './secure-commands.mjs';
const derive=promisify(scrypt);
export const PROJECT='demo-family-auth';
export const ATTEMPTS=5,WINDOW=15*60*1000,INVITE_TTL=24*60*60*1000;
const digest=x=>createHash('sha256').update(x).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const reject=code=>{throw new Error(code);};
export function normalizeNick(n){
 if(typeof n!=='string')reject('invalid-nick');
 const x=n.normalize('NFKC').trim().toLowerCase();
 if(!/^[\p{L}\p{N}_. -]{2,40}$/u.test(x))reject('invalid-nick');
 return x;
}
export function checkPassword(p){
 if(typeof p!=='string'||[...p].length<15||Buffer.byteLength(p)>128)reject('invalid-password');
}
export async function makeHash(p){
 checkPassword(p);
 const salt=randomBytes(16).toString('hex');
 const hash=(await derive(p,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('hex');
 return {scheme:'scrypt-v1',salt,hash};
}
export async function matches(p,stored){
 if(typeof p!=='string'||Buffer.byteLength(p)>128||stored?.scheme!=='scrypt-v1'||!(/^[a-f0-9]{32}$/).test(stored.salt)||!(/^[a-f0-9]{128}$/).test(stored.hash))return false;
 const hash=(await derive(p,stored.salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('hex');
 return eq(hash,stored.hash);
}
// Classify known emulator failure text without retaining or emitting any raw text.
export function classifyApiTransactionError(error){
 const grpcCode=Number.isInteger(error?.code)&&error.code>=1&&error.code<=16?error.code:null;
 const matches=pattern=>[error?.details,error?.message].some(value=>typeof value==='string'&&pattern.test(value));
 let reason='unclassified';
 if(grpcCode===3&&matches(/^(?:3 INVALID_ARGUMENT: )?Transaction is invalid or closed\.?$/i))reason='transaction-closed';
 else if(grpcCode===3&&matches(/^(?:3 INVALID_ARGUMENT: )?(?:The )?transaction has expired\.?$/i))reason='transaction-expired';
 else if(grpcCode===10&&matches(/^(?:10 ABORTED: )?Transaction lock timeout\.?$/i))reason='lock-timeout';
 else if(grpcCode===4)reason='deadline';
 else if(grpcCode===14)reason='unavailable';
 return {grpcCode,reason};
}
export function createAuthLab({now=Date.now,onApiTransactionError=()=>{}}={}){
 if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')reject('emulator-only');
 if(process.env.GCLOUD_PROJECT&&process.env.GCLOUD_PROJECT!==PROJECT)reject('emulator-only');
 if(process.env.FIREBASE_CONFIG){let cfg;try{cfg=JSON.parse(process.env.FIREBASE_CONFIG);}catch{reject('emulator-only');}if(cfg.projectId!==PROJECT)reject('emulator-only');}
 // Generated in memory solely to exercise the Admin custom-token path in the Auth emulator.
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const app=initializeApp({projectId:PROJECT,credential:cert({projectId:PROJECT,clientEmail:'lab-signer@demo-family-auth.iam.gserviceaccount.com',privateKey})},'auth-lab-'+randomUUID());
 const auth=getAuth(app),db=getFirestore(app);
 const member=uid=>db.collection('labMembers').doc(uid);
 const account=uid=>db.collection('labAccounts').doc(uid);
 const nickRef=n=>db.collection('labNicks').doc(digest(normalizeNick(n)));
 async function identity(idToken){
  if(typeof idToken!=='string'||!idToken||idToken.length>10000)reject('unauthenticated');
  let decoded;try{decoded=await auth.verifyIdToken(idToken);}catch{reject('unauthenticated');}
  if(!decoded.uid||!Number.isSafeInteger(decoded.familyVersion))reject('unauthenticated');
  return decoded;
 }
 // Existing synthetic fixtures omit revoked; real AUTH records explicitly set false.
 function activeMembership(m){
  return !!m&&m.active===true&&['admin','deputy','member'].includes(m.role)
   &&(!Object.hasOwn(m,'revoked')||m.revoked===false)
   &&Number.isSafeInteger(m.version)&&m.version>0;
 }
 function validateActorMembership(m,actor,role){
  if(!activeMembership(m)||m.version!==actor.familyVersion||(role&&m.role!==role))reject('forbidden');
  return m;
 }
 async function requireActor(tx,actor,role){
  return validateActorMembership((await tx.get(member(actor.uid))).data(),actor,role);
 }
 async function invite(idToken,nick,role='member'){
  if(!['member','deputy'].includes(role))reject('invalid-role');
  const actor=await identity(idToken),norm=normalizeNick(nick),uid=randomUUID(),code=randomBytes(32).toString('base64url'),expires=now()+INVITE_TTL;
  await db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   if((await tx.get(nickRef(norm))).exists)reject('nick-unavailable');
   tx.create(nickRef(norm),{uid});
   tx.create(member(uid),{active:false,role,version:1,nick:norm,revoked:false});
   tx.create(account(uid),{inviteDigest:digest(code),expires,credential:null,attempts:0,windowStart:0});
  });
  return {uid,code,expires};
 }
 async function activate(nick,code,password){
  checkPassword(password);
  if(typeof code!=='string'||!(/^[A-Za-z0-9_-]{43}$/).test(code))reject('activation-denied');
  const nr=nickRef(nick),lookup=(await nr.get()).data();
  if(!lookup)reject('activation-denied');
  const uid=lookup.uid,initial=(await account(uid).get()).data(),proof=digest(code);
  if(!initial||initial.expires<=now()||!eq(initial.inviteDigest,proof)||initial.credential)reject('activation-denied');
  const credential=await makeHash(password);
  await db.runTransaction(async tx=>{
   const n=(await tx.get(nr)).data(),m=(await tx.get(member(uid))).data(),a=(await tx.get(account(uid))).data();
   if(n?.uid!==uid||!m||m.active||!['admin','deputy','member'].includes(m.role)||m.revoked===true||!a||a.expires<=now()||!eq(a.inviteDigest,proof)||a.credential)reject('activation-denied');
   tx.update(account(uid),{credential,inviteDigest:null,expires:0,attempts:0,windowStart:0});
   tx.update(member(uid),{active:true});
  });
  return {uid,activated:true};
 }
 async function login(nick,password){
  if(typeof password!=='string'||Buffer.byteLength(password)>128)reject('login-denied');
  let nr;try{nr=nickRef(nick);}catch{reject('login-denied');}
  const reservation=await db.runTransaction(async tx=>{
   const n=(await tx.get(nr)).data();if(!n)return null;
   const uid=n.uid,m=(await tx.get(member(uid))).data(),a=(await tx.get(account(uid))).data();
   if(!activeMembership(m)||!a?.credential)return null;
   const t=now(),sameWindow=t-a.windowStart<WINDOW&&t>=a.windowStart;
   const count=sameWindow?a.attempts:0;
   if(count>=ATTEMPTS)return null;
   tx.update(account(uid),{attempts:count+1,windowStart:sameWindow?a.windowStart:t});
   return {uid,version:m.version,credential:a.credential};
  });
  if(!reservation||!await matches(password,reservation.credential))reject('login-denied');
  const m=(await member(reservation.uid).get()).data();
  if(!activeMembership(m)||m.version!==reservation.version)reject('login-denied');
  return auth.createCustomToken(reservation.uid,{familyVersion:reservation.version});
 }
 async function revoke(idToken,uid){
  const actor=await identity(idToken);
  if(typeof uid!=='string'||!(/^[a-f0-9-]{36}$/).test(uid))reject('invalid-uid');
  return db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   const m=(await tx.get(member(uid))).data();
   if(!m||!['member','deputy'].includes(m.role))reject('forbidden');
   if(m.revoked===true)return;
   const a=(await tx.get(account(uid))).data();
   if(!a)reject('forbidden');
   tx.update(member(uid),{active:false,revoked:true,version:m.version+1});
   tx.update(account(uid),{inviteDigest:null,expires:0,credential:null});
  });
 }

 // Lab setup is an offline trusted operation, not a callable production endpoint.
 async function bootstrapOwner(nick){
  const norm=normalizeNick(nick),uid=randomUUID(),code=randomBytes(32).toString('base64url'),recoveryCode=randomBytes(32).toString('base64url'),expires=now()+INVITE_TTL;
  const marker=db.collection('labControl').doc('owner');
  await db.runTransaction(async tx=>{
   if((await tx.get(marker)).exists||(await tx.get(nickRef(norm))).exists)reject('bootstrap-denied');
   tx.create(marker,{uid});
   tx.create(nickRef(norm),{uid});
   tx.create(member(uid),{active:false,role:'admin',version:1,nick:norm,revoked:false});
   tx.create(account(uid),{inviteDigest:digest(code),expires,credential:null,attempts:0,windowStart:0,recoveryDigest:digest(recoveryCode)});
  });
  return {uid,code,recoveryCode,expires};
 }
 // Invalidate all old sessions before issuing a replacement invitation.
 // Only the owner may reset deputy/member accounts; revoked accounts stay revoked.
 async function reissue(idToken,uid){
  const actor=await identity(idToken);
  if(typeof uid!=='string'||!(/^[a-f0-9-]{36}$/).test(uid))reject('invalid-uid');
  const code=randomBytes(32).toString('base64url'),expires=now()+INVITE_TTL;
  await db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   const m=(await tx.get(member(uid))).data(),a=(await tx.get(account(uid))).data();
   if(!m||!a||!['member','deputy'].includes(m.role)||m.revoked===true)reject('forbidden');
   tx.update(member(uid),{active:false,version:m.version+1});
   tx.update(account(uid),{credential:null,inviteDigest:digest(code),expires,attempts:0,windowStart:0});
  });
  return {uid,code,expires};
 }
 // Offline owner recovery proof, single use; returns a fresh recovery code.
 // Never route this prototype through a public HTTP handler.
 async function recoverOwner(code,password){
  checkPassword(password);
  if(typeof code!=='string'||!(/^[A-Za-z0-9_-]{43}$/).test(code))reject('recovery-denied');
  const marker=db.collection('labControl').doc('owner'),proof=digest(code),owner=(await marker.get()).data();
  if(!owner)reject('recovery-denied');
  const initial=(await account(owner.uid).get()).data();
  if(!initial||!eq(initial.recoveryDigest,proof))reject('recovery-denied');
  const credential=await makeHash(password),newCode=randomBytes(32).toString('base64url');
  await db.runTransaction(async tx=>{
   const control=(await tx.get(marker)).data(),m=(await tx.get(member(owner.uid))).data(),a=(await tx.get(account(owner.uid))).data();
   if(control?.uid!==owner.uid||m?.role!=='admin'||m.revoked===true||!a||!eq(a.recoveryDigest,proof))reject('recovery-denied');
   tx.update(member(owner.uid),{active:true,version:m.version+1});
   tx.update(account(owner.uid),{credential,recoveryDigest:digest(newCode),inviteDigest:null,expires:0,attempts:0,windowStart:0});
  });
  return {uid:owner.uid,recoveryCode:newCode};
 }
 async function invalidateSessions(idToken){
  const actor=await identity(idToken);
  await db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   tx.update(member(actor.uid),{version:m.version+1});
  });
 }

 // Policy checks are informational unless used in the SAME transaction as a write.
 async function checkOperation(idToken,op,targetUid){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   requireOperation({uid:actor.uid,role:m.role},op,targetUid);
   return true;
  });
 }
 // Synthetic round and cards only. Server derives every consequence from stored plan.
 // Backup intent is NOT a backup or trusted recorder receipt.
 async function confirmExchange(idToken,input){
  validateConfirmation(input);
  const {roundId,senderUid,value,version}=input;
  const actor=await identity(idToken),eventId=randomUUID();
  const round=db.collection('labRounds').doc('active'),cards=db.collection('labCards').doc('current');
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   requireOperation({uid:actor.uid,role:m.role},actor.uid===senderUid?'exchange.confirm.self':'exchange.confirm.other',senderUid);
   const r=(await tx.get(round)).data(),c=(await tx.get(cards)).data();
   if(!r||!c||r.id!==roundId||r.version!==version)reject('stale-round');
   if(!Array.isArray(r.plan)||r.plan.length>200||!r.confirmed||!c.owned)reject('invalid-fixture');
   const positions=r.plan.filter(x=>x.senderUid===senderUid);
   if(!positions.length)reject('sender-not-in-round');
   if(positions.some(x=>typeof x.cardKey!=='string'||!(/^[a-zA-Z0-9_-]{1,100}$/).test(x.cardKey)||['__proto__','constructor','prototype'].includes(x.cardKey)))reject('invalid-fixture');
   if((r.confirmed[senderUid]===true)===value)return 'unchanged';
   tx.update(round,{confirmed:{...r.confirmed,[senderUid]:value}});
   if(value){
    const owned={...c.owned};
    for(const x of positions)owned[x.cardKey]=true;
    tx.update(cards,{owned});
    tx.create(db.collection('labBackupIntents').doc(eventId),{roundId,senderUid,createdAt:FieldValue.serverTimestamp()});
   }
   tx.create(db.collection('labExchangeAudit').doc(eventId),{actorUid:actor.uid,senderUid,roundId,value,createdAt:FieldValue.serverTimestamp()});
   return 'committed';
  });
 }


 // One metadata-only session per actor. No real content or provider URI is persisted.
 const uploadRef=uid=>db.collection('labUploads').doc(digest(uid));
 // Test-only transaction diagnostics. Does not retry or change an outcome.
 async function runApiTransaction(operation,work){
  let stage='begin',attempts=0;
  try{
   return await db.runTransaction(async tx=>{
    attempts++;stage='begin';
    const result=await work(tx,value=>{stage=value;});
    stage='commit-or-release';
    return result;
   });
  }catch(error){
   const info=classifyApiTransactionError(error);
   if(info.grpcCode!==null){
    try{onApiTransactionError({operation,stage,attempts,...info});}catch{/* preserve original rejection */}
   }
   throw error;
  }
 }
 async function uploadCommand(idToken,body){
  const b=validateUpload(body),actor=await identity(idToken),ref=uploadRef(actor.uid),handle=randomUUID();
  const global=db.collection('labApiBudget').doc('global-upload');
  const individual=db.collection('labApiBudget').doc('actor-upload-'+digest(actor.uid));
  return runApiTransaction('upload-'+b.action,async(tx,mark)=>{
   // One transactional read RPC, including current membership. No result or write
   // before authorization. Only init needs budget snapshots.
   mark('batch-read');
   const [membership,upload,gSnap,aSnap]=await tx.getAll(member(actor.uid),ref,...(b.action==='init'?[global,individual]:[]));
   mark('validate-and-plan');
   const m=validateActorMembership(membership.data(),actor);
   if(!['admin','deputy'].includes(m.role))reject('forbidden');
   const old=upload.data(),time=now();
   if(b.action==='init'){
    if(old&&old.version===actor.familyVersion&&old.expires>time&&old.state!=='cancelled'){
     if(old.requestId===b.requestId&&old.fileSize===b.fileSize&&old.mimeType===b.mimeType&&old.displayName===b.displayName)return uploadView(old);
     reject('upload-conflict');
    }
    const g=gSnap.data(),a=aSnap.data(),slot=Math.floor(time/BUDGET_WINDOW);
    const count=(d,max)=>{
     if(!d)return 0;
     if(!Number.isSafeInteger(d.slot)||!Number.isSafeInteger(d.count)||d.count<0||d.count>max||d.slot>slot)reject('internal-error');
     return d.slot===slot?d.count:0;
    };
    const gc=count(g,UPLOAD_BUDGET.global),ac=count(a,UPLOAD_BUDGET.actor);
    if(gc>=UPLOAD_BUDGET.global||ac>=UPLOAD_BUDGET.actor)reject('rate-limit');
    const next={uid:actor.uid,version:actor.familyVersion,handle,requestId:b.requestId,fileSize:b.fileSize,mimeType:b.mimeType,displayName:b.displayName,expires:time+UPLOAD_TTL,state:'uploading',offset:0,hashes:[]};
    mark('write-plan');
    tx.set(global,{slot,count:gc+1});tx.set(individual,{slot,count:ac+1});tx.set(ref,next);
    return uploadView(next);
   }
   mark('validate-and-plan');
   const s=requireUpload(old,actor,b.handle,time);
   if(b.action==='status')return uploadView(s);
   if(b.action==='cancel'){
    const next={...s,state:'cancelled',hashes:[]};tx.set(ref,next);return uploadView(next);
   }
   const expectedSize=Math.min(CHUNK_BYTES,s.fileSize-b.chunkOffset),index=b.chunkOffset/CHUNK_BYTES;
   if(expectedSize<=0||b.chunkSize!==expectedSize||b.isLast!==(b.chunkOffset+b.chunkSize===s.fileSize))reject('invalid-command');
   if(b.chunkOffset<s.offset){
    if(s.hashes[index]!==b.hash)reject('upload-conflict');
    return uploadView(s);
   }
   if(s.state!=='uploading'||b.chunkOffset!==s.offset||index!==s.hashes.length)reject('upload-conflict');
   const offset=s.offset+b.chunkSize,next={...s,offset,state:offset===s.fileSize?'ready':'uploading',hashes:[...s.hashes,b.hash]};
   tx.set(ref,next);return uploadView(next);
  });
 }

 // Only called by the isolated API boundary. Atomic per-actor and group budget.
 async function reserveProvider(idToken,kind,uploadHandle){
  if(!Object.hasOwn(BUDGETS,kind))reject('invalid-command');
  const actor=await identity(idToken),limits=BUDGETS[kind];
  const global=db.collection('labApiBudget').doc('global-'+kind);
  const individual=db.collection('labApiBudget').doc('actor-'+kind+'-'+digest(actor.uid));
  return runApiTransaction('provider-'+kind,async(tx,mark)=>{
   mark('batch-read');
   const [membership,gSnap,aSnap,upload]=await tx.getAll(member(actor.uid),global,individual,...(uploadHandle!==undefined&&kind==='gemini'?[uploadRef(actor.uid)]:[]));
   mark('validate-and-plan');
   const m=validateActorMembership(membership.data(),actor);
   if(!['admin','deputy'].includes(m.role))reject('forbidden');
   const g=gSnap.data(),a=aSnap.data(),time=now(),slot=Math.floor(time/BUDGET_WINDOW);
   if(uploadHandle!==undefined){
    if(kind!=='gemini')reject('invalid-command');
    const s=requireUpload(upload.data(),actor,uploadHandle,time);
    if(s.state!=='ready'||s.offset!==s.fileSize)reject('upload-conflict');
   }
   mark('validate-and-plan');
   function count(old,max){
    if(!old)return 0;
    if(!Number.isSafeInteger(old.slot)||!Number.isSafeInteger(old.count)||old.count<0||old.count>max||old.slot>slot)reject('internal-error');
    return old.slot===slot?old.count:0;
   }
   const gc=count(g,limits.global),ac=count(a,limits.actor);
   if(gc>=limits.global||ac>=limits.actor)reject('rate-limit');
   mark('write-plan');
   tx.set(global,{slot,count:gc+1});
   tx.set(individual,{slot,count:ac+1});
   return {uid:actor.uid,role:m.role};
  });
 }
 // Offline emulator fixture only: stage validated synthetic source and partial projections atomically.
 const sourceRef=db.collection('labCollectionSource').doc('current');
 const coreRef=db.collection('familyShared').doc('collectionCore');
 const eventCoreRef=db.collection('familyShared').doc('eventCore');
 const linkRef=db.collection('labCollectionSource').doc('links');
 async function stageCollectionCore({main,event,bindings,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)reject('invalid-revision');
  const {core,eventCore}=projectCollectionCore(main,event),links=rosterLinks(core.czlonkowie,bindings);
  const revision=expectedRevision+1;
  const coreDoc={revision,...core},eventDoc={revision,present:eventCore!==null,...(eventCore||{})};
  for(const d of [coreDoc,eventDoc,{revision,links},{revision,main,event}])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(sourceRef)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   for(const link of links){
    const m=(await tx.get(member(link.uid))).data();
    const b=bindings.find(x=>x.uid===link.uid);
    if(!m||m.revoked===true||m.nick!==b.accountNick)reject('invalid-roster-link');
   }
   tx.set(sourceRef,{revision,main,event});
   tx.set(coreRef,coreDoc);tx.set(eventCoreRef,eventDoc);tx.set(linkRef,{revision,links});
   return revision;
  });
 }
 // One authenticated consistent snapshot; no default initialization or legacy fallback.
 async function readCollectionCore(idToken){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   await requireActor(tx,actor);
   const main=(await tx.get(coreRef)).data(),event=(await tx.get(eventCoreRef)).data();
   if(!main||!event||!Number.isSafeInteger(main.revision)||main.revision<1||main.revision!==event.revision)reject('projection-unavailable');
   return {main,event};
  });
 }
 // Independent exchange projection fixture. Never join with collectionCore as a full snapshot yet.
 const exchangeSource=db.doc('labExchangeSource/current');
 const exchangeRefs=[db.doc('familyShared/exchangeCore'),db.doc('familyShared/exchangeHistoryCore'),db.doc('familyOwner/exchangeAuditCore'),db.doc('familyOwner/historyAuditCore')];
 async function stageExchangeCore({active,historyDoc,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectExchangeCore(active,historyDoc),revision=expectedRevision+1;
  const source={revision,active,historyDoc};
  const views=[{revision,active:p.active},{revision,history:p.history},{revision,audit:p.activeAudit},{revision,audit:p.historyAudit}];
  for(const d of [source,...views])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(exchangeSource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(exchangeSource,source);
   for(let i=0;i<views.length;i++)tx.set(exchangeRefs[i],views[i]);
   return revision;
  });
 }
 async function readExchangeCore(idToken,{audit=false}={}){
  if(typeof audit!=='boolean')reject('invalid-command');
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(audit&&m.role!=='admin')reject('forbidden');
   const views=[];
   for(const ref of exchangeRefs.slice(0,audit?4:2))views.push((await tx.get(ref)).data());
   if(views.some(v=>!v)||!Number.isSafeInteger(views[0].revision)||views[0].revision<1||views.some(v=>v.revision!==views[0].revision))reject('projection-unavailable');
   return {active:views[0],history:views[1],...(audit?{activeAudit:views[2],historyAudit:views[3]}:{})};
  });
 }
 // Independent battle projection fixture. No unified cross-module snapshot or real writes.
 const battleSource=db.doc('labBattleSource/current');
 const battleRefs=[db.doc('familyShared/battleCore'),db.doc('familyShared/battleArchiveCore'),db.doc('familyStaff/battleAliasesCore')];
 async function stageBattleCore({battles,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectBattleCore(battles),revision=expectedRevision+1;
  const source={revision,battles};
  const views=[{revision,...p.current},{revision,...p.archive},{revision,...p.aliases}];
  for(const d of [source,...views])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(battleSource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(battleSource,source);
   for(let i=0;i<views.length;i++)tx.set(battleRefs[i],views[i]);
   return revision;
  });
 }
 async function readBattleCore(idToken,{aliases=false}={}){
  if(typeof aliases!=='boolean')reject('invalid-command');
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(aliases&&!['admin','deputy'].includes(m.role))reject('forbidden');
   const views=[];
   for(const ref of battleRefs.slice(0,aliases?3:2))views.push((await tx.get(ref)).data());
   if(views.some(v=>!v)||!Number.isSafeInteger(views[0].revision)||views[0].revision<1||views.some(v=>v.revision!==views[0].revision))reject('projection-unavailable');
   return {current:views[0],archive:views[1],...(aliases?{aliases:views[2]}:{})};
  });
 }
 // Independent GANGI projection, one projected document per indexed season.
 const gangSource=db.doc('labGangSource/current'),gangIndex=db.doc('familyStaff/gangCoreIndex');
 const gangSeason=id=>db.doc('familyGangCoreSeasons/'+id);
 async function stageGangCore({data,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectGangCore(data),revision=expectedRevision+1;
  const source={revision,data},index={revision,index:p.index,activeId:p.activeId,seasonIds:p.seasonIds};
  // Conservative lab bound; production needs per-season private sources and sizing.
  if(p.seasonIds.length>101)reject('projection-size-review');
  const views=p.seasonIds.map(id=>({revision,id,season:p.seasons[id]}));
  for(const d of [source,index,...views])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(gangSource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(gangSource,source);tx.set(gangIndex,index);
   for(const v of views)tx.set(gangSeason(v.id),v);
   return revision;
  });
 }
 async function readGangCore(idToken,{id}={}){
  if(id!==undefined&&!seasonId(id))reject('invalid-command');
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(!['admin','deputy'].includes(m.role))reject('forbidden');
   const index=(await tx.get(gangIndex)).data();
   if(!index||!Number.isSafeInteger(index.revision)||index.revision<1||!Array.isArray(index.seasonIds))reject('projection-unavailable');
   const selected=id??index.activeId;
   if(!seasonId(selected)||!index.seasonIds.includes(selected))reject('projection-unavailable');
   const season=(await tx.get(gangSeason(selected))).data();
   if(!season||season.revision!==index.revision||season.id!==selected)reject('projection-unavailable');
   return {index,season};
  });
 }
 // Independent utility read projections; retired chat never exposed to clients.
 const utilitySource=db.doc('labUtilitySource/current');
 const utilityRefs=[db.doc('familyShared/presenceCore'),db.doc('familyStaff/calendarCore'),db.doc('labUtilityArchive/retiredChat')];
 async function stageUtilityCore({data,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectUtilityCore(data),revision=expectedRevision+1;
  const source={revision,data};
  const views=[{revision,online:p.presence},{revision,eventy:p.calendar},{revision,chat:p.retiredChat}];
  for(const d of [source,...views])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(utilitySource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(utilitySource,source);
   for(let i=0;i<views.length;i++)tx.set(utilityRefs[i],views[i]);
   return revision;
  });
 }
 async function readUtilityCore(idToken,{calendar=false}={}){
  if(typeof calendar!=='boolean')reject('invalid-command');
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(!['admin','deputy','member'].includes(m.role)||calendar&&!['admin','deputy'].includes(m.role))reject('forbidden');
   const views=[];
   for(const ref of utilityRefs.slice(0,calendar?2:1))views.push((await tx.get(ref)).data());
   if(views.some(v=>!v)||!Number.isSafeInteger(views[0].revision)||views[0].revision<1||views.some(v=>v.revision!==views[0].revision))reject('projection-unavailable');
   return {presence:views[0],...(calendar?{calendar:views[1]}:{})};
  });
 }
 // Historical diagnostic read model; no device blocking or authentication by fingerprint.
 const diagnosticSource=db.doc('labDiagnosticSource/current'),diagnosticView=db.doc('familyStaff/deviceLogsCore'),diagnosticPrivate=db.doc('labDiagnosticPrivate/current');
 async function stageDiagnosticCore({data,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectDiagnosticCore(data),revision=expectedRevision+1;
  const source={revision,data},view={revision,diagnostics:p.staff},privateView={revision,diagnostics:p.private};
  for(const d of [source,view,privateView])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(diagnosticSource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(diagnosticSource,source);tx.set(diagnosticView,view);tx.set(diagnosticPrivate,privateView);
   return revision;
  });
 }
 async function readDiagnosticCore(idToken){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(!['admin','deputy'].includes(m.role))reject('forbidden');
   const view=(await tx.get(diagnosticView)).data();
   if(!view||!Number.isSafeInteger(view.revision)||view.revision<1||!Object.hasOwn(view,'diagnostics'))reject('projection-unavailable');
   return view;
  });
 }
 // Current status, not a stored projection which could lag activation/revocation.
 async function readAccountStatus(idToken,uid){
  const actor=await identity(idToken);
  if(typeof uid!=='string'||!(/^[a-f0-9-]{36}$/).test(uid))reject('invalid-uid');
  return db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   const m=(await tx.get(member(uid))).data(),a=(await tx.get(account(uid))).data();
   return accountStatus(uid,m,a,now());
  });
 }
 // Bounded live directory of credential-backed accounts; no legacy PINs or secrets in DTO.
 async function readAccountDirectory(idToken){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   const records=await tx.get(db.collection('labAccounts').limit(101));
   if(records.size>100)reject('account-directory-size-review');
   const rows=[],time=now();
   for(const record of records.docs){
    if(!/^[a-f0-9-]{36}$/.test(record.id))reject('account-status-unavailable');
    const m=(await tx.get(member(record.id))).data();
    const row=accountStatus(record.id,m,record.data(),time);
    const lookup=(await tx.get(nickRef(row.nick))).data();
    if(lookup?.uid!==record.id||normalizeNick(row.nick)!==row.nick)reject('account-status-unavailable');
    rows.push(row);
   }
   return {rows:rows.sort((a,b)=>a.nick.localeCompare(b.nick)||a.uid.localeCompare(b.uid))};
  });
 }
 // Existing audit records are historical app evidence, not proof of receipt or trusted actor attribution.
 async function readSecureAudit(idToken){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor,'admin');
   return readCoreViews(tx,db,m.role,['roundAudit','historyAudit']);
  });
 }
 // Historical notifications, no registration, provider delivery or token cleanup.
 const notificationSource=db.doc('labNotificationSource/current');
 const notificationRefs=[db.doc('familyStaff/notificationDiagnosticsCore'),db.doc('familyStaff/notificationHistoryCore'),db.doc('labNotificationPrivate/current')];
 async function stageNotificationCore({data,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectNotificationCore(data),revision=expectedRevision+1;
  const source={revision,data},views=[{revision,...p.diagnostics},{revision,...p.history},{revision,data:p.private}];
  for(const d of [source,...views])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(notificationSource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(notificationSource,source);
   for(let i=0;i<views.length;i++)tx.set(notificationRefs[i],views[i]);
   return revision;
  });
 }
 async function readNotificationCore(idToken){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(!['admin','deputy'].includes(m.role))reject('forbidden');
   const views=[];
   for(const ref of notificationRefs.slice(0,2))views.push((await tx.get(ref)).data());
   if(views.some(v=>!v)||!Number.isSafeInteger(views[0].revision)||views[0].revision<1||views.some(v=>v.revision!==views[0].revision||!Array.isArray(v.rows)))reject('projection-unavailable');
   return {diagnostics:views[0],history:views[1]};
  });
 }
 // Historical backup inventory and server-only read. Never restore or delete here.
 const backupSource=db.doc('labBackupSource/current'),backupIndex=db.doc('familyOwner/backupIndexCore');
 const backupContent=id=>db.doc('labBackupContent/'+id);
 async function stageBackupCore({rows,expectedRevision}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER)reject('invalid-revision');
  const p=projectBackupCore(rows),revision=expectedRevision+1;
  if(p.contents.length>100)reject('projection-size-review');
  const source={revision,rows:p.raw},index={revision,entries:p.index,cleanupCandidates:p.cleanupCandidates};
  const contents=p.contents.map(c=>({revision,...c}));
  for(const d of [source,index,...contents])checkProjectionSize(d);
  return db.runTransaction(async tx=>{
   const old=(await tx.get(backupSource)).data();
   if((old?.revision??0)!==expectedRevision)reject('stale-projection');
   tx.set(backupSource,source);tx.set(backupIndex,index);
   for(const c of contents)tx.set(backupContent(c.id),c);
   return revision;
  });
 }
 async function readBackupCore(idToken,{id}={}){
  const actor=await identity(idToken);
  if(id!==undefined&&(typeof id!=='string'||!(/^[A-Za-z0-9]{20}$/).test(id)))reject('invalid-command');
  return db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   const index=(await tx.get(backupIndex)).data();
   if(!index||!Number.isSafeInteger(index.revision)||index.revision<1||!Array.isArray(index.entries))reject('projection-unavailable');
   if(id===undefined)return {index};
   if(!index.entries.some(e=>e.id===id))reject('projection-unavailable');
   const c=(await tx.get(backupContent(id))).data();
   if(!c||c.id!==id||c.revision!==index.revision)reject('projection-unavailable');
   // Synthetic private inspection only; no route or live export.
   return {index,backup:c};
  });
 }
 async function inspectBackupFile(idToken,{kind,data}){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   await requireActor(tx,actor,'admin');
   if(!['full','gangi'].includes(kind))reject('invalid-command');
   checkProjectionSize(data);
   return kind==='full'?inspectFullBackup(data):inspectGangBackup(data);
  });
 }
 // Unified canonical core prototype. Only test setup can stage snapshots.
 async function stageSecureCore({data,expectedRevision,abort=false}){
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision===Number.MAX_SAFE_INTEGER||typeof abort!=='boolean')reject('invalid-revision');
  const prepared=prepareCore(data);
  return db.runTransaction(async tx=>{
   const result=await stageCore(tx,db,prepared,expectedRevision,async(tx,bindings)=>{
    for(const binding of bindings){
     const m=(await tx.get(member(binding.uid))).data();
     if(!m||m.nick!==binding.accountNick||!['admin','deputy','member'].includes(m.role)
       ||typeof m.active!=='boolean'||(Object.hasOwn(m,'revoked')&&m.revoked!==false)||!Number.isSafeInteger(m.version)||m.version<1)reject('invalid-roster-link');
    }
   });
   if(abort)reject('fixture-abort');
   return result;
  });
 }
 async function readSecureCore(idToken,{views=DEFAULT_CORE_VIEWS}={}){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   return readCoreViews(tx,db,m.role,views);
  });
 }
 // Narrow authenticated startup DTO; explicit own roster binding, never infer from nick.
 // Laboratory callable only. No HTTP or client route wired in this phase.
 async function commandSecureCore(idToken,body){
  const input=validateCoreCommand(body),actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(typeof m.nick!=='string'||!m.nick.trim())reject('forbidden');
   const verified={uid:actor.uid,role:m.role,version:m.version,nick:m.nick};
   await assertNoCoreAdmission(tx,db,verified,input);
   return executeCoreCommand(tx,db,verified,input,now);
  });
 }
 // Local emulator service only: no HTTP route, cancellation, or mutation.
 async function inspectSecureCommand(idToken,body){
  const input=validateCoreCommand(body),actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(typeof m.nick!=='string'||!m.nick.trim())reject('forbidden');
   return inspectCoreCommandOutcome(tx,db,{uid:actor.uid,role:m.role,version:m.version,nick:m.nick},input);
  });
 }
 // All four admission operations use current membership in the same transaction.
 async function withCoreActor(idToken,work){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(typeof m.nick!=='string'||!m.nick.trim())reject('forbidden');
   return work(tx,{uid:actor.uid,role:m.role,version:m.version,nick:m.nick});
  });
 }
 const readSecureFence=token=>withCoreActor(token,(tx,actor)=>inspectCoreFence(tx,db,actor));
 // Read-only laboratory proof; never register a transport or browser route here.
 const readSecureServerProof=(token,body)=>{
  const request=validateCoreProofRequest(body);
  return withCoreActor(token,(tx,actor)=>readCoreServerProof(tx,db,actor,request));
 };
 const provisionSecureFence=token=>withCoreActor(token,(tx,actor)=>provisionCoreFence(tx,db,actor));
 const reserveSecureAdmission=(token,body)=>{
  const input=validateCoreCommand(body);
  return withCoreActor(token,(tx,actor)=>reserveCoreAdmission(tx,db,actor,input,now));
 };
 const readSecureAdmission=token=>withCoreActor(token,(tx,actor)=>inspectCoreAdmission(tx,db,actor));
 const commandAdmittedSecureCore=(token,body)=>{
  const input=validateCoreCommand(body);
  return withCoreActor(token,(tx,actor)=>executeAdmittedCoreCommand(tx,db,actor,input,now));
 };
 const acknowledgeSecureAdmission=(token,body)=>{
  const input=validateCoreCommand(body);
  return withCoreActor(token,(tx,actor)=>acknowledgeCoreAdmission(tx,db,actor,input));
 };
 const cancelSecureAdmission=(token,body)=>{
  const input=validateCoreCommand(body);
  return withCoreActor(token,(tx,actor)=>cancelCoreAdmission(tx,db,actor,input));
 };
 const recoverSecureAdmission=(token,body)=>{
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'action')||!Object.hasOwn(body,'requestId'))reject('invalid-command');
  return withCoreActor(token,(tx,actor)=>recoverCoreAdmission(tx,db,actor,body));
 };
 async function readSecureApp(idToken,{section='collections'}={}){
  const sections={collections:['collections','event'],round:['collections','event','round','history'],battles:['collections','event','battles','archive'],report:['collections','event','battles']};
  if(typeof section!=='string'||!Object.hasOwn(sections,section))reject('invalid-command');
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(typeof m.nick!=='string'||!m.nick.trim())reject('forbidden');
   if(section==='report')requireOperation({uid:actor.uid,role:m.role},'report.read');
   const out=await readCoreViews(tx,db,m.role,sections[section]);
   const manifest=(await tx.get(db.doc('labSecureCoreControl/current'))).data();
   const bindingDoc=(await tx.get(db.doc('labSecureCoreSource/bindings'))).data();
   if(!bindingDoc||bindingDoc.revision!==manifest.versions.bindings||!Array.isArray(bindingDoc.value?.bindings)||!Array.isArray(bindingDoc.value?.links))reject('core-unavailable');
   const bindings=bindingDoc.value.bindings.filter(x=>x.uid===actor.uid),links=bindingDoc.value.links.filter(x=>x.uid===actor.uid);
   if(bindings.length!==links.length||links.length>1)reject('core-unavailable');
   const binding=bindings[0],link=links[0];
   if(!link&&m.role==='member')reject('invalid-roster-link');
   if(link&&(!binding||binding.accountNick!==m.nick||binding.legacyId!==link.legacyId||!out.views.collections.czlonkowie.some(p=>p.id===link.legacyId&&p.nazwa===link.displayNick)))reject('invalid-roster-link');
   return {...out,profile:{uid:actor.uid,login:m.nick,role:m.role,membershipVersion:m.version,displayNick:link?.displayNick??m.nick,selfLegacyId:link?.legacyId??null}};
  });
 }
 // Narrow UI-only dispatcher for independent already-tested read projections.
 // No raw backup, credentials, token, or device identity endpoints. Audit is owner-only.
 async function readSecureStaff(idToken,{section,id}={}){
  if(typeof section!=='string'||!['gangi','calendar','diagnostics','backups','accounts','audit','notifications'].includes(section)||id!==undefined&&(section!=='gangi'||!seasonId(id)))reject('invalid-command');
  if(section==='gangi')return readGangCore(idToken,{id});
  if(section==='calendar')return {calendar:(await readUtilityCore(idToken,{calendar:true})).calendar};
  if(section==='diagnostics')return readDiagnosticCore(idToken);
  if(section==='accounts')return readAccountDirectory(idToken);
  if(section==='audit')return readSecureAudit(idToken);
  if(section==='notifications')return readNotificationCore(idToken);
  return readBackupCore(idToken);
 }
 async function sessionProfile(idToken){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor);
   if(!['admin','deputy','member'].includes(m.role)||typeof m.nick!=='string'||!m.nick.trim())reject('forbidden');
   return {uid:actor.uid,login:m.nick,role:m.role,membershipVersion:m.version};
  });
 }
 async function authorize(idToken,role){
  const actor=await identity(idToken);
  return db.runTransaction(async tx=>{
   const m=await requireActor(tx,actor,role);
   return {uid:actor.uid,role:m.role};
  });
 }
 return {invite,activate,login,revoke,authorize,reissue,recoverOwner,invalidateSessions,checkOperation,confirmExchange,reserveProvider,uploadCommand,sessionProfile,readCollectionCore,readExchangeCore,readBattleCore,readGangCore,readUtilityCore,readDiagnosticCore,readAccountStatus,readNotificationCore,readBackupCore,inspectBackupFile,readSecureCore,readSecureApp,readSecureStaff,commandSecureCore,inspectSecureCommand,reserveSecureAdmission,readSecureAdmission,commandAdmittedSecureCore,acknowledgeSecureAdmission,cancelSecureAdmission,recoverSecureAdmission,readSecureFence,readSecureServerProof,
  // Test setup only; no route exposes these handles or the seeded admin.
  fixture:{db,auth,member,account,nickRef,bootstrapOwner,stageCollectionCore,stageExchangeCore,stageBattleCore,stageGangCore,stageUtilityCore,stageDiagnosticCore,stageNotificationCore,stageBackupCore,stageSecureCore,provisionSecureFence},close:()=>deleteApp(app)};
}
