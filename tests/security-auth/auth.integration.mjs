import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAuthLab,normalizeNick,checkPassword,makeHash,matches,WINDOW,INVITE_TTL,ATTEMPTS,PROJECT} from './auth-lab.mjs';
test('nick normalization, password length and salted scrypt',async()=>{
 assert.equal(normalizeNick('  DEMO A  '),'demo a');
 assert.throws(()=>normalizeNick('x/y'));
 assert.throws(()=>checkPassword('1234'));
 assert.throws(()=>checkPassword('a'.repeat(129)));
 const p='synthetic passphrase long';
 const a=await makeHash(p),b=await makeHash(p);
 assert.notEqual(a.salt,b.salt);assert.notEqual(a.hash,b.hash);
 assert.equal(await matches(p,a),true);assert.equal(await matches('wrong',a),false);
});
test('guard refuses missing emulator configuration',()=>{
 const old=process.env.FIREBASE_AUTH_EMULATOR_HOST;
 try{delete process.env.FIREBASE_AUTH_EMULATOR_HOST;assert.throws(()=>createAuthLab(),/emulator-only/);}
 finally{if(old!==undefined)process.env.FIREBASE_AUTH_EMULATOR_HOST=old;}
});
async function exchange(token){
 const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,returnSecureToken:true})});
 assert.equal(response.status,200,'emulator custom token exchange');
 return (await response.json()).idToken;
}
async function request(path,token,method='GET'){
 const headers=token?{authorization:'Bearer '+token}:{};
 const response=await fetch('http://127.0.0.1:8080/v1/projects/'+PROJECT+'/databases/(default)/documents/'+path,{method,headers:method==='PATCH'?{...headers,'content-type':'application/json'}:headers,...(method==='PATCH'?{body:JSON.stringify({fields:{flag:{booleanValue:true}}})}:{})});
 return response.status;
}
test('actual Auth + Firestore emulator: invite, concurrent activation, throttle, permissions, revocation',async t=>{
 let clock=Date.now();const lab=createAuthLab({now:()=>clock});
 const {db,auth,member,account,nickRef}=lab.fixture;
 const password='Demo-only passphrase 2026';
 let adminToken,memberToken,invite;
 try{
  await member('lab-admin').set({active:true,role:'admin',version:1,nick:'admin demo'});
  await db.collection('labShared').doc('fixture').set({demo:true});
  adminToken=await exchange(await auth.createCustomToken('lab-admin',{familyVersion:1}));
  await t.test('anonymous denied; signed admin authorized',async()=>{
   assert.equal(await request('labShared/fixture'),403);
   assert.equal((await lab.authorize(adminToken,'admin')).role,'admin');
   assert.equal(await request('labShared/fixture',adminToken),200);
   await assert.rejects(lab.invite('invalid-token','Demo member'),/unauthenticated/);
  });
  await t.test('unique normalized nick, one-time invitation, private storage',async()=>{
   invite=await lab.invite(adminToken,'Demo Member');
   await assert.rejects(lab.invite(adminToken,' demo MEMBER '),/nick-unavailable/);
   assert.equal((await account(invite.uid).get()).data().credential,null);
   assert.notEqual((await account(invite.uid).get()).data().inviteDigest,invite.code);
   assert.equal(await request('labAccounts/'+invite.uid,adminToken),403);
   await assert.rejects(lab.login('demo member',password),/login-denied/);
   await assert.rejects(lab.activate('demo member','a'.repeat(43),password),/activation-denied/);
   const attempts=await Promise.allSettled([lab.activate('Demo Member',invite.code,password),lab.activate('demo member',invite.code,password)]);
   assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(attempts.filter(x=>x.status==='rejected').length,1);
   await assert.rejects(lab.activate('demo member',invite.code,password),/activation-denied/);
   const a=(await account(invite.uid).get()).data();
   assert.equal(a.inviteDigest,null);assert.equal(a.credential.scheme,'scrypt-v1');assert.notEqual(a.credential.hash,password);
  });
  await t.test('bounded login attempts and genuine Firebase identity',async()=>{
   const failures=await Promise.allSettled(Array.from({length:ATTEMPTS+2},()=>lab.login('demo member','wrong password')));
   assert.ok(failures.every(x=>x.status==='rejected'));
   assert.equal((await account(invite.uid).get()).data().attempts,ATTEMPTS);
   await assert.rejects(lab.login('demo member',password),/login-denied/);
   clock+=WINDOW+1;
   memberToken=await exchange(await lab.login(' DEMO MEMBER ',password));
   assert.equal((await lab.authorize(memberToken)).uid,invite.uid);
  });
  await t.test('member cannot invite, escalate or alter protected docs',async()=>{
   await assert.rejects(lab.readSecureStaff(memberToken,{section:'accounts'}),/forbidden/);
   await assert.rejects(lab.invite(memberToken,'Other demo'),/forbidden/);
   await assert.rejects(lab.revoke(memberToken,invite.uid),/forbidden/);
   assert.equal(await request('labShared/fixture',memberToken),200);
   assert.equal(await request('labMembers/'+invite.uid,memberToken,'PATCH'),403);
   assert.equal(await request('labAccounts/'+invite.uid,memberToken),403);
   assert.equal(await request('labShared/fixture',adminToken,'PATCH'),403);
   const stale=await exchange(await auth.createCustomToken(invite.uid,{familyVersion:0}));
   assert.equal(await request('labShared/fixture',stale),403);
  });
  await t.test('expired invite, revoked membership and old token denied',async()=>{
   const other=await lab.invite(adminToken,'Demo Expiry');clock+=INVITE_TTL+1;
   await assert.rejects(lab.activate('demo expiry',other.code,password),/activation-denied/);
   await lab.revoke(adminToken,invite.uid);
   await assert.rejects(lab.authorize(memberToken),/forbidden/);
   assert.equal(await request('labShared/fixture',memberToken),403);
   await assert.rejects(lab.login('demo member',password),/login-denied/);
   assert.equal((await member(invite.uid).get()).data().version,2);
   assert.equal((await nickRef('demo member').get()).data().uid,invite.uid);
  });
  await t.test('owner account directory returns only current safe status and fails closed on broken identity',async()=>{
   const before=await lab.readSecureStaff(adminToken,{section:'accounts'});
   assert.deepEqual(before.rows.map(r=>[r.nick,r.status]),[['demo expiry','expired'],['demo member','revoked']]);
   assert.ok(before.rows.every(r=>Object.keys(r).sort().join(',')==='nick,role,status,uid'));
   await assert.rejects(lab.readSecureStaff('invalid-token',{section:'accounts'}),/unauthenticated/);
   await assert.rejects(lab.readSecureStaff(adminToken,{section:'accounts',id:invite.uid}),/invalid-command/);
   await nickRef('demo member').set({uid:'broken'});
   try{await assert.rejects(lab.readSecureStaff(adminToken,{section:'accounts'}),/account-status-unavailable/);}
   finally{await nickRef('demo member').set({uid:invite.uid});}
   assert.deepEqual(await lab.readSecureStaff(adminToken,{section:'accounts'}),before);
  });
 }finally{await lab.close();}
});

test('owner and deputy credentials, recovery, old tokens and revoked accounts',async t=>{
 let clock=Date.now();const lab=createAuthLab({now:()=>clock});
 const {db,member,account,bootstrapOwner}=lab.fixture;
 const first='Synthetic first passphrase',second='Synthetic second passphrase',third='Synthetic third passphrase';
 let owner,ownerToken,deputy,deputyToken,player,playerToken;
 try{
  await db.collection('labShared').doc('fixture').set({demo:true});
  await t.test('one-time offline owner bootstrap and actual password login',async()=>{
   owner=await bootstrapOwner('Owner Synthetic');
   await assert.rejects(bootstrapOwner('Another Owner'),/bootstrap-denied/);
   await lab.activate('owner synthetic',owner.code,first);
   ownerToken=await exchange(await lab.login('OWNER SYNTHETIC',first));
   assert.equal((await lab.authorize(ownerToken,'admin')).uid,owner.uid);
   assert.equal(await request('labAccounts/'+owner.uid,ownerToken),403);
   await assert.rejects(lab.invite(ownerToken,'Extra Owner','admin'),/invalid-role/);
  });
  await t.test('deputy has independent identity and cannot manage accounts',async()=>{
   deputy=await lab.invite(ownerToken,'Deputy Synthetic','deputy');
   await lab.activate('deputy synthetic',deputy.code,first);
   deputyToken=await exchange(await lab.login('Deputy Synthetic',first));
   assert.equal((await lab.authorize(deputyToken,'deputy')).uid,deputy.uid);
   await assert.rejects(lab.authorize(deputyToken,'admin'),/forbidden/);
   await assert.rejects(lab.invite(deputyToken,'Illegal invite'),/forbidden/);
   await assert.rejects(lab.reissue(deputyToken,deputy.uid),/forbidden/);
   await assert.rejects(lab.revoke(ownerToken,owner.uid),/forbidden/);
   await assert.rejects(lab.reissue(ownerToken,owner.uid),/forbidden/);
  });
  await t.test('reissue invalidates old password and token immediately',async()=>{
   player=await lab.invite(ownerToken,'Player Synthetic');
   await lab.activate('player synthetic',player.code,first);
   playerToken=await exchange(await lab.login('player synthetic',first));
   const one=await lab.reissue(ownerToken,player.uid),two=await lab.reissue(ownerToken,player.uid);
   assert.equal(await request('labShared/fixture',playerToken),403);
   await assert.rejects(lab.authorize(playerToken),/forbidden/);
   await assert.rejects(lab.login('player synthetic',first),/login-denied/);
   await assert.rejects(lab.activate('player synthetic',one.code,second),/activation-denied/);
   await lab.activate('player synthetic',two.code,second);
   await assert.rejects(lab.activate('player synthetic',two.code,third),/activation-denied/);
   await assert.rejects(lab.login('player synthetic',first),/login-denied/);
   playerToken=await exchange(await lab.login('player synthetic',second));
   assert.equal((await lab.authorize(playerToken)).uid,player.uid);
   await lab.invalidateSessions(playerToken);
   assert.equal(await request('labShared/fixture',playerToken),403);
   playerToken=await exchange(await lab.login('player synthetic',second));
   assert.equal(await request('labShared/fixture',playerToken),200);
  });
  await t.test('revoked player and deputy cannot be reactivated with old invitation',async()=>{
   const invite=await lab.reissue(ownerToken,player.uid);
   await lab.revoke(ownerToken,player.uid);
   await assert.rejects(lab.activate('player synthetic',invite.code,third),/activation-denied/);
   await assert.rejects(lab.reissue(ownerToken,player.uid),/forbidden/);
   await lab.revoke(ownerToken,deputy.uid);
   await assert.rejects(lab.reissue(ownerToken,deputy.uid),/forbidden/);
   assert.equal(await request('labShared/fixture',deputyToken),403);
   await assert.rejects(lab.login('deputy synthetic',first),/login-denied/);
  });
  await t.test('offline owner recovery is single-use, concurrent-safe, and rotates recovery proof',async()=>{
   await assert.rejects(lab.recoverOwner('a'.repeat(43),second),/recovery-denied/);
   const attempts=await Promise.allSettled([lab.recoverOwner(owner.recoveryCode,second),lab.recoverOwner(owner.recoveryCode,second)]);
   assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
   const recovered=attempts.find(x=>x.status==='fulfilled').value;
   assert.equal(recovered.uid,owner.uid);assert.notEqual(recovered.recoveryCode,owner.recoveryCode);
   assert.equal(await request('labShared/fixture',ownerToken),403);
   await assert.rejects(lab.authorize(ownerToken,'admin'),/forbidden/);
   await assert.rejects(lab.recoverOwner(owner.recoveryCode,third),/recovery-denied/);
   await assert.rejects(lab.login('owner synthetic',first),/login-denied/);
   ownerToken=await exchange(await lab.login('owner synthetic',second));
   assert.equal((await lab.authorize(ownerToken,'admin')).uid,owner.uid);
   assert.equal((await member(owner.uid).get()).data().version,2);
   assert.notEqual((await account(owner.uid).get()).data().recoveryDigest,recovered.recoveryCode);
  });
 }finally{await lab.close();}
});

test('FAMILY PERMISSIONS matrix and scoped confirmation transaction',async t=>{
 const lab=createAuthLab(),{db,auth,member}=lab.fixture;
 const {allows,OPERATIONS}=await import('./permissions.mjs');
 const uids={admin:'perm-owner',deputy:'perm-deputy',member:'perm-member',other:'perm-other'};
 const tokens={};
 try{
  for(const [role,uid] of Object.entries(uids)){
   await member(uid).set({active:true,role:role==='other'?'member':role,version:1,nick:uid});
   tokens[role]=await exchange(await auth.createCustomToken(uid,{familyVersion:1}));
  }
  const round=db.collection('labRounds').doc('active'),cards=db.collection('labCards').doc('current');
  const input={roundId:'demo-round',version:7,senderUid:uids.member,value:true};
  await round.set({id:input.roundId,version:input.version,confirmed:{},plan:[{senderUid:uids.member,cardKey:'receiver-card-a'},{senderUid:uids.other,cardKey:'receiver-card-b'}]});
  await cards.set({owned:{'existing-card':true}});
  await t.test('owner-only season and all manual backup operations',async()=>{
   for(const op of ['season.reset','backup.create','backup.list','backup.read','backup.export','backup.restore','backup.delete','accounts.manage','exchange.audit.read']){
    assert.equal(await lab.checkOperation(tokens.admin,op),true);
    for(const role of ['deputy','member'])await assert.rejects(lab.checkOperation(tokens[role],op),/forbidden/);
   }
  });
  await t.test('deputy retains normal administration including scanner in backup tab',async()=>{
   for(const op of ['collections.edit','scanner.import','event.reset','decks.edit','exchange.generate','exchange.publish','exchange.close','exchange.edit','exchange.confirm.other','battles.edit','gangs.manage','report.read','roster.edit','calendar.manage','tactics.manage','notifications.broadcast','device.logs.read','device.block']){
    assert.equal(await lab.checkOperation(tokens.deputy,op),true);
    await assert.rejects(lab.checkOperation(tokens.member,op),/forbidden/);
   }
  });
  await t.test('shared reads and own scoped actions; unknown roles and actions denied',async()=>{
   for(const op of ['gang.read','collections.read','duplicates.read','exchanges.read','history.summary','battles.read','event.read'])for(const role of ['admin','deputy','member'])assert.equal(await lab.checkOperation(tokens[role],op),true);
   for(const op of ['presence.self','notifications.self','chat.self','exchange.confirm.self']){
    assert.equal(await lab.checkOperation(tokens.member,op,uids.member),true);
    await assert.rejects(lab.checkOperation(tokens.member,op,uids.other),/forbidden/);
   }
   assert.equal(new Set(OPERATIONS).size,OPERATIONS.length);
   for(const role of ['unknown','constructor','__proto__',null])assert.equal(allows(role,'gang.read'),false);
   for(const op of ['unknown','backup.*','__proto__','system.backup'])for(const role of ['admin','deputy','member'])assert.equal(allows(role,op),false);
   await assert.rejects(lab.checkOperation('invalid-token','gang.read'),/unauthenticated/);
  });
  await t.test('member may confirm only own sender in current round; no arbitrary card or actor input',async()=>{
   await assert.rejects(lab.confirmExchange(tokens.member,{...input,senderUid:uids.other}),/forbidden/);
   await assert.rejects(lab.confirmExchange(tokens.member,{...input,version:6}),/stale-round/);
   await assert.rejects(lab.confirmExchange(tokens.member,{...input,cardKey:'extra-card'}),/invalid-command/);
   await assert.rejects(lab.confirmExchange(tokens.member,{...input,role:'admin'}),/invalid-command/);
   assert.deepEqual((await cards.get()).data().owned,{'existing-card':true});
   assert.deepEqual((await round.get()).data().confirmed,{});
   assert.equal((await db.collection('labExchangeAudit').get()).size,0);
   assert.equal((await db.collection('labBackupIntents').get()).size,0);
   assert.equal(await request('labRounds/active',tokens.member,'PATCH'),403);
  });
  await t.test('concurrent own confirmation produces one scoped update, audit and backup intent',async()=>{
   const results=await Promise.all([lab.confirmExchange(tokens.member,input),lab.confirmExchange(tokens.member,input)]);
   assert.deepEqual(results.sort(),['committed','unchanged']);
   assert.deepEqual((await cards.get()).data().owned,{'existing-card':true,'receiver-card-a':true});
   assert.deepEqual((await round.get()).data().confirmed,{[uids.member]:true});
   const audit=await db.collection('labExchangeAudit').get();
   assert.equal(audit.size,1);assert.equal(audit.docs[0].data().actorUid,uids.member);
   assert.equal((await db.collection('labBackupIntents').get()).size,1);
   assert.equal(await request('labExchangeAudit/'+audit.docs[0].id,tokens.member),403);
  });
  await t.test('deputy correction and own undo preserve card data; revoked session denied',async()=>{
   assert.equal(await lab.confirmExchange(tokens.deputy,{...input,senderUid:uids.other}),'committed');
   assert.equal(await lab.confirmExchange(tokens.member,{...input,value:false}),'committed');
   assert.deepEqual((await cards.get()).data().owned,{'existing-card':true,'receiver-card-a':true,'receiver-card-b':true});
   assert.equal((await round.get()).data().confirmed[uids.member],false);
   assert.equal((await db.collection('labBackupIntents').get()).size,2);
   await member(uids.member).update({active:false,version:2});
   await assert.rejects(lab.confirmExchange(tokens.member,input),/forbidden/);
   await assert.rejects(lab.checkOperation(tokens.member,'gang.read'),/forbidden/);
  });
 }finally{await lab.close();}
});

test('DATABASE SHIELD isolated split-schema read policies',async t=>{
 const lab=createAuthLab(),{db,auth,member}=lab.fixture;
 const uids={admin:'shield-owner',deputy:'shield-deputy',member:'shield-member',inactive:'shield-inactive',unknown:'shield-unknown'};
 const tokens={};
 const shared=['main','event','historySummary','presence','battleArchive'].map(x=>'familyShared/'+x);
 const staff=['calendar','tactics','gangIndex','gangLegacy','deviceLogs','notificationDiagnostics','report'].map(x=>'familyStaff/'+x).concat('familyGangSeasons/demo-season');
 const owner=['exchangeAudit','historyAudit','backupIndex','accountStatus'].map(x=>'familyOwner/'+x).concat('familyBackups/demo-backup');
 const hidden=['gang/main','gang/event','gang/historia','gang/online','gang/logi','gang/kalendarz','gang/porownanie','gang/porownanie_sezony','gang/porownanie_sezon_demo','gang_data/piny','gang_data/chat','gang_data/taktyka','gang_backupy/demo','fcm_tokens/demo','fcm_logi/demo','powiadomienia/demo','labAccounts/shield-member','labControl/private','labNicks/demo','labMembers/shield-member','labExchangeAudit/demo','labBackupIntents/demo','familyShared/unknown','familyStaff/unknown','familyOwner/unknown','familyShared/main/nested/demo','familyPrivate/demo','familyGangSeasons/invalid.id'];
 const all=[...shared,...staff,...owner,...hidden,'familyNotifications/demo','familyChat/demo'];
 try{
  for(const [role,uid] of Object.entries(uids)){
   await member(uid).set({active:role!=='inactive',role:role==='inactive'?'member':role,version:1,nick:uid});
   tokens[role]=await exchange(await auth.createCustomToken(uid,{familyVersion:1}));
  }
  const stale=await exchange(await auth.createCustomToken(uids.member,{familyVersion:0}));
  // Do not overwrite actual membership or other test fixtures.
  for(const p of all.filter(p=>!p.startsWith('labMembers/')))await db.doc(p).set({synthetic:true});
  await t.test('anonymous, inactive, unknown role and stale identity rejected',async()=>{
   for(const p of [...shared,...staff,...owner,'familyNotifications/demo','familyChat/demo']){
    for(const token of [null,tokens.inactive,tokens.unknown,stale])assert.equal(await request(p,token),403,p);
   }
  });
  await t.test('all shared projections readable by all active roles',async()=>{
   for(const p of [...shared,'familyNotifications/demo','familyChat/demo'])for(const role of ['admin','deputy','member'])assert.equal(await request(p,tokens[role]),200,p);
  });
  await t.test('staff and owner projections respect exact role policy',async()=>{
   for(const p of staff){
    assert.equal(await request(p,tokens.admin),200,p);
    assert.equal(await request(p,tokens.deputy),200,p);
    assert.equal(await request(p,tokens.member),403,p);
   }
   for(const p of owner){
    assert.equal(await request(p,tokens.admin),200,p);
    for(const role of ['deputy','member'])assert.equal(await request(p,tokens[role]),403,p);
   }
  });
  await t.test('legacy mixed documents and all unknown or private paths denied to every role',async()=>{
   for(const p of hidden)for(const role of ['admin','deputy','member'])assert.equal(await request(p,tokens[role]),403,p);
  });
  await t.test('no direct client writes even for owner, protected data unchanged',async()=>{
   for(const role of ['admin','deputy','member'])for(const p of [...shared,...staff,...owner,'familyChat/demo','familyNotifications/demo','gang/main','familyPrivate/demo'])assert.equal(await request(p,tokens[role],'PATCH'),403,p);
   for(const p of [...shared,...staff,...owner])assert.deepEqual((await db.doc(p).get()).data(),{synthetic:true});
   const response=await fetch('http://127.0.0.1:8080/v1/projects/'+PROJECT+'/databases/(default)/documents/familyBackups/demo-backup',{method:'DELETE',headers:{authorization:'Bearer '+tokens.admin}});
   assert.equal(response.status,403);
  });
  await t.test('real client SDK: authenticated listener and bounded feed queries',async()=>{
   const {initializeApp,deleteApp}=await import('firebase/app');
   const {getAuth,connectAuthEmulator,signInWithCustomToken}=await import('firebase/auth');
   const {getFirestore,connectFirestoreEmulator,doc,collection,query,limit,getDocsFromServer,getDocFromServer,onSnapshot,terminate}=await import('firebase/firestore');
   const app=initializeApp({projectId:PROJECT,apiKey:'demo-key',authDomain:PROJECT+'.firebaseapp.com'},'shield-client');
   const clientAuth=getAuth(app);connectAuthEmulator(clientAuth,'http://127.0.0.1:9099',{disableWarnings:true});
   const clientDb=getFirestore(app);connectFirestoreEmulator(clientDb,'127.0.0.1',8080);
   try{
    await signInWithCustomToken(clientAuth,await auth.createCustomToken(uids.member,{familyVersion:1}));
    const ref=doc(clientDb,'familyShared/main');
    await new Promise((resolve,reject)=>{
     let off=()=>{};
     const timer=setTimeout(()=>{off();reject(Error('listener timeout'));},15000);
     off=onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      if(snap.metadata.fromCache)return;
      clearTimeout(timer);off();
      try{assert.deepEqual(snap.data(),{synthetic:true});resolve();}catch(e){reject(e);}
     },err=>{clearTimeout(timer);off();reject(err);});
    });
    for(const [name,max] of [['familyChat',100],['familyNotifications',50]]){
     const col=collection(clientDb,name);
     assert.equal((await getDocsFromServer(query(col,limit(max)))).size,1);
     await assert.rejects(getDocsFromServer(col),e=>e.code==='permission-denied');
     await assert.rejects(getDocsFromServer(query(col,limit(max+1))),e=>e.code==='permission-denied');
    }
    await assert.rejects(getDocsFromServer(collection(clientDb,'familyShared')),e=>e.code==='permission-denied');
    await assert.rejects(getDocFromServer(doc(clientDb,'familyOwner/exchangeAudit')),e=>e.code==='permission-denied');
    await member(uids.member).update({version:2,active:false});
    await assert.rejects(getDocFromServer(ref),e=>e.code==='permission-denied');
   }finally{await terminate(clientDb);await deleteApp(app);}
  });
 }finally{await lab.close();}
});

test('FAMILY API SHIELD authenticated request boundary and provider budgets',async t=>{
 let clock=Date.now();const lab=createAuthLab({now:()=>clock,onApiTransactionError:diagnostic=>console.info('API_TX_FAILURE',JSON.stringify(diagnostic))}),{db,auth,member}=lab.fixture;
 const {createApiShield,LAB_ORIGIN,BUDGETS,BUDGET_WINDOW}=await import('./api-shield.mjs');
 const uids={admin:'api-owner',deputy:'api-deputy',member:'api-member'};
 const tokens={},calls=[];
 let providerFails=false;
 const dispatch=createApiShield(lab,async(kind,body,actor)=>{
  calls.push({kind,actor});
  if(providerFails)throw Error('synthetic private provider diagnostic');
  return {fixture:true};
 },{onInternalError:diagnostic=>console.info('API_SHIELD_INTERNAL',JSON.stringify(diagnostic))});
 const make=(role,path,body,extra={})=>({method:'POST',path,origin:LAB_ORIGIN,contentType:'application/json',authorization:tokens[role]?'Bearer '+tokens[role]:undefined,body:JSON.stringify(body),...extra});
 try{
  for(const [role,uid] of Object.entries(uids)){
   await member(uid).set({active:true,role,version:1,nick:uid});
   tokens[role]=await exchange(await auth.createCustomToken(uid,{familyVersion:1}));
  }
  await t.test('reject invalid transport, missing identity, legacy key and unknown endpoint',async()=>{
   const p={prompt:'synthetic OCR'};
   assert.equal((await dispatch(make('admin','/api/gemini',p,{method:'GET'}))).status,405);
   assert.equal((await dispatch(make('admin','/api/gemini',p,{origin:'https://other.invalid'}))).status,403);
   assert.equal((await dispatch(make('admin','/api/gemini',p,{contentType:'text/plain'}))).status,415);
   assert.equal((await dispatch(make('none','/api/gemini',p))).status,401);
   assert.equal((await dispatch(make('admin','/api/gemini',p,{authorization:'Bearer invalid'}))).status,401);
   assert.equal((await dispatch(make('admin','/api/send-notification',{title:'demo',body:'demo',adminKey:'synthetic'}))).status,400);
   assert.equal((await dispatch(make('admin','/api/admin-login',p))).status,404);
   assert.equal((await dispatch(make('admin','/api/gemini-upload',p))).status,404);
   assert.equal(calls.length,0);
  });
  await t.test('strict body validation, no arbitrary external file references or identity override',async()=>{
   const p={prompt:'demo'};
   for(const body of [{...p,fileUri:'https://example.invalid/file'},{...p,role:'admin'},{...p,kluczIdx:5},{...p,base64:'bad!',mimeType:'image/jpeg'},{...p,base64:'ZGVtbw==',mimeType:'text/plain'},{...p,tryb:'unknown'}]){
    assert.equal((await dispatch(make('admin','/api/gemini',body))).status,400);
   }
   assert.equal((await dispatch(make('admin','/api/gemini',p,{body:'{'}))).status,400);
   assert.equal((await dispatch(make('admin','/api/gemini',p,{body:'x'.repeat(4*1024*1024+1)}))).status,413);
   assert.equal(calls.length,0);
  });
  await t.test('role verified from current membership before any provider call',async()=>{
   for(const [path,body] of [['/api/gemini',{prompt:'demo'}],['/api/send-notification',{title:'demo',body:'demo'}],['/api/generate-announcement',{prompt:'demo'}]]){
    assert.equal((await dispatch(make('member',path,body))).status,403);
   }
   assert.equal(calls.length,0);
   const r=await dispatch(make('deputy','/api/gemini',{prompt:'demo',base64:'ZGVtbw==',mimeType:'image/jpeg',tryb:'gangi-ocr',kluczIdx:0}));
   assert.equal(r.status,200);assert.equal(r.headers['cache-control'],'no-store');
   assert.deepEqual(calls[0],{kind:'gemini',actor:{uid:uids.deputy,role:'deputy'}});
  });
  await t.test('concurrent per-user and shared quota reservation, reset next window',async()=>{
   const go=role=>dispatch(make(role,'/api/gemini',{prompt:'demo'}));
   const a=await Promise.all(Array.from({length:10},()=>go('admin')));
   const statusSummary=rows=>JSON.stringify(rows.map(r=>({status:r.status,error:r.body?.error??null})));
   assert.equal(a.filter(r=>r.status===200).length,BUDGETS.gemini.actor,statusSummary(a));
   assert.equal(a.filter(r=>r.status===429).length,2,statusSummary(a));
   const b=await Promise.all(Array.from({length:5},()=>go('deputy')));
   assert.equal(b.filter(r=>r.status===200).length,BUDGETS.gemini.global-BUDGETS.gemini.actor-1,statusSummary(b));
   assert.equal(calls.filter(x=>x.kind==='gemini').length,BUDGETS.gemini.global);
   assert.equal(await request('labApiBudget/global-gemini',tokens.admin),403);
   assert.equal(await request('labApiBudget/global-gemini',tokens.deputy,'PATCH'),403);
   clock+=BUDGET_WINDOW+1;assert.equal((await go('admin')).status,200);
  });
  await t.test('provider errors sanitized; failed call consumes reservation; revoked token denied',async()=>{
   providerFails=true;
   const r=await dispatch(make('admin','/api/send-notification',{title:'demo',body:'demo'}));
   assert.equal(r.status,502);assert.deepEqual(r.body,{error:'provider-unavailable'});
   assert.equal((await db.doc('labApiBudget/global-push').get()).data().count,1);
   providerFails=false;
   await member(uids.deputy).update({active:false,version:2});
   const before=calls.length;
   assert.equal((await dispatch(make('deputy','/api/generate-announcement',{prompt:'demo'}))).status,403);
   assert.equal(calls.length,before);
  });
  await t.test('exchange command uses transactional identity and no provider quota',async()=>{
   const round=db.doc('labRounds/active'),cards=db.doc('labCards/current');
   await round.set({id:'api-round',version:1,confirmed:{},plan:[{senderUid:uids.member,cardKey:'api-demo-card'}]});
   await cards.set({owned:{}});
   const input={roundId:'api-round',version:1,senderUid:uids.member,value:true};
   const before=calls.length;
   assert.equal((await dispatch(make('member','/lab/exchange/confirm',{...input,senderUid:uids.admin}))).status,403);
   assert.equal((await dispatch(make('member','/lab/exchange/confirm',{...input,version:0}))).status,409);
   assert.deepEqual((await dispatch(make('member','/lab/exchange/confirm',input))).body,{result:'committed'});
   assert.deepEqual((await dispatch(make('member','/lab/exchange/confirm',input))).body,{result:'unchanged'});
   assert.equal(calls.length,before);
   assert.deepEqual((await cards.get()).data().owned,{'api-demo-card':true});
  });
 }finally{await lab.close();}
});

test('API SHIELD transaction error classification is allowlisted and does not expose raw details',async()=>{
 const {classifyApiTransactionError}=await import('./auth-lab.mjs');
 for(const [code,details,reason] of [[3,'Transaction is invalid or closed.','transaction-closed'],[3,'Transaction has expired.','transaction-expired'],[10,'Transaction lock timeout.','lock-timeout'],[3,'invalid synthetic private field','unclassified'],[3,'Transaction is invalid or closed. synthetic private suffix','unclassified'],[14,'synthetic private data','unavailable']]){
  assert.deepEqual(classifyApiTransactionError({code,details}),{grpcCode:code,reason});
 }
 assert.deepEqual(classifyApiTransactionError({code:'private',details:'secret'}),{grpcCode:null,reason:'unclassified'});
});

test('API SHIELD lab diagnostics expose only fixed operation and numeric gRPC code',async()=>{
 const {createApiShield,LAB_ORIGIN}=await import('./api-shield.mjs');
 const observed=[];
 const transportError=Object.assign(new Error('synthetic sensitive exception text'),{code:10,details:'synthetic sensitive details'});
 const lab={reserveProvider:async()=>{throw transportError;},confirmExchange:async()=>{throw Error('forbidden');},uploadCommand:async()=>{throw transportError;}};
 const provider=async()=>{assert.fail('provider must not run after reservation failure');};
 const dispatch=createApiShield(lab,provider,{onInternalError:value=>observed.push(value)});
 const request=(path,body)=>({method:'POST',path,origin:LAB_ORIGIN,contentType:'application/json',authorization:'Bearer synthetic-token',body:JSON.stringify(body)});
 const result=await dispatch(request('/lab/upload',{action:'init',requestId:'synthetic-request-id'}));
 assert.equal(result.status,500);assert.deepEqual(result.body,{error:'internal-error'});
 assert.deepEqual(observed,[{operation:'upload-init',grpcCode:10}]);
 assert.equal((await dispatch(request('/lab/exchange/confirm',{}))).status,403);
 assert.equal(observed.length,1);
 transportError.code='synthetic-private-code';
 assert.equal((await dispatch(request('/api/gemini',{prompt:'synthetic'}))).status,500);
 assert.deepEqual(observed[1],{operation:'gemini',grpcCode:null});
 const brokenReporter=createApiShield(lab,provider,{onInternalError:()=>{throw Error('reporter failure');}});
 assert.deepEqual((await brokenReporter(request('/lab/upload',{action:'init'}))).body,{error:'internal-error'});
});

test('API SHIELD 1.1 isolated upload lifecycle and video authorization',async t=>{
 let clock=1800000000000;
 const lab=createAuthLab({now:()=>clock,onApiTransactionError:diagnostic=>console.info('API_TX_FAILURE',JSON.stringify(diagnostic))}),{db,auth,member}=lab.fixture;
 const {createApiShield,LAB_ORIGIN}=await import('./api-shield.mjs');
 const {CHUNK_BYTES,MAX_UPLOAD,UPLOAD_TTL}=await import('./upload-shield.mjs');
 const uids={admin:'upload-owner',deputy:'upload-deputy',member:'upload-member'};
 const tokens={},calls=[];
 const dispatch=createApiShield(lab,async(kind,body,actor)=>{calls.push({kind,body,actor});return {fixture:true};},{onInternalError:diagnostic=>console.info('API_SHIELD_INTERNAL',JSON.stringify(diagnostic))});
 const statusSummary=rows=>JSON.stringify(rows.map(r=>({status:r.status,error:r.body?.error??null})));
 const req=(role,path,body)=>dispatch({method:'POST',path,origin:LAB_ORIGIN,contentType:'application/json',authorization:'Bearer '+tokens[role],body:JSON.stringify(body)});
 const up=(role,body)=>req(role,'/lab/upload',body);
 const init=(id='upload-request-0001',size=CHUNK_BYTES+3)=>({action:'init',requestId:id,fileSize:size,mimeType:'video/mp4',displayName:'fixture.mp4'});
 const video=(role,handle)=>req(role,'/lab/video/analyze',{handle,prompt:'synthetic video OCR'});
 const bytes=Buffer.alloc(CHUNK_BYTES,42),last=Buffer.from('abc');
 const chunk=(handle,buffer,offset,isLast)=>({action:'chunk',handle,chunkData:buffer.toString('base64'),chunkOffset:offset,chunkSize:buffer.length,isLast});
 let handle,dep;
 try{
  for(const [role,uid] of Object.entries(uids)){
   await member(uid).set({active:true,role,version:1,nick:uid});
   tokens[role]=await exchange(await auth.createCustomToken(uid,{familyVersion:1}));
  }
  await t.test('reject invalid metadata, untrusted upload destination and ordinary member',async()=>{
   for(const body of [{...init(),fileSize:MAX_UPLOAD+1},{...init(),fileSize:0},{...init(),mimeType:'text/html'},{...init(),uploadUrl:'https://example.invalid'},{...init(),role:'admin'}])assert.equal((await up('admin',body)).status,400);
   assert.equal((await up('member',init())).status,403);
   assert.equal((await db.collection('labUploads').get()).size,0);
  });
  await t.test('concurrent init replay, one active session and opaque identity-bound handle',async()=>{
   const r=await Promise.all([up('admin',init()),up('admin',init())]);
   // Capture authoritative synthetic state even when a caller fails. Do not retry.
   const slots=await db.collection('labUploads').get();
   const globalCount=(await db.doc('labApiBudget/global-upload').get()).data()?.count??0;
   const actorCounts=(await db.collection('labApiBudget').get()).docs.filter(d=>d.id.startsWith('actor-upload-')).map(d=>d.data().count);
   const persisted={slots:slots.size,globalCount,actorCounts};
   console.info('API_UPLOAD_INIT_STATE',JSON.stringify(persisted));
   assert.ok(r.every(x=>x.status===200),statusSummary(r));assert.deepEqual(r[0].body,r[1].body);
   assert.deepEqual(persisted,{slots:1,globalCount:1,actorCounts:[1]});
   handle=r[0].body.result.handle;
   assert.equal(r[0].body.result.state,'uploading');
   assert.equal((await up('admin',init('upload-request-0002'))).status,409);
   assert.equal((await up('admin',{...init(),fileSize:4})).status,409);
   assert.equal((await up('deputy',{action:'status',handle})).status,403);
   const competing=await Promise.all([up('deputy',init('upload-deputy-0001',3)),up('deputy',init('upload-deputy-0002',3))]);
   const competingState={slots:(await db.collection('labUploads').get()).size,globalCount:(await db.doc('labApiBudget/global-upload').get()).data()?.count??0,actorCounts:(await db.collection('labApiBudget').get()).docs.filter(d=>d.id.startsWith('actor-upload-')).map(d=>d.data().count)};
   console.info('API_UPLOAD_COMPETING_STATE',JSON.stringify(competingState));
   assert.deepEqual(competing.map(x=>x.status).sort((a,b)=>a-b),[200,409],statusSummary(competing));
   assert.deepEqual(competingState,{slots:2,globalCount:2,actorCounts:[1,1]});
   dep=competing.find(x=>x.status===200).body.result.handle;
   assert.notEqual(dep,handle);
   assert.equal((await db.doc('labApiBudget/global-upload').get()).data().count,2);
   assert.deepEqual((await db.collection('labApiBudget').get()).docs.filter(d=>d.id.startsWith('actor-upload-')).map(d=>d.data().count),[1,1]);
   assert.equal((await up('deputy',{action:'cancel',handle})).status,403);
   assert.equal((await video('deputy',handle)).status,403);
   assert.equal((await video('admin',handle)).status,409);
   assert.equal(calls.length,0);
  });
  await t.test('chunk sizes, offsets and completion validated before state changes',async()=>{
   for(const body of [chunk(handle,last,CHUNK_BYTES,true),chunk(handle,last,0,true),chunk(handle,bytes,0,true),{...chunk(handle,bytes,0,false),chunkSize:1},{...chunk(handle,bytes,0,false),uploadUrl:'https://example.invalid'}])assert.ok([400,409].includes((await up('admin',body)).status));
   assert.equal((await up('admin',{action:'status',handle})).body.result.offset,0);
  });
  await t.test('concurrent exact chunk replay and lost acknowledgement recovery',async()=>{
   const first=chunk(handle,bytes,0,false);
   const r=await Promise.all([up('admin',first),up('admin',first)]);
   assert.ok(r.every(x=>x.status===200&&x.body.result?.offset===CHUNK_BYTES),statusSummary(r));
   assert.equal((await up('admin',chunk(handle,Buffer.alloc(CHUNK_BYTES,43),0,false))).status,409);
   const done=chunk(handle,last,CHUNK_BYTES,true);
   const end=await up('admin',done);assert.equal(end.status,200);assert.equal(end.body.result.state,'ready');
   assert.deepEqual((await up('admin',done)).body,end.body);
   assert.deepEqual((await up('admin',first)).body,end.body);
   const docs=await db.collection('labUploads').get(),state=docs.docs.find(d=>d.data().uid===uids.admin).data();
   assert.equal(state.hashes.length,2);assert.equal(state.offset,CHUNK_BYTES+3);
   assert.ok(!Object.hasOwn(state,'chunkData'));assert.equal(await request(docs.docs[0].ref.path,tokens.admin),403);
  });
  await t.test('only complete own video can reserve Gemini budget, no external URI',async()=>{
   const r=await video('admin',handle);assert.equal(r.status,200);assert.equal(calls.length,1);
   assert.deepEqual(calls[0],{kind:'video',body:{handle,prompt:'synthetic video OCR'},actor:{uid:uids.admin,role:'admin'}});
   assert.equal((await req('admin','/lab/video/analyze',{handle,prompt:'demo',fileUri:'https://example.invalid'})).status,400);
   assert.equal((await video('deputy',handle)).status,403);
   assert.equal((await video('deputy',dep)).status,409);
   assert.equal((await db.doc('labApiBudget/global-gemini').get()).data().slot,Math.floor(clock/(15*60*1000)));
   assert.equal((await db.doc('labApiBudget/global-gemini').get()).data().count,1);
  });
  await t.test('cancel, bounded starts, expiration and invalidated session',async()=>{
   assert.equal((await up('admin',{action:'cancel',handle})).body.result.state,'cancelled');
   assert.equal((await video('admin',handle)).status,409);
   const second=await up('admin',init('upload-request-0002',3));assert.equal(second.status,200);
   const h2=second.body.result.handle;
   assert.equal((await up('admin',{action:'cancel',handle:h2})).status,200);
   assert.equal((await up('admin',init('upload-request-0003',3))).status,429);
   clock+=UPLOAD_TTL+1;
   assert.equal((await up('deputy',{action:'status',handle:dep})).status,410);
   const next=await up('admin',init('upload-request-0004',3));assert.equal(next.status,200);
   await lab.invalidateSessions(tokens.admin);
   assert.equal((await up('admin',{action:'status',handle:next.body.result.handle})).status,403);
   const fresh=await exchange(await auth.createCustomToken(uids.admin,{familyVersion:2}));
   tokens.admin=fresh;
   assert.equal((await up('admin',{action:'status',handle:next.body.result.handle})).status,403);
   assert.equal(calls.length,1);
  });
 }finally{await lab.close();}
});


test('API SHIELD BATCH READ repeated concurrency and exact quota accounting',async t=>{
 // Synthetic fixtures only. Advance the test clock between rounds; no quota reset
 // or deletion of actual persisted state. Existing lifecycle suite remains unchanged.
 let clock=1800010000000;
 const diagnostics=[],lab=createAuthLab({now:()=>clock,onApiTransactionError:d=>{diagnostics.push(d);console.info('API_TX_FAILURE',JSON.stringify(d));}});
 const {db,auth,member}=lab.fixture;
 const {createApiShield,LAB_ORIGIN,BUDGETS,BUDGET_WINDOW}=await import('./api-shield.mjs');
 const {UPLOAD_TTL}=await import('./upload-shield.mjs');
 const actors=['batch-read-owner','batch-read-deputy'],tokens=[];
 let calls=0;
 const dispatch=createApiShield(lab,async()=>{calls++;return {fixture:true};},{onInternalError:d=>console.info('API_SHIELD_INTERNAL',JSON.stringify(d))});
 const req=(i,path,body)=>dispatch({method:'POST',path,origin:LAB_ORIGIN,contentType:'application/json',authorization:'Bearer '+tokens[i],body:JSON.stringify(body)});
 const up=(i,body)=>req(i,'/lab/upload',body);
 const init=id=>({action:'init',requestId:id,fileSize:3,mimeType:'video/mp4',displayName:'fixture.mp4'});
 const summary=r=>r.map(x=>({status:x.status,error:x.body?.error??null}));
 const sorted=r=>r.map(x=>x.status).sort((a,b)=>a-b);
 const budget=async kind=>{
  const slot=Math.floor(clock/BUDGET_WINDOW),docs=(await db.collection('labApiBudget').get()).docs.filter(d=>d.data().slot===slot);
  const global=docs.find(d=>d.id==='global-'+kind)?.data().count??0;
  const individual=docs.filter(d=>d.id.startsWith(kind==='upload'?'actor-upload-':'actor-'+kind+'-')).map(d=>d.data().count).sort((a,b)=>a-b);
  return {global,individual};
 };
 try{
  for(const [i,uid] of actors.entries()){
   await member(uid).set({active:true,role:i===0?'admin':'deputy',version:1,nick:uid,revoked:false});
   tokens.push(await exchange(await auth.createCustomToken(uid,{familyVersion:1})));
  }
  for(let round=0;round<6;round++)await t.test('upload concurrency round '+(round+1),async()=>{
   clock+=UPLOAD_TTL+BUDGET_WINDOW+1;
   const same=init('batch-same-'+String(round).padStart(6,'0'));
   const r=await Promise.all([up(0,same),up(0,same)]);
   const distinct=await Promise.all([up(1,init('batch-first-'+String(round).padStart(6,'0'))),up(1,init('batch-second-'+String(round).padStart(6,'0')))]);
   const state=await budget('upload');
   const slots=(await db.collection('labUploads').get()).docs.map(d=>d.data()).filter(d=>actors.includes(d.uid));
   console.info('API_BATCH_UPLOAD_ROUND',JSON.stringify({round:round+1,same:summary(r),distinct:summary(distinct),budget:state,slots:slots.length}));
   assert.deepEqual(sorted(r),[200,200],JSON.stringify(summary(r)));
   assert.deepEqual(r[0].body,r[1].body);
   assert.deepEqual(sorted(distinct),[200,409],JSON.stringify(summary(distinct)));
   assert.deepEqual(state,{global:2,individual:[1,1]});
   assert.equal(slots.length,2);
   assert.equal(slots.find(s=>s.uid===actors[0]).handle,r[0].body.result.handle);
   assert.equal(slots.find(s=>s.uid===actors[1]).handle,distinct.find(x=>x.status===200).body.result.handle);
   assert.equal(calls,0);
  });
  for(let round=0;round<3;round++)await t.test('provider quota concurrency round '+(round+1),async()=>{
   clock+=BUDGET_WINDOW+1;
   const before=calls;
   const go=i=>req(i,'/api/gemini',{prompt:'synthetic batch concurrency'});
   const a=await Promise.all(Array.from({length:10},()=>go(0)));
   const b=await Promise.all(Array.from({length:6},()=>go(1)));
   const state=await budget('gemini');
   console.info('API_BATCH_QUOTA_ROUND',JSON.stringify({round:round+1,first:summary(a),second:summary(b),budget:state,providerCalls:calls-before}));
   assert.deepEqual(sorted(a),[...Array(BUDGETS.gemini.actor).fill(200),429,429]);
   assert.deepEqual(sorted(b),[...Array(BUDGETS.gemini.global-BUDGETS.gemini.actor).fill(200),429,429]);
   assert.deepEqual(state,{global:BUDGETS.gemini.global,individual:[4,8]});
   assert.equal(calls-before,BUDGETS.gemini.global);
  });
  await t.test('no infrastructure failure in any stress round',()=>{
   assert.deepEqual(diagnostics,[]);
  });
 }finally{await lab.close();}
});

test('SECURE SESSION controller with real Firebase Auth emulator',async t=>{
 const lab=createAuthLab(),{auth,member,account}=lab.fixture;
 const {initializeApp,deleteApp}=await import('firebase/app');
 const {initializeAuth,inMemoryPersistence,connectAuthEmulator,signInWithCustomToken,signOut}=await import('firebase/auth');
 const {createSessionController,SessionTransportUnavailable}=await import('../../src/security/sessionController.mjs');
 const app=initializeApp({projectId:PROJECT,apiKey:'demo-key',authDomain:PROJECT+'.firebaseapp.com'},'session-node-client');
 const ca=initializeAuth(app,{persistence:inMemoryPersistence});
 connectAuthEmulator(ca,'http://127.0.0.1:9099',{disableWarnings:true});
 const identity={signIn:token=>signInWithCustomToken(ca,token),signOut:()=>signOut(ca),current:async()=>ca.currentUser?{uid:ca.currentUser.uid,token:await ca.currentUser.getIdToken()}:null};
 const pw='synthetic session password 2026';
 let profileUnavailable=false,profileOverride=null;
 const request=async(op,b,token)=>{
  if(op==='login')return {token:await lab.login(b.nick,b.password)};
  if(op==='activate')return lab.activate(b.nick,b.code,b.password);
  if(op==='profile'){
   if(profileUnavailable)throw new SessionTransportUnavailable();
   const p=await lab.sessionProfile(token);
   return profileOverride?profileOverride(p):p;
  }
  throw Error('unknown');
 };
 const ctrl=createSessionController({identity,request});
 let invited;
 try{
  await member('session-fixture-admin').set({active:true,role:'admin',version:1,nick:'fixture owner'});
  const adminToken=await exchange(await auth.createCustomToken('session-fixture-admin',{familyVersion:1}));
  invited=await lab.invite(adminToken,'session demo','member');
  await t.test('signed out initially, activation does not authorize, wrong password rejected',async()=>{
   assert.equal(ctrl.getSnapshot().status,'signed-out');
   await ctrl.activate('session demo',invited.code,pw);
   assert.equal(ctrl.getSnapshot().status,'signed-out');assert.equal(ctrl.getSnapshot().error,null);assert.equal(ca.currentUser,null);
   await ctrl.login('session demo','incorrect password');
   assert.equal(ctrl.getSnapshot().status,'signed-out');assert.ok(ctrl.getSnapshot().error);assert.equal(ca.currentUser,null);
  });
  await t.test('verified uid and role from server, no credential in public UI state',async()=>{
   await ctrl.login('session demo',pw);
   assert.deepEqual(ctrl.getSnapshot(),{status:'ready',user:{uid:invited.uid,login:'session demo',rola:'czlonek',membershipVersion:1},error:null});
   assert.equal(ca.currentUser.uid,invited.uid);
   await ctrl.refresh();assert.equal(ctrl.getSnapshot().status,'ready');
  });
  await t.test('transient profile outage suspends without exposing user, retry restores exact verified scope',async()=>{
   const before=ctrl.getSnapshot().user;
   profileUnavailable=true;await ctrl.refresh();
   assert.equal(ctrl.getSnapshot().status,'suspended');assert.equal(ctrl.getSnapshot().user,null);assert.equal(ca.currentUser.uid,invited.uid);
   await ctrl.refresh();assert.equal(ctrl.getSnapshot().status,'suspended');
   profileUnavailable=false;await ctrl.refresh();assert.deepEqual(ctrl.getSnapshot(),{status:'ready',user:before,error:null});
  });
  await t.test('malformed or changed membership version cannot restore suspended or ready session',async()=>{
   // Isolate this lifecycle test group from the prior synthetic login attempt budget.
   await account(invited.uid).update({attempts:0,windowStart:0});
   profileOverride=p=>({...p,membershipVersion:p.membershipVersion+1});
   await ctrl.refresh();assert.equal(ctrl.getSnapshot().status,'signed-out');assert.equal(ca.currentUser,null);
   profileOverride=p=>{const {membershipVersion,...rest}=p;return rest;};
   await ctrl.login('session demo',pw);assert.equal(ctrl.getSnapshot().status,'signed-out');assert.equal(ca.currentUser,null);
   profileOverride=null;await ctrl.login('session demo',pw);assert.equal(ctrl.getSnapshot().status,'ready');
  });
  await t.test('logout while suspended clears session and later refresh cannot restore it',async()=>{
   profileUnavailable=true;await ctrl.refresh();assert.equal(ctrl.getSnapshot().status,'suspended');
   await ctrl.logout();assert.equal(ctrl.getSnapshot().status,'signed-out');assert.equal(ca.currentUser,null);
   profileUnavailable=false;await ctrl.refresh();assert.equal(ctrl.getSnapshot().status,'signed-out');
   await ctrl.login('session demo',pw);assert.equal(ctrl.getSnapshot().status,'ready');
  });
  await t.test('late profile response cannot reopen logged out UI',async()=>{
   let release,started;
   const pending=new Promise(r=>{release=r;}),entered=new Promise(r=>{started=r;});
   const race=createSessionController({identity,request:async(op,b,token)=>{
    const x=await request(op,b,token);
    if(op==='profile'){started();await pending;}
    return x;
   }});
   const p=race.login('session demo',pw);
   await entered;
   const out=race.logout();assert.equal(race.getSnapshot().status,'signed-out');
   release();await Promise.all([p,out]);assert.equal(race.getSnapshot().status,'signed-out');assert.equal(ca.currentUser,null);
  });
  await t.test('stale or revoked session closes on verification, no legacy fallback',async()=>{
   await ctrl.login('session demo',pw);assert.equal(ctrl.getSnapshot().status,'ready');
   await lab.revoke(adminToken,invited.uid);
   await ctrl.refresh();
   assert.equal(ctrl.getSnapshot().status,'signed-out');assert.equal(ctrl.getSnapshot().user,null);assert.equal(ca.currentUser,null);
  });
 }finally{await signOut(ca);await deleteApp(app);await lab.close();}
});

test('SECURE DATA 1.0 collection projection, exact legacy values and isolated authenticated reads',async t=>{
 const {projectCollectionCore,rosterLinks}=await import('./collection-projection.mjs');
 const main={czlonkowie:[{id:1,nazwa:'Demo Żółć',krag:7,kragEvent:4},{id:'two',nazwa:'Demo B'}],
  talie:[{id:'deck_1',numer:1,nazwa:'Talia demo',karty:[{nazwa:'Karta test',typ:'złota'}],nagroda_amunicja:500,nagroda_amunicja_k7:7000},{id:'empty',numer:2,nazwa:'',karty:[]}],
  posiadane:{'1_deck_1_Karta test':true,'two_deck_1_Karta test':false},duplikaty:{'1_deck_1_Karta test':true},walki:[],aktywnaWymiana:{logiPotwierdzen:{private:'synthetic only'}},_rev:{talie:3}};
 const event={talieEvent:[{id:'event',numer:1,nazwa:'Event demo',karty:[{nazwa:'Karta E',typ:'diamentowa'}],nagroda_amunicja_k4:1234}],posiadaneEvent:{'1_event_Karta E':true},duplikatyEvent:{},eventEpoch:'epoch-demo'};
 const lab=createAuthLab(),{db,auth,member,stageCollectionCore}=lab.fixture;
 const clone=x=>structuredClone(x);
 try{
  await t.test('preserve numeric and string IDs, missing circles, order, false flags, K7 and event K4',()=>{
   const p=projectCollectionCore(main,event);
   assert.deepEqual(p.core,{czlonkowie:main.czlonkowie,talie:main.talie,posiadane:main.posiadane,duplikaty:main.duplikaty});
   assert.deepEqual(p.eventCore,event);
   assert.equal(projectCollectionCore(main,null).eventCore,null);
   assert.equal(projectCollectionCore(main,{...event,eventEpoch:'next'}).eventCore.eventEpoch,'next');
   assert.ok(!JSON.stringify(p).includes('synthetic only'));
  });
  await t.test('unknown nested values, orphan keys and invalid rewards block without mutation',()=>{
   for(const mutate of [
    m=>m.czlonkowie[0].pin='synthetic',
    m=>m.talie[0].karty[0].secret='synthetic',
    m=>m.talie[0].nagroda_amunicja_k1001=1,
    m=>m.duplikaty['missing']=true,
    m=>m.posiadane['1_deck_1_Karta test']=false,
    m=>m.czlonkowie[0].krag=0,
    m=>m.talie[0].nagroda_amunicja=-1,
    m=>m.unreviewed={},
    m=>m.talie[1].numer=1,
   ]){
    const copy=clone(main);mutate(copy);const before=clone(copy);
    assert.throws(()=>projectCollectionCore(copy,event));assert.deepEqual(copy,before);
   }
   assert.throws(()=>projectCollectionCore(main,{...event,talieEvent:[{...event.talieEvent[0],karty:[{nazwa:'x',typ:'złota'}]}]}));
  });
  await t.test('ambiguous nick and key collisions rejected; explicit UID pairing preserves display nick',()=>{
   const m=clone(main);m.czlonkowie[1].nazwa='Demo Zolc';assert.throws(()=>projectCollectionCore(m,event),/ambiguous/);
   const p=projectCollectionCore(main,event);
   assert.deepEqual(rosterLinks(p.core.czlonkowie,[{uid:'data-member',legacyId:1,accountNick:'demo żółć'}]),[{uid:'data-member',legacyId:1,displayNick:'Demo Żółć'}]);
   assert.throws(()=>rosterLinks(p.core.czlonkowie,[{uid:'data-member',legacyId:'1',accountNick:'demo żółć'}]));
   assert.throws(()=>rosterLinks(p.core.czlonkowie,[{uid:'data-member',legacyId:1,accountNick:'demo b'}]));
  });
  const actorIds=['data-owner','data-deputy','data-member'];
  const tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   const uid=actorIds[i];await member(uid).set({active:true,role,version:1,nick:i===2?'demo żółć':'data '+role});
   tokens.push(await exchange(await auth.createCustomToken(uid,{familyVersion:1})));
  }
  const bindings=[{uid:actorIds[2],legacyId:1,accountNick:'demo żółć'}];
  await t.test('missing projection fails closed; commit synthetic source and both views in one transaction',async()=>{
   await assert.rejects(lab.readCollectionCore(tokens[2]),/projection-unavailable/);
   assert.equal(await stageCollectionCore({main,event,bindings,expectedRevision:0}),1);
   const out=await lab.readCollectionCore(tokens[2]);
   assert.deepEqual(out,{main:{revision:1,...projectCollectionCore(main,event).core},event:{revision:1,present:true,...event}});
   assert.equal((await db.doc('labCollectionSource/current').get()).data().main.aktywnaWymiana.logiPotwierdzen.private,'synthetic only');
  });
  await t.test('all active roles read only projected docs; source and UID links private; no client writes',async()=>{
   for(const token of tokens){
    assert.equal(await request('familyShared/collectionCore',token),200);
    assert.equal(await request('familyShared/eventCore',token),200);
    assert.equal(await request('labCollectionSource/current',token),403);
    assert.equal(await request('labCollectionSource/links',token),403);
    assert.equal(await request('familyShared/collectionCore',token,'PATCH'),403);
   }
   assert.equal(await request('familyShared/collectionCore',null),403);
  });
  await t.test('invalid update and stale concurrent stage leave source and projections consistent',async()=>{
   const broken=clone(main);broken.posiadane.orphan=true;
   await assert.rejects(stageCollectionCore({main:broken,event,bindings,expectedRevision:1}),/orphan/);
   await assert.rejects(stageCollectionCore({main,event,bindings:[{...bindings[0],uid:'missing-account'}],expectedRevision:1}),/invalid-roster-link/);
   assert.equal((await lab.readCollectionCore(tokens[2])).main.revision,1);
   const next=clone(main);next.czlonkowie[0].krag=8;
   const results=await Promise.allSettled([stageCollectionCore({main:next,event,bindings,expectedRevision:1}),stageCollectionCore({main:next,event:null,bindings,expectedRevision:1})]);
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const out=await lab.readCollectionCore(tokens[2]);
   assert.equal(out.main.revision,2);assert.equal(out.event.revision,2);assert.equal(out.main.czlonkowie[0].krag,8);
   const stored=(await db.doc('labCollectionSource/current').get()).data();
   assert.equal(stored.revision,2);assert.equal(out.event.present,stored.event!==null);
  });
  await t.test('inconsistent revision and stale membership rejected',async()=>{
   await db.doc('familyShared/eventCore').update({revision:99});
   await assert.rejects(lab.readCollectionCore(tokens[2]),/projection-unavailable/);
   await member(actorIds[2]).update({version:2});
   await assert.rejects(lab.readCollectionCore(tokens[2]),/forbidden/);
   assert.equal(await request('familyShared/collectionCore',tokens[2]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.1 exchange and history projection preserves declarations and isolates audit',async t=>{
 const {projectExchangeCore}=await import('./exchange-projection.mjs');
 const {Timestamp}=await import('firebase-admin/firestore');
 const row={od:'Demo A',do:'Demo B',talia:'Talia demo',karta:'Karta test',nagroda:500,faza:100,brakTCount:1,brakOCount:0,trudna:false,progBonus:250,bliskoProg:true,doProgu:1};
 const row2={od:'Demo C',do:'Demo B',talia:'Talia demo',karta:'Karta druga',nagroda:0,faza:2,brakTCount:0,brakOCount:1,trudna:false,zamknieTalie:false,brakujeDoProg:null,nastepnyProg:{prog:63,ammo:0,komplet:true}};
 const minimal={od:'Former A',do:'Former B',talia:'Old deck',karta:'Old card'};
 const stamp=new Timestamp(1760000000,123456000);
 const log={typ:'potwierdzenie',kto:'private actor synthetic',nick:'Demo A',czas:stamp,przed:false,po:true};
 const active={idRozpiski:'round-demo',wersjaRozpiski:2,data:'2026-12-01T10:00:00Z',typWymiany:'złote',wymiany:[row,row2],potwierdzone:{'Demo A':true,'Demo C':false,'Former member':true},potwierdzoneTs:{'Demo A':stamp},logiPotwierdzen:{l1:log}};
 const h1={id:123,idRozpiski:'round-demo',data:active.data,typWymiany:'event',wymiany:[row2],potwierdzone:{'Demo C':false},potwierdzonychCount:3,lacznieWymian:9,logiPotwierdzen:[{...log,czas:1760000000123}],zamknietaPrzez:'private closer synthetic',powodZamkniecia:'zamkniecie'};
 const h2={id:123,idRozpiski:'round-demo',data:'2026-11-30',typWymiany:'diamentowe',wymiany:[minimal],potwierdzone:{'Former A':true}};
 const historyDoc={historia:JSON.stringify([h1,h2])};
 const lab=createAuthLab(),{db,auth,member,stageExchangeCore}=lab.fixture;
 try{
  await t.test('legacy rows including manual replacements, false flags, private timestamps and historical counts preserved',()=>{
   const p=projectExchangeCore(active,historyDoc);
   const {logiPotwierdzen,potwierdzoneTs,...expected}=active;
   assert.deepEqual(p.active,expected);
   assert.deepEqual(p.activeAudit,{logiPotwierdzen,potwierdzoneTs});
   const {logiPotwierdzen:logs,zamknietaPrzez,powodZamkniecia,...expectedHistory}=h1;
   assert.deepEqual(p.history,[expectedHistory,h2]);
   assert.deepEqual(p.historyAudit,[{index:0,id:123,idRozpiski:'round-demo',logiPotwierdzen:logs,zamknietaPrzez,powodZamkniecia},{index:1,id:123,idRozpiski:'round-demo'}]);
   assert.ok(!JSON.stringify([p.active,p.history]).includes('private'));
  });
  await t.test('V4 minimal, legacy missing IDs, absent vs empty history, no invented audit or deduplication',()=>{
   const v4={data:active.data,typWymiany:'diamentowe',wymiany:[minimal],algorytm:'v4',potwierdzone:{}};
   assert.deepEqual(projectExchangeCore(v4,null),{active:v4,activeAudit:{},history:null,historyAudit:null});
   assert.deepEqual(projectExchangeCore(null,{historia:'[]'}),{active:null,activeAudit:null,history:[],historyAudit:[]});
   const old={data:active.data,typWymiany:'',wymiany:[]};
   assert.deepEqual(projectExchangeCore(null,{historia:JSON.stringify([old,old])}).history,[old,old]);
  });
  await t.test('malformed nested fields and corrupt history block; do not convert into empty history',()=>{
   for(const v of [
    {...active,unknown:true},
    {...active,wymiany:[{...row,secret:'synthetic'}]},
    {...active,potwierdzone:{'Demo A':'true'}},
    {...active,wymiany:[{...row2,nastepnyProg:{prog:1,ammo:2,unknown:true}}]},
    {...active,logiPotwierdzen:{x:{...log,unexpected:true}}},
    {...active,potwierdzoneTs:{'Demo A':{seconds:1,nanoseconds:1e9}}}
   ])assert.throws(()=>projectExchangeCore(v,historyDoc),/exchange-schema-review/);
   for(const h of [{historia:'invalid'},{historia:'{}'},{historia:'[]',extra:true}])assert.throws(()=>projectExchangeCore(active,h),/exchange-schema-review/);
  });
  const actors=['exchange-data-admin','exchange-data-deputy','exchange-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   const uid=actors[i];await member(uid).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(uid,{familyVersion:1})));
  }
  await t.test('missing views fail closed, atomic staging and exact owner-only audit read',async()=>{
   await assert.rejects(lab.readExchangeCore(tokens[2]),/projection-unavailable/);
   assert.equal(await stageExchangeCore({active,historyDoc,expectedRevision:0}),1);
   const p=projectExchangeCore(active,historyDoc);
   const out=await lab.readExchangeCore(tokens[0],{audit:true});
   assert.deepEqual(out,{active:{revision:1,active:p.active},history:{revision:1,history:p.history},activeAudit:{revision:1,audit:p.activeAudit},historyAudit:{revision:1,audit:p.historyAudit}});
   assert.equal((await db.doc('labExchangeSource/current').get()).data().historyDoc.historia,historyDoc.historia);
   assert.equal((await db.doc('labExchangeSource/current').get()).data().active.potwierdzoneTs['Demo A'].nanoseconds,123456000);
  });
  await t.test('shared round and history readable by active roles, audit owner only, no raw source or direct writes',async()=>{
   for(const [i,token] of tokens.entries()){
    for(const path of ['familyShared/exchangeCore','familyShared/exchangeHistoryCore']){
     assert.equal(await request(path,token),200);assert.equal(await request(path,token,'PATCH'),403);
    }
    for(const path of ['familyOwner/exchangeAuditCore','familyOwner/historyAuditCore']){
     assert.equal(await request(path,token),i===0?200:403);assert.equal(await request(path,token,'PATCH'),403);
    }
    assert.equal(await request('labExchangeSource/current',token),403);
    assert.deepEqual(Object.keys(await lab.readExchangeCore(token)).sort(),['active','history']);
    if(i>0)await assert.rejects(lab.readExchangeCore(token,{audit:true}),/forbidden/);
   }
   assert.equal(await request('familyShared/exchangeCore',null),403);
  });
  await t.test('corrupt history and concurrent revisions cannot partially replace projections',async()=>{
   await assert.rejects(stageExchangeCore({active:null,historyDoc:{historia:'bad'},expectedRevision:1}),/exchange-schema-review/);
   assert.equal((await lab.readExchangeCore(tokens[0],{audit:true})).active.revision,1);
   const results=await Promise.allSettled([stageExchangeCore({active:null,historyDoc,expectedRevision:1}),stageExchangeCore({active,historyDoc:null,expectedRevision:1})]);
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const out=await lab.readExchangeCore(tokens[0],{audit:true});
   assert.ok(Object.values(out).every(v=>v.revision===2));
   const stored=(await db.doc('labExchangeSource/current').get()).data();
   assert.equal(stored.revision,2);assert.equal(out.active.active===null,stored.active===null);
   assert.equal(out.history.history===null,stored.historyDoc===null);
  });
  await t.test('mixed revision, revoked membership and direct private access rejected',async()=>{
   await db.doc('familyOwner/historyAuditCore').update({revision:99});
   await assert.rejects(lab.readExchangeCore(tokens[0],{audit:true}),/projection-unavailable/);
   await db.doc('familyShared/exchangeHistoryCore').update({revision:99});
   await assert.rejects(lab.readExchangeCore(tokens[2]),/projection-unavailable/);
   await member(actors[2]).update({version:2});
   await assert.rejects(lab.readExchangeCore(tokens[2]),/forbidden/);
   assert.equal(await request('familyShared/exchangeCore',tokens[2]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.2 battle, activity, league, aliases and archive read projections',async t=>{
 const {projectBattleCore}=await import('./battle-projection.mjs');
 const clone=v=>JSON.parse(JSON.stringify(v));
 const reading={pierwszy:120,drugi:121,odczyty:[120,121],powod:'rozne',metoda:'nick'};
 const player={nazwa:'Former Demo',nazwaOCR:'F Demo',sugestiaNicku:null,miejsce:1,obrazenia:900,tarcze:0,poziom:100,poziomPierwszy:100,poziomDrugi:100,poziomOdczyty:[100],poziomNiepewny:false,poziomPowod:'zgodne',poziomMetoda:'nick',poziomAkt:122,poziomAktPierwszy:120,poziomAktDrugi:121,poziomAktOdczyty:[120,121],poziomAktPowod:'rozne',poziomAktMetoda:'nick',poziomAktNiepewny:false,poziomAktRecznie:true,poziomAktHistoriaOdczytow:[reading,reading],bylNaWalce:false,statusAktywnosci:'mozliwa',minutTemu:218,aktywnoscProg:218};
 const league={id:123,nazwa:'Demo league',sezon:'S1',data:'2026-12-01T10:00:00Z',gangi:[{pozycja:1,nazwa:'Demo gang',wygrane:0,punkty:0}]};
 const recent={id:'duplicate-id',nazwa:'Battle demo',data:'2026-12-02T10:00:00Z',wygrana:false,wazna:true,wersjaAktywnosci:2,opoznienieAktywnosci:188,gracze:[player,{nazwa:'Demo B',obrazenia:0,tarcze:0,bylNaWalce:'U',statusAktywnosci:'brak_oznak',minutTemu:219},{nazwa:'Demo C',bylNaWalce:null,tylkoAktywnosc:true,poziom:null,poziomAkt:50,statusAktywnosci:'brak_danych'},{nazwa:'Demo D',bylNaWalce:true}],ligSnapshots:[league,league]};
 const old={id:17,data:'2026-11-01',gracze:[{nazwa:'Former Demo',obrazenia:0,tarcze:0,bylNaWalce:true},{nazwa:'Former Demo',obrazenia:0,tarcze:0},{nazwa:'Old',poziom:0}],wygrana:null};
 const season={sezon:'Demo past',data:1760000000123,walki:[old,recent]};
 const battles={walki:[recent,old,recent],walkiAliasy:{formerdemo:{id:'17',nazwa:'Former Demo'},retired:{id:99,nazwa:'Retired Demo'}},archiwumWalk:[season,season]};
 const lab=createAuthLab(),{db,auth,member,stageBattleCore}=lab.fixture;
 try{
  await t.test('preserve actual nested OCR readings, all four attendance states and league order without recomputing',()=>{
   const before=clone(battles),p=projectBattleCore(battles);
   assert.deepEqual(p.current,{walki:battles.walki});
   assert.deepEqual(p.archive,{archiwumWalk:battles.archiwumWalk});
   assert.deepEqual(p.aliases,{walkiAliasy:battles.walkiAliasy});
   assert.deepEqual(battles,before);
   assert.equal(p.current.walki[0].gracze[0].bylNaWalce,false);
   assert.equal(p.current.walki[0].gracze[0].statusAktywnosci,'mozliwa');
   assert.ok(!Object.hasOwn(p.current.walki[1].gracze[1],'bylNaWalce'));
  });
  await t.test('missing versus empty fields, historical duplicate IDs, former members and numeric legacy IDs retained',()=>{
   assert.deepEqual(projectBattleCore({}),{current:{},archive:{},aliases:{}});
   assert.deepEqual(projectBattleCore({walki:[],archiwumWalk:[],walkiAliasy:{}}),{current:{walki:[]},archive:{archiwumWalk:[]},aliases:{walkiAliasy:{}}});
   assert.deepEqual(projectBattleCore({walki:[old,old]}).current.walki,[old,old]);
   assert.equal(projectBattleCore(battles).aliases.walkiAliasy.retired.id,99);
  });
  await t.test('reject unknown or malformed fields at each level, do not erase or reinterpret history',()=>{
   for(const mutate of [
    m=>m.secret='synthetic',
    m=>m.walki[0].secret='synthetic',
    m=>m.walki[0].gracze[0].secret='synthetic',
    m=>m.walki[0].gracze[0].bylNaWalce='false',
    m=>m.walki[0].gracze[0].poziomAktHistoriaOdczytow[0].secret='synthetic',
    m=>m.walki[0].ligSnapshots[0].gangi[0].secret='synthetic',
    m=>m.archiwumWalk[0].secret='synthetic',
    m=>m.walkiAliasy.retired.secret='synthetic',
    m=>m.walkiAliasy.constructor={id:1,nazwa:'Demo'},
    m=>m.archiwumWalk=null
   ]){
    const broken=clone(battles);mutate(broken);const before=clone(broken);
    assert.throws(()=>projectBattleCore(broken),/battle-schema-review/);
    assert.deepEqual(broken,before);
   }
  });
  const actors=['battle-data-admin','battle-data-deputy','battle-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   const uid=actors[i];await member(uid).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(uid,{familyVersion:1})));
  }
  await t.test('missing views fail closed, exact private source and coherent shared/staff projection committed',async()=>{
   await assert.rejects(lab.readBattleCore(tokens[2]),/projection-unavailable/);
   assert.equal(await stageBattleCore({battles,expectedRevision:0}),1);
   const p=projectBattleCore(battles);
   assert.deepEqual(await lab.readBattleCore(tokens[0],{aliases:true}),{current:{revision:1,...p.current},archive:{revision:1,...p.archive},aliases:{revision:1,...p.aliases}});
   assert.deepEqual((await db.doc('labBattleSource/current').get()).data(),{revision:1,battles});
  });
  await t.test('all active roles see battle/history; aliases staff only; no direct writes or legacy/source reads',async()=>{
   for(const [i,token] of tokens.entries()){
    for(const path of ['familyShared/battleCore','familyShared/battleArchiveCore']){
     assert.equal(await request(path,token),200);assert.equal(await request(path,token,'PATCH'),403);
    }
    assert.equal(await request('familyStaff/battleAliasesCore',token),i<2?200:403);
    assert.equal(await request('familyStaff/battleAliasesCore',token,'PATCH'),403);
    assert.equal(await request('labBattleSource/current',token),403);
    assert.equal(await request('gang/main',token),403);
    assert.deepEqual(Object.keys(await lab.readBattleCore(token)).sort(),['archive','current']);
    if(i===2)await assert.rejects(lab.readBattleCore(token,{aliases:true}),/forbidden/);
    else assert.equal((await lab.readBattleCore(token,{aliases:true})).aliases.revision,1);
   }
   assert.equal(await request('familyShared/battleCore',null),403);
  });
  await t.test('failed validation and concurrent staging cannot partially replace archive or aliases',async()=>{
   await assert.rejects(stageBattleCore({battles:{walki:[{...recent,unknown:true}]},expectedRevision:1}),/battle-schema-review/);
   assert.equal((await lab.readBattleCore(tokens[0],{aliases:true})).current.revision,1);
   const options=[{walki:[],archiwumWalk:[season],walkiAliasy:battles.walkiAliasy},{walki:[old],archiwumWalk:[]}];
   const results=await Promise.allSettled(options.map(b=>stageBattleCore({battles:b,expectedRevision:1})));
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const stored=(await db.doc('labBattleSource/current').get()).data();
   const p=projectBattleCore(stored.battles);
   assert.deepEqual(await lab.readBattleCore(tokens[0],{aliases:true}),{current:{revision:2,...p.current},archive:{revision:2,...p.archive},aliases:{revision:2,...p.aliases}});
  });
  await t.test('mixed revision, stale role and revoked identity rejected without changing sources',async()=>{
   await db.doc('familyStaff/battleAliasesCore').update({revision:99});
   await assert.rejects(lab.readBattleCore(tokens[0],{aliases:true}),/projection-unavailable/);
   await db.doc('familyShared/battleArchiveCore').update({revision:99});
   await assert.rejects(lab.readBattleCore(tokens[2]),/projection-unavailable/);
   await member(actors[1]).update({role:'member',version:2});
   await assert.rejects(lab.readBattleCore(tokens[1],{aliases:true}),/forbidden/);
   await member(actors[2]).update({active:false});
   assert.equal(await request('familyShared/battleCore',tokens[2]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.3 GANGI index and season read projections',async t=>{
 const {projectGangCore}=await import('./gang-projection.mjs');
 const clone=v=>JSON.parse(JSON.stringify(v));
 const snap={data:'2026-11-01',ts:1760000000123,moc:null,mocZLvl:0,dywizja:null,liczba:2,gracze:[{m:1,n:'Former Demo',l:100},{m:2,n:'Mob',l:0}],zgodnaSuma:false};
 const gang={id:'demo_1',nazwa:'Démo',nasz:false,snapshoty:[snap,snap,{data:'2026-10-01',gracze:[{m:1,n:'Old Demo',l:null}]}],decyzjeNickow:[{a:'former',b:'old',typ:'same',nickA:'Former Demo',nickB:'Old Demo'},{a:'former',b:'other',typ:'different'}]};
 const archived={gangi:{demo_1:gang}};
 const data={index:{aktywny:'current_demo',rozpoczeto:1760000000123,historia:[{id:'legacy',zakonczono:1760000000123,gangow:1,importKey:'123:demo',odzyskany:true}]},seasons:{current_demo:{gangi:{}},legacy:archived}};
 const lab=createAuthLab(),{db,auth,member,stageGangCore}=lab.fixture;
 try{
  await t.test('preserve raw snapshots, nickname decisions, duplicates, zero and false without recomputation',()=>{
   const before=clone(data),p=projectGangCore(data);
   assert.deepEqual(p,{index:data.index,activeId:'current_demo',seasonIds:['current_demo','legacy'],seasons:data.seasons});
   assert.deepEqual(data,before);
  });
  await t.test('legacy missing index and season distinguished from existing empty documents',()=>{
   assert.deepEqual(projectGangCore({index:null,seasons:{legacy:null}}),{index:null,activeId:'legacy',seasonIds:['legacy'],seasons:{legacy:null}});
   assert.deepEqual(projectGangCore({index:null,seasons:{legacy:{gangi:{}}}}).seasons.legacy,{gangi:{}});
  });
  await t.test('unknown fields, missing archives, wrong index count and duplicate season IDs rejected',()=>{
   for(const mutate of [x=>x.index.secret=true,x=>delete x.seasons.legacy,x=>x.index.historia[0].gangow=9,x=>x.index.historia.push(x.index.historia[0]),x=>x.seasons.orphan=archived,x=>x.seasons.legacy.gangi.demo_1.id='wrong',x=>x.seasons.legacy.gangi.demo_1.snapshoty[0].gracze[0].secret=true,x=>x.seasons.legacy.gangi.demo_1.decyzjeNickow[0].typ='unknown',x=>x.seasons.current_demo=null]){
    const broken=clone(data);mutate(broken);const before=clone(broken);
    assert.throws(()=>projectGangCore(broken),/gang-schema-review/);assert.deepEqual(broken,before);
   }
  });
  const actors=['gang-data-admin','gang-data-deputy','gang-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  await t.test('fail closed before staging, atomic index and independent season projections',async()=>{
   await assert.rejects(lab.readGangCore(tokens[0]),/projection-unavailable/);
   assert.equal(await stageGangCore({data,expectedRevision:0}),1);
   const p=projectGangCore(data),index={revision:1,index:p.index,activeId:p.activeId,seasonIds:p.seasonIds};
   assert.deepEqual(await lab.readGangCore(tokens[0]),{index,season:{revision:1,id:'current_demo',season:data.seasons.current_demo}});
   assert.deepEqual(await lab.readGangCore(tokens[1],{id:'legacy'}),{index,season:{revision:1,id:'legacy',season:archived}});
   assert.deepEqual((await db.doc('labGangSource/current').get()).data(),{revision:1,data});
  });
  await t.test('staff only for index and seasons; no direct writes, raw source, anonymous or orphan reads',async()=>{
   await db.doc('familyGangCoreSeasons/orphan').set({revision:1,id:'orphan',season:archived});
   for(const [i,token] of tokens.entries()){
    for(const path of ['familyStaff/gangCoreIndex','familyGangCoreSeasons/current_demo','familyGangCoreSeasons/legacy']){
     assert.equal(await request(path,token),i<2?200:403);assert.equal(await request(path,token,'PATCH'),403);
    }
    for(const path of ['familyGangCoreSeasons/orphan','labGangSource/current','gang/porownanie','gang/porownanie_sezony','gang/porownanie_sezon_legacy'])assert.equal(await request(path,token),403);
   }
   await assert.rejects(lab.readGangCore(tokens[2]),/forbidden/);
   await assert.rejects(lab.readGangCore(tokens[0],{id:'orphan'}),/projection-unavailable/);
   assert.equal(await request('familyGangCoreSeasons/legacy',null),403);
  });
  await t.test('invalid stage cannot change data; concurrent revisions have exactly one winner',async()=>{
   await assert.rejects(stageGangCore({data:{...data,seasons:{}},expectedRevision:1}),/gang-schema-review/);
   assert.equal((await lab.readGangCore(tokens[0])).index.revision,1);
   const a=clone(data),b=clone(data);a.seasons.current_demo=archived;b.seasons.current_demo={gangi:{}};
   const results=await Promise.allSettled([a,b].map(data=>stageGangCore({data,expectedRevision:1})));
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const stored=(await db.doc('labGangSource/current').get()).data();
   assert.deepEqual((await lab.readGangCore(tokens[0])).season,{revision:2,id:'current_demo',season:stored.data.seasons.current_demo});
  });
  await t.test('mixed revision, stale membership and revoked account fail closed',async()=>{
   await db.doc('familyGangCoreSeasons/legacy').update({revision:99});
   await assert.rejects(lab.readGangCore(tokens[0],{id:'legacy'}),/projection-unavailable/);
   assert.equal(await request('familyGangCoreSeasons/legacy',tokens[0]),403);
   await member(actors[1]).update({role:'member',version:2});
   await assert.rejects(lab.readGangCore(tokens[1]),/forbidden/);
   assert.equal(await request('familyStaff/gangCoreIndex',tokens[1]),403);
   await member(actors[0]).update({active:false});
   await assert.rejects(lab.readGangCore(tokens[0]),/forbidden/);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.4 presence, staff calendar and private retired chat',async t=>{
 const {projectUtilityCore}=await import('./utility-projection.mjs');
 const clone=v=>JSON.parse(JSON.stringify(v));
 const events={'2026-12-01':[{tekst:'Demo event',typ:'złote',id:1760000000000},{tekst:'Demo event',typ:'złote',id:1760000000000},{tekst:'Old type',typ:'legacy-type',id:0}],'2026-02-31':[], '2026-12-02':[{tekst:'Other',typ:'event6h_nie',id:1760000000001}]};
 const chat={wiadomosci:[{id:1,nick:'Former Demo',tekst:'Synthetic private text',czas:2},{id:1,nick:'Former Demo',tekst:'Synthetic private text',czas:2}]};
 const data={online:{'Démo':1760000000000,'Former Demo':0},calendar:{eventy:JSON.stringify(events,null,2)},chat};
 const lab=createAuthLab(),{db,auth,member,stageUtilityCore}=lab.fixture;
 try{
  await t.test('preserve exact presence, calendar entries, historical unknown types and retired chat order',()=>{
   const before=clone(data);
   assert.deepEqual(projectUtilityCore(data),{presence:data.online,calendar:events,retiredChat:chat});
   assert.deepEqual(data,before);
  });
  await t.test('absent documents distinct from existing empty documents',()=>{
   assert.deepEqual(projectUtilityCore({online:null,calendar:null,chat:null}),{presence:null,calendar:null,retiredChat:null});
   assert.deepEqual(projectUtilityCore({online:{},calendar:{eventy:'{}'},chat:{wiadomosci:[]}}),{presence:{},calendar:{},retiredChat:{wiadomosci:[]}});
  });
  await t.test('malformed or unexpected fields rejected without repair or accidental publication',()=>{
   for(const mutate of [x=>x.online.Demo={secret:'x'},x=>x.online.constructor=1,x=>x.calendar.eventy='{',x=>x.calendar.eventy='[]',x=>x.calendar.eventy='{"constructor":[]}',x=>x.calendar.eventy='{"2026-01-01":[{"id":1,"tekst":"x","typ":"inne","secret":"x"}]}',x=>x.chat.wiadomosci[0].secret='x',x=>x.chat.wiadomosci[0].czas='2',x=>x.extra=true]){
    const broken=clone(data);mutate(broken);const before=clone(broken);
    assert.throws(()=>projectUtilityCore(broken),/utility-schema-review/);assert.deepEqual(broken,before);
   }
  });
  const actors=['utility-data-admin','utility-data-deputy','utility-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  await t.test('missing views fail closed, atomic staging preserves private original and archive',async()=>{
   await assert.rejects(lab.readUtilityCore(tokens[0],{calendar:true}),/projection-unavailable/);
   assert.equal(await stageUtilityCore({data,expectedRevision:0}),1);
   assert.deepEqual(await lab.readUtilityCore(tokens[0],{calendar:true}),{presence:{revision:1,online:data.online},calendar:{revision:1,eventy:events}});
   assert.deepEqual((await db.doc('labUtilitySource/current').get()).data(),{revision:1,data});
   assert.deepEqual((await db.doc('labUtilityArchive/retiredChat').get()).data(),{revision:1,chat});
  });
  await t.test('presence shared, calendar staff only, retired chat private even for owner, no direct writes',async()=>{
   for(const [i,token] of tokens.entries()){
    assert.equal(await request('familyShared/presenceCore',token),200);
    assert.equal(await request('familyStaff/calendarCore',token),i<2?200:403);
    for(const path of ['familyShared/presenceCore','familyStaff/calendarCore'])assert.equal(await request(path,token,'PATCH'),403);
    for(const path of ['labUtilitySource/current','labUtilityArchive/retiredChat','gang/online','gang/kalendarz','gang_data/chat']){
     assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
    }
    assert.deepEqual(await lab.readUtilityCore(token),{presence:{revision:1,online:data.online}});
   }
   await assert.rejects(lab.readUtilityCore(tokens[2],{calendar:true}),/forbidden/);
   assert.equal(await request('familyShared/presenceCore',null),403);
  });
  await t.test('failed validation and concurrent revisions cannot partially replace projections',async()=>{
   await assert.rejects(stageUtilityCore({data:{...data,calendar:{eventy:'invalid'}},expectedRevision:1}),/utility-schema-review/);
   assert.equal((await lab.readUtilityCore(tokens[0],{calendar:true})).presence.revision,1);
   const options=[{online:null,calendar:null,chat:null},{online:{},calendar:{eventy:'{}'},chat:{wiadomosci:[]}}];
   const results=await Promise.allSettled(options.map(data=>stageUtilityCore({data,expectedRevision:1})));
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const stored=(await db.doc('labUtilitySource/current').get()).data(),p=projectUtilityCore(stored.data);
   assert.deepEqual(await lab.readUtilityCore(tokens[0],{calendar:true}),{presence:{revision:2,online:p.presence},calendar:{revision:2,eventy:p.calendar}});
   assert.deepEqual((await db.doc('labUtilityArchive/retiredChat').get()).data(),{revision:2,chat:p.retiredChat});
  });
  await t.test('stale projection and membership, revoked session rejected',async()=>{
   await db.doc('familyStaff/calendarCore').update({revision:99});
   await assert.rejects(lab.readUtilityCore(tokens[0],{calendar:true}),/projection-unavailable/);
   await member(actors[1]).update({role:'member',version:2});
   await assert.rejects(lab.readUtilityCore(tokens[1],{calendar:true}),/forbidden/);
   assert.equal(await request('familyStaff/calendarCore',tokens[1]),403);
   await member(actors[2]).update({active:false});
   await assert.rejects(lab.readUtilityCore(tokens[2]),/forbidden/);
   assert.equal(await request('familyShared/presenceCore',tokens[2]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.5 sanitized legacy device diagnostics and owner-only live account status',async t=>{
 const {projectDiagnosticCore}=await import('./diagnostic-projection.mjs');
 const clone=v=>JSON.parse(JSON.stringify(v));
 const first={nick:'Former Demo',rola:'czlonek',czas:1760000000000,fp:'abcdef01',typ:'login_nowe_urzadzenie',noweUrzadzenie:true};
 const second={nick:'Démo',rola:'zastepca',czas:0,fp:'12345678',typ:'wejscie',noweUrzadzenie:false};
 const third={nick:'Former Demo',rola:'czlonek',czas:1,typ:'old-event'};
 const data={logi:[first,first,second,third],fingerprinty:{'Former Demo':['abcdef01','abcdef01'],'Démo':['12345678']},zablokowane:[{fp:'abcdef01',nick:'Former Demo',czas:2,powod:'Synthetic private reason'},{fp:'abcdef01',nick:'Former Demo',czas:3}]};
 const staff={provenance:'legacy-unverified',logi:[first,first,second,third].map(({fp,...r})=>r),zablokowane:[{nick:'Former Demo',czas:2},{nick:'Former Demo',czas:3}]};
 let clock=Date.now();
 const lab=createAuthLab({now:()=>clock}),{db,auth,member,account,stageDiagnosticCore}=lab.fixture;
 try{
  await t.test('preserve raw history and redact structured device identifiers and blocking reasons from staff',()=>{
   const before=clone(data),p=projectDiagnosticCore(data);
   assert.deepEqual(p,{staff,private:data});
   assert.deepEqual(data,before);
   assert.ok(!JSON.stringify(p.staff).includes('abcdef01'));
   assert.ok(!JSON.stringify(p.staff).includes('Synthetic private reason'));
   assert.ok(!Object.hasOwn(p.staff,'fingerprinty'));
  });
  await t.test('absent document, absent fields and empty fields stay distinct',()=>{
   assert.deepEqual(projectDiagnosticCore(null),{staff:null,private:null});
   assert.deepEqual(projectDiagnosticCore({}),{staff:{provenance:'legacy-unverified'},private:{}});
   assert.deepEqual(projectDiagnosticCore({logi:[],fingerprinty:{},zablokowane:[]}),{staff:{provenance:'legacy-unverified',logi:[],zablokowane:[]},private:{logi:[],fingerprinty:{},zablokowane:[]}});
  });
  await t.test('unexpected nested fields, PIN hashes and malformed diagnostics block staging',()=>{
   for(const mutate of [x=>x.piny={'demo':'not-a-real-hash'},x=>x.logi[0].secret='x',x=>x.logi[0].noweUrzadzenie='true',x=>x.logi[0].czas='123',x=>x.fingerprinty.constructor=['x'],x=>x.fingerprinty['Former Demo']=[{fp:'x'}],x=>x.zablokowane[0].secret=true]){
    const broken=clone(data);mutate(broken);const before=clone(broken);
    assert.throws(()=>projectDiagnosticCore(broken),/diagnostic-schema-review/);assert.deepEqual(broken,before);
   }
  });
  const actors=['diag-data-admin','diag-data-deputy','diag-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  await t.test('missing projection fails closed and private exact source staged atomically',async()=>{
   await assert.rejects(lab.readDiagnosticCore(tokens[0]),/projection-unavailable/);
   assert.equal(await stageDiagnosticCore({data,expectedRevision:0}),1);
   assert.deepEqual(await lab.readDiagnosticCore(tokens[0]),{revision:1,diagnostics:staff});
   assert.deepEqual((await db.doc('labDiagnosticSource/current').get()).data(),{revision:1,data});
   assert.deepEqual((await db.doc('labDiagnosticPrivate/current').get()).data(),{revision:1,diagnostics:data});
  });
  await t.test('staff diagnostics only, no raw device data, PINs, direct writes or anonymous access',async()=>{
   for(const [i,token] of tokens.entries()){
    assert.equal(await request('familyStaff/deviceLogsCore',token),i<2?200:403);
    assert.equal(await request('familyStaff/deviceLogsCore',token,'PATCH'),403);
    for(const path of ['labDiagnosticSource/current','labDiagnosticPrivate/current','gang/logi','gang_data/piny']){
     assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
    }
    if(i<2)assert.deepEqual(await lab.readDiagnosticCore(token),{revision:1,diagnostics:staff});
    else await assert.rejects(lab.readDiagnosticCore(token),/forbidden/);
   }
   assert.equal(await request('familyStaff/deviceLogsCore',null),403);
  });
  await t.test('invalid update and concurrent staging cannot partially replace diagnostics',async()=>{
   await assert.rejects(stageDiagnosticCore({data:{logi:[{...first,secret:true}]},expectedRevision:1}),/diagnostic-schema-review/);
   assert.equal((await lab.readDiagnosticCore(tokens[0])).revision,1);
   const options=[null,{logi:[],fingerprinty:{},zablokowane:[]}];
   const results=await Promise.allSettled(options.map(data=>stageDiagnosticCore({data,expectedRevision:1})));
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const stored=(await db.doc('labDiagnosticSource/current').get()).data(),p=projectDiagnosticCore(stored.data);
   assert.deepEqual(await lab.readDiagnosticCore(tokens[0]),{revision:2,diagnostics:p.staff});
   assert.deepEqual((await db.doc('labDiagnosticPrivate/current').get()).data(),{revision:2,diagnostics:p.private});
  });
  await t.test('owner status follows actual invite, activation, reissue, expiry and revoke without secrets',async()=>{
   const invited=await lab.invite(tokens[0],'Diagnostic Status Demo');
   const expected=status=>({uid:invited.uid,nick:'diagnostic status demo',role:'member',status});
   assert.deepEqual(await lab.readAccountStatus(tokens[0],invited.uid),expected('pending'));
   await lab.activate('Diagnostic Status Demo',invited.code,'Synthetic diagnostics password 2026');
   assert.deepEqual(await lab.readAccountStatus(tokens[0],invited.uid),expected('active'));
   await lab.reissue(tokens[0],invited.uid);
   assert.deepEqual(await lab.readAccountStatus(tokens[0],invited.uid),expected('pending'));
   clock+=INVITE_TTL+1;
   assert.deepEqual(await lab.readAccountStatus(tokens[0],invited.uid),expected('expired'));
   await lab.revoke(tokens[0],invited.uid);
   assert.deepEqual(await lab.readAccountStatus(tokens[0],invited.uid),expected('revoked'));
  });
  await t.test('status restricted to owner; missing or inconsistent account fails closed; raw records inaccessible',async()=>{
   const invited=await lab.invite(tokens[0],'Diagnostic Broken Demo');
   for(const token of tokens.slice(1))await assert.rejects(lab.readAccountStatus(token,invited.uid),/forbidden/);
   await assert.rejects(lab.readAccountStatus('invalid-token',invited.uid),/unauthenticated/);
   await assert.rejects(lab.readAccountStatus(tokens[0],'../private'),/invalid-uid/);
   await assert.rejects(lab.readAccountStatus(tokens[0],'00000000-0000-0000-0000-000000000000'),/account-status-unavailable/);
   await member(invited.uid).update({active:true});
   await assert.rejects(lab.readAccountStatus(tokens[0],invited.uid),/account-status-unavailable/);
   await account(invited.uid).delete();
   await assert.rejects(lab.readAccountStatus(tokens[0],invited.uid),/account-status-unavailable/);
   for(const token of tokens)for(const path of ['labAccounts/'+invited.uid,'labMembers/'+invited.uid]){
    assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
   }
  });
  await t.test('stale role or revoked session cannot read diagnostic or account status',async()=>{
   const invited=await lab.invite(tokens[0],'Diagnostic Revoked Demo');
   await member(actors[1]).update({role:'member',version:2});
   await assert.rejects(lab.readDiagnosticCore(tokens[1]),/forbidden/);
   assert.equal(await request('familyStaff/deviceLogsCore',tokens[1]),403);
   await member(actors[0]).update({active:false});
   await assert.rejects(lab.readDiagnosticCore(tokens[0]),/forbidden/);
   await assert.rejects(lab.readAccountStatus(tokens[0],invited.uid),/forbidden/);
   assert.equal(await request('familyStaff/deviceLogsCore',tokens[0]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.6 private FCM exports, bounded staff diagnostics and notification history',async t=>{
 const {projectNotificationCore}=await import('./notification-projection.mjs');
 const clone=v=>JSON.parse(JSON.stringify(v));
 const id=n=>String(n).padStart(20,'0');
 const token={token:'synthetic-fcm-not-a-real-token',nick:'Former Demo',fingerprint:'abcdef01',timestamp:0,userAgent:'Synthetic private agent'};
 const diag=(n,zdarzenie,dane)=>({id:id(n),data:{nick:'Former Demo',zdarzenie,dane,timestamp:n,userAgent:'Synthetic private agent',platforma:'mobile'}});
 const history=Array.from({length:23},(_,n)=>({id:id(n),data:{title:'Demo '+n,body:'Synthetic notification',timestamp:{seconds:1760000000,nanoseconds:n===21?22:n},sent:n,failed:0}})).reverse();
 const data={tokens:[{id:'demo_a',data:token},{id:'demo_b',data:token}],diagnostics:[...Array.from({length:51},(_,n)=>diag(n,'REJESTRACJA_OK',{})),diag(51,'TOKEN_POBRANY',{tokenPrefix:'synthetic-private-prefix'}),diag(52,'BŁĄD_REJESTRACJI',{error:'Synthetic private error'}),diag(53,'PERMISSION',{permission:'denied'})],history};
 const lab=createAuthLab(),{db,auth,member,stageNotificationCore}=lab.fixture;
 try{
  await t.test('preserve complete source and duplicate registrations, exact timestamp precision, deterministic bounded views',()=>{
   const before=clone(data),p=projectNotificationCore(data);
   assert.deepEqual(p.private,data);assert.deepEqual(data,before);
   assert.equal(p.diagnostics.rows.length,50);assert.equal(p.history.rows.length,20);
   assert.deepEqual(p.history.rows.slice(0,2).map(x=>x.id),[id(22),id(21)]);
   assert.equal(p.history.rows.at(-1).id,id(3));assert.equal(p.history.rows[0].data.timestamp.nanoseconds,22);
   assert.equal(p.history.rows[0].data.failed,0);
  });
  await t.test('staff views omit token records, prefixes, UA, fingerprint, URL and raw errors',()=>{
   const p=projectNotificationCore(data),serialized=JSON.stringify([p.diagnostics,p.history]);
   for(const secret of ['synthetic-fcm-not-a-real-token','abcdef01','Synthetic private agent','synthetic-private-prefix','Synthetic private error'])assert.ok(!serialized.includes(secret));
   assert.deepEqual(p.diagnostics.rows[0],{nick:'Former Demo',zdarzenie:'PERMISSION',timestamp:53,platforma:'mobile',permission:'denied'});
   assert.ok(p.diagnostics.rows.every(x=>!Object.hasOwn(x,'dane')));
   const sw=projectNotificationCore({...data,diagnostics:[diag(1,'SW_AKTYWNY',{activeScriptURL:'https://demo.invalid/private'})]});
   assert.ok(!JSON.stringify(sw.diagnostics).includes('demo.invalid'));
  });
  await t.test('empty exports remain empty; malformed, unknown fields and duplicate document IDs reject',()=>{
   assert.deepEqual(projectNotificationCore({tokens:[],diagnostics:[],history:[]}),{private:{tokens:[],diagnostics:[],history:[]},diagnostics:{provenance:'legacy-unverified',rows:[]},history:{provenance:'legacy-unverified',rows:[]}});
   for(const mutate of [x=>x.tokens[0].data.extra='secret',x=>x.tokens[0].data.token='',x=>x.tokens.push(x.tokens[0]),x=>x.diagnostics[0].data.dane.secret='x',x=>x.diagnostics[0].data.zdarzenie='unknown',x=>x.history[0].data.timestamp.nanoseconds=1e9,x=>x.history[0].data.sent=-1,x=>x.history[0].data.token='x',x=>x.history.push(x.history[0]),x=>x.history=null]){
    const broken=clone(data);mutate(broken);const before=clone(broken);
    assert.throws(()=>projectNotificationCore(broken),/notification-schema-review/);assert.deepEqual(broken,before);
   }
  });
  const actors=['notif-data-admin','notif-data-deputy','notif-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  await t.test('missing views fail closed, atomic staging preserves private export',async()=>{
   await assert.rejects(lab.readNotificationCore(tokens[0]),/projection-unavailable/);
   assert.equal(await stageNotificationCore({data,expectedRevision:0}),1);
   const p=projectNotificationCore(data);
   assert.deepEqual(await lab.readNotificationCore(tokens[0]),{diagnostics:{revision:1,...p.diagnostics},history:{revision:1,...p.history}});
   assert.deepEqual((await db.doc('labNotificationSource/current').get()).data(),{revision:1,data});
   assert.deepEqual((await db.doc('labNotificationPrivate/current').get()).data(),{revision:1,data:p.private});
  });
  await t.test('staff only for new views, private token exports denied even owner, no client writes',async()=>{
   for(const [i,token] of tokens.entries()){
    for(const path of ['familyStaff/notificationDiagnosticsCore','familyStaff/notificationHistoryCore']){
     assert.equal(await request(path,token),i<2?200:403);assert.equal(await request(path,token,'PATCH'),403);
    }
    for(const path of ['labNotificationSource/current','labNotificationPrivate/current','fcm_tokens/demo_a','fcm_logi/'+id(0),'powiadomienia/'+id(0)]){
     assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
    }
    if(i<2)assert.equal((await lab.readNotificationCore(token)).history.rows.length,20);
    else await assert.rejects(lab.readNotificationCore(token),/forbidden/);
   }
   assert.equal(await request('familyStaff/notificationHistoryCore',null),403);
  });
  await t.test('invalid export cannot partially replace projections; concurrent revisions one winner',async()=>{
   await assert.rejects(stageNotificationCore({data:{...data,history:null},expectedRevision:1}),/notification-schema-review/);
   assert.equal((await lab.readNotificationCore(tokens[0])).history.revision,1);
   const options=[{tokens:[],diagnostics:[],history:[]},{...data,tokens:[]}];
   const results=await Promise.allSettled(options.map(data=>stageNotificationCore({data,expectedRevision:1})));
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const stored=(await db.doc('labNotificationSource/current').get()).data(),p=projectNotificationCore(stored.data);
   assert.deepEqual(await lab.readNotificationCore(tokens[0]),{diagnostics:{revision:2,...p.diagnostics},history:{revision:2,...p.history}});
   assert.deepEqual((await db.doc('labNotificationPrivate/current').get()).data(),{revision:2,data:p.private});
  });
  await t.test('mixed revision, stale staff role and revoked session fail closed',async()=>{
   await db.doc('familyStaff/notificationHistoryCore').update({revision:99});
   await assert.rejects(lab.readNotificationCore(tokens[0]),/projection-unavailable/);
   await member(actors[1]).update({role:'member',version:2});
   await assert.rejects(lab.readNotificationCore(tokens[1]),/forbidden/);
   assert.equal(await request('familyStaff/notificationDiagnosticsCore',tokens[1]),403);
   await member(actors[0]).update({active:false});
   await assert.rejects(lab.readNotificationCore(tokens[0]),/forbidden/);
   assert.equal(await request('familyStaff/notificationHistoryCore',tokens[0]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA 1.7 backup inventory, protected retention and owner-only inspection',async t=>{
 const {projectBackupCore,inspectFullBackup,inspectGangBackup}=await import('./backup-projection.mjs');
 const clone=v=>JSON.parse(JSON.stringify(v));
 const id=n=>String(n).padStart(20,'0');
 const main={czlonkowie:[{id:1,nazwa:'Demo'}],talie:[],posiadane:{},duplikaty:{},walki:[],_rev:{walki:0}};
 const event={talieEvent:[],posiadaneEvent:{},duplikatyEvent:{}};
 const root=(n,powod='auto',extras=false)=>({id:id(n),data:{timestamp:100+n,powod,data:'Demo date',main,eventBackupId:id(n)+'_event',...(extras?{extraBackupIds:{historia:id(n)+'_historia',chat:id(n)+'_chat'}}:{})}});
 const pair=(n,powod,extras=false)=>[root(n,powod,extras),{id:id(n)+'_event',data:{timestamp:100+n,kind:'event',event}},...(extras?[{id:id(n)+'_historia',data:{timestamp:100+n,kind:'event',section:{wymiany:[]}}},{id:id(n)+'_chat',data:{timestamp:100+n,kind:'event',section:{wiadomosci:[]}}}]:[])];
 const rows=[...Array.from({length:12},(_,i)=>pair(i+1)).flat(),...pair(20,'przed_importem_skanu'),...pair(21,'przed_przywracaniem',true)].reverse();
 const full={wersja:'2.0',data:'2026-12-08T00:00:00.000Z',main,event,taktyka:{notatki:'Old synthetic note'}};
 const gangi={typ:'family-gangi',wersja:1,data:1000,aktualny:{id:'legacy',gangi:{}},historia:[{id:'old',zakonczono:500,gangow:0,gangi:{},odzyskany:true}]};
 const lab=createAuthLab(),{db,auth,member,stageBackupCore}=lab.fixture;
 try{
  await t.test('preserve private raw rows, optional sections, protection and exact retention pairs',()=>{
   const before=clone(rows),p=projectBackupCore(rows);
   assert.deepEqual(p.raw,rows);assert.deepEqual(rows,before);
   assert.equal(p.index.length,14);
   assert.deepEqual(p.index.slice(0,2).map(x=>[x.id,x.protected]),[[id(21),true],[id(20),true]]);
   assert.deepEqual(p.cleanupCandidates,[{ids:[id(2),id(2)+'_event']},{ids:[id(1),id(1)+'_event']}]);
   assert.deepEqual(p.contents.find(x=>x.id===id(21)).content,{main,event,historia:{wymiany:[]},chat:{wiadomosci:[]}});
   assert.ok(!Object.hasOwn(p.contents.find(x=>x.id===id(20)).content,'chat'));
   assert.ok(p.index.every(x=>!Object.hasOwn(x,'main')));
  });
  await t.test('missing, orphan, cross-linked, malformed and duplicate documents reject',()=>{
   for(const mutate of [x=>x.pop(),x=>x.push(x[0]),x=>x.find(r=>r.id===id(21)).data.eventBackupId=id(20)+'_event',x=>x.find(r=>r.id===id(21)+'_chat').data.timestamp=1,x=>x.find(r=>r.id===id(21)+'_chat').data.kind='other',x=>x.find(r=>r.id===id(21)).data.extraBackupIds.piny=id(21)+'_chat',x=>x.find(r=>r.id===id(21)).data.main.piny={},x=>x.push({id:id(99)+'_event',data:{timestamp:999,kind:'event',event}})]){
    const broken=clone(rows);mutate(broken);const before=clone(broken);
    assert.throws(()=>projectBackupCore(broken),/backup-schema-review/);assert.deepEqual(broken,before);
   }
   assert.deepEqual(projectBackupCore([]),{index:[],contents:[],cleanupCandidates:[],raw:[]});
  });
  await t.test('full JSON formats and GANGI file preserve content without restore',()=>{
   assert.deepEqual(inspectFullBackup(full),{format:'main',sections:['main','event','taktyka'],raw:full});
   const old={data:full.data,dane:main};
   assert.deepEqual(inspectFullBackup(old),{format:'dane',sections:['dane'],raw:old});
   assert.deepEqual(inspectGangBackup(gangi),{format:'family-gangi',mode:'append-archives-only',raw:gangi});
   assert.throws(()=>inspectFullBackup({...full,dane:main}),/backup-schema-review/);
   assert.throws(()=>inspectFullBackup({...full,piny:{}}),/backup-schema-review/);
   assert.throws(()=>inspectGangBackup({...gangi,historia:[gangi.historia[0],gangi.historia[0]]}),/backup-schema-review/);
  });
  const actors=['backup-data-admin','backup-data-deputy','backup-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:'synthetic '+role});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  await t.test('atomic staging, metadata-only index, exact private source and selected content',async()=>{
   await assert.rejects(lab.readBackupCore(tokens[0]),/projection-unavailable/);
   assert.equal(await stageBackupCore({rows,expectedRevision:0}),1);
   const p=projectBackupCore(rows),index={revision:1,entries:p.index,cleanupCandidates:p.cleanupCandidates};
   assert.deepEqual(await lab.readBackupCore(tokens[0]),{index});
   assert.deepEqual(await lab.readBackupCore(tokens[0],{id:id(21)}),{index,backup:{revision:1,...p.contents.find(x=>x.id===id(21))}});
   assert.deepEqual((await db.doc('labBackupSource/current').get()).data(),{revision:1,rows});
  });
  await t.test('owner only index and server inspection; raw content denied all direct clients',async()=>{
   for(const [i,token] of tokens.entries()){
    assert.equal(await request('familyOwner/backupIndexCore',token),i===0?200:403);
    assert.equal(await request('familyOwner/backupIndexCore',token,'PATCH'),403);
    for(const path of ['labBackupSource/current','labBackupContent/'+id(21),'gang_backupy/'+id(21)]){
     assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
    }
    if(i>0){
     await assert.rejects(lab.readBackupCore(token,{id:id(21)}),/forbidden/);
     await assert.rejects(lab.inspectBackupFile(token,{kind:'full',data:full}),/forbidden/);
     await assert.rejects(lab.inspectBackupFile(token,{kind:'gangi',data:gangi}),/forbidden/);
    }
   }
   assert.equal(await request('familyOwner/backupIndexCore',null),403);
   assert.deepEqual(await lab.inspectBackupFile(tokens[0],{kind:'full',data:full}),inspectFullBackup(full));
   assert.deepEqual(await lab.inspectBackupFile(tokens[0],{kind:'gangi',data:gangi}),inspectGangBackup(gangi));
  });
  await t.test('invalid stage cannot replace data; concurrent revisions exactly one winner',async()=>{
   await assert.rejects(stageBackupCore({rows:rows.slice(1),expectedRevision:1}),/backup-schema-review/);
   assert.equal((await lab.readBackupCore(tokens[0])).index.revision,1);
   const options=[[],pair(21,'przed_przywracaniem',true)];
   const results=await Promise.allSettled(options.map(rows=>stageBackupCore({rows,expectedRevision:1})));
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const stored=(await db.doc('labBackupSource/current').get()).data(),p=projectBackupCore(stored.rows);
   assert.deepEqual(await lab.readBackupCore(tokens[0]),{index:{revision:2,entries:p.index,cleanupCandidates:p.cleanupCandidates}});
   await assert.rejects(lab.readBackupCore(tokens[0],{id:id(20)}),/projection-unavailable/);
  });
  await t.test('missing or stale content, unindexed IDs and revoked owner fail closed',async()=>{
   await stageBackupCore({rows:pair(21,'przed_przywracaniem',true),expectedRevision:2});
   await db.doc('labBackupContent/'+id(21)).update({revision:99});
   await assert.rejects(lab.readBackupCore(tokens[0],{id:id(21)}),/projection-unavailable/);
   await assert.rejects(lab.readBackupCore(tokens[0],{id:id(20)}),/projection-unavailable/);
   await member(actors[0]).update({active:false});
   await assert.rejects(lab.readBackupCore(tokens[0]),/forbidden/);
   await assert.rejects(lab.inspectBackupFile(tokens[0],{kind:'full',data:full}),/forbidden/);
   assert.equal(await request('familyOwner/backupIndexCore',tokens[0]),403);
  });
 }finally{await lab.close();}
});

test('SECURE DATA cross-domain audit: consistent fail-closed membership',async t=>{
 const lab=createAuthLab(),{db,auth,member,account}=lab.fixture;
 const uid='audit-guard-owner',valid={active:true,role:'admin',version:1,nick:'audit owner',revoked:false};
 try{
  await member(uid).set(valid);
  const token=await exchange(await auth.createCustomToken(uid,{familyVersion:1}));
  await db.doc('labShared/audit-guard-demo').set({synthetic:true});
  await db.doc('familyStaff/deviceLogsCore').set({revision:1,diagnostics:null});
  await db.doc('familyOwner/backupIndexCore').set({revision:1,entries:[],cleanupCandidates:[]});
  await t.test('consistent valid actor can read and authorize',async()=>{
   assert.equal(await request('labShared/audit-guard-demo',token),200);
   assert.deepEqual(await lab.authorize(token),{uid,role:'admin'});
   assert.equal((await lab.sessionProfile(token)).uid,uid);
   assert.equal(await request('familyStaff/deviceLogsCore',token),200);
   assert.equal(await request('familyOwner/backupIndexCore',token),200);
   assert.deepEqual(await lab.readDiagnosticCore(token),{revision:1,diagnostics:null});
   assert.equal((await lab.readBackupCore(token)).index.revision,1);
  });
  await t.test('contradictory revoked and malformed roles denied at rules and server boundary',async()=>{
   for(const patch of [{revoked:true},{revoked:null},{revoked:'false'},{role:'unknown'},{role:null},{active:false}]){
    await member(uid).set({...valid,...patch});
    for(const path of ['labShared/audit-guard-demo','familyStaff/deviceLogsCore','familyOwner/backupIndexCore'])assert.equal(await request(path,token),403);
    for(const run of [()=>lab.authorize(token),()=>lab.sessionProfile(token),()=>lab.readCollectionCore(token),()=>lab.readExchangeCore(token),()=>lab.readBattleCore(token),()=>lab.readDiagnosticCore(token),()=>lab.readBackupCore(token),()=>lab.invalidateSessions(token)])await assert.rejects(run(),/forbidden/);
    assert.deepEqual((await member(uid).get()).data(),{...valid,...patch});
   }
   await member(uid).set({...valid,version:0});
   const zero=await exchange(await auth.createCustomToken(uid,{familyVersion:0}));
   await assert.rejects(lab.authorize(zero),/forbidden/);
   assert.equal(await request('labShared/audit-guard-demo',zero),403);
   await member(uid).set(valid);
  });
  await t.test('login cannot issue token from contradictory or malformed membership',async()=>{
   const invite=await lab.invite(token,'Audit Guard Demo');
   const pw='synthetic audit guard password 2026';
   await lab.activate('Audit Guard Demo',invite.code,pw);
   const before=(await member(invite.uid).get()).data();
   for(const patch of [{revoked:true},{revoked:null},{role:'unknown'},{version:0}]){
    await member(invite.uid).set({...before,...patch});
    const old=(await account(invite.uid).get()).data();
    await assert.rejects(lab.login('Audit Guard Demo',pw),/login-denied/);
    assert.deepEqual((await account(invite.uid).get()).data(),old);
   }
   await member(invite.uid).set(before);
   const restored=await exchange(await lab.login('Audit Guard Demo',pw));
   assert.equal((await lab.sessionProfile(restored)).uid,invite.uid);
  });
 }finally{await lab.close();}
});

test('SECURE CORE 1.0 canonical source, coherent transactions and scoped views',async t=>{
 const {prepareCore,reconstructCore,DOMAINS,planCoreCommit}=await import('./secure-core.mjs');
 const {Timestamp}=await import('firebase-admin/firestore');
 const stamp=new Timestamp(1760000000,123456000);
 const main={czlonkowie:[{id:1,nazwa:'Core Demo',krag:2,kragEvent:3},{id:'b',nazwa:'Other Demo'}],
  talie:[{id:'d',numer:1,nazwa:'Deck',karty:[{nazwa:'Card',typ:'złota'}]}],posiadane:{'1_d_Card':true,'b_d_Card':false},duplikaty:{'1_d_Card':true},
  aktywnaWymiana:{idRozpiski:'core-round',wersjaRozpiski:1,data:'2026-12-01',typWymiany:'złote',wymiany:[{od:'Core Demo',do:'Other Demo',karta:'Card',talia:'Deck'}],potwierdzone:{'Core Demo':false},potwierdzoneTs:{'Core Demo':stamp},logiPotwierdzen:{x:{typ:'demo',kto:'private core actor',nick:'Core Demo',czas:stamp}}},
  walki:[{id:'battle',gracze:[{nazwa:'Former Demo',obrazenia:0,bylNaWalce:'U'}]}],archiwumWalk:[{sezon:'old',walki:[]}],walkiAliasy:{former:{id:99,nazwa:'Former Demo'}},_rev:{talie:0}};
 const event={talieEvent:[{id:'e',numer:1,nazwa:'Event',karty:[{nazwa:'Event card',typ:'diamentowa'}]}],posiadaneEvent:{'1_e_Event card':true},duplikatyEvent:{},eventEpoch:'core-epoch',_rev:{talieEvent:3}};
 const historyDoc={historia:JSON.stringify([{id:12,data:'2026-11-01',typWymiany:'event',wymiany:[],zamknietaPrzez:'private core closer'}])};
 const data={main,event,historyDoc,bindings:[{uid:'core-data-member',legacyId:1,accountNick:'core demo'}]};
 const copy=()=>({...data,main:{...main},event:{...event},bindings:data.bindings.map(x=>({...x}))});
 const lab=createAuthLab(),{db,auth,member,stageSecureCore}=lab.fixture;
 const ctl=db.doc('labSecureCoreControl/current');
 const sources=async()=>Object.fromEntries(await Promise.all(DOMAINS.map(async d=>[d,(await db.doc('labSecureCoreSource/'+d).get()).data().value])));
 try{
  await t.test('lossless split/reconstruction of reviewed source and absence distinctions',()=>{
   const p=prepareCore(data);
   assert.deepEqual(reconstructCore(p.sources),data);
   assert.equal(p.views.roundAudit.audit.potwierdzoneTs['Core Demo'].nanoseconds,123456000);
   assert.ok(!JSON.stringify(p.views.round).includes('private core actor'));
   assert.ok(!Object.hasOwn(p.views.collections,'_rev'));
   const absent={...data,event:null,historyDoc:null,main:{czlonkowie:main.czlonkowie,talie:main.talie,posiadane:main.posiadane,duplikaty:main.duplikaty}};
   assert.deepEqual(reconstructCore(prepareCore(absent).sources),absent);
   assert.equal(prepareCore(absent).views.round.present,false);
   assert.equal(prepareCore({...absent,main:{...absent.main,aktywnaWymiana:null}}).views.round.present,true);
   assert.equal(prepareCore(absent).views.event.present,false);
   assert.throws(()=>prepareCore({...data,main:{...main,_rev:{talie:-1}}}),/core-schema-review/);
   assert.throws(()=>prepareCore({...data,bindings:[{...data.bindings[0],uid:'bad/path'}]}),/invalid-roster-link/);
  });
  const actors=['core-data-admin','core-data-deputy','core-data-member'],tokens=[];
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:i===2?'core demo':'core '+role,revoked:false});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  await t.test('uninitialized or aborted bootstrap cannot create partial core',async()=>{
   await assert.rejects(lab.readSecureCore(tokens[2]),/core-unavailable/);
   await assert.rejects(stageSecureCore({data,expectedRevision:0,abort:true}),/fixture-abort/);
   assert.equal((await ctl.get()).exists,false);
   assert.equal((await db.doc('labSecureCoreSource/collections').get()).exists,false);
   await db.doc('labSecureCoreView/event').set({revision:99,value:{}});
   await assert.rejects(stageSecureCore({data,expectedRevision:0}));
   assert.equal((await ctl.get()).exists,false);
   assert.equal((await db.doc('labSecureCoreSource/collections').get()).exists,false);
   await db.doc('labSecureCoreView/event').delete();
  });
  await t.test('one bootstrap commits every source and view and preserves exact source',async()=>{
   const result=await stageSecureCore({data,expectedRevision:0});
   assert.deepEqual(result,{revision:1,changed:19});
   assert.deepEqual(reconstructCore(await sources()),data);
   const p=prepareCore(data),out=await lab.readSecureCore(tokens[2]);
   assert.deepEqual(out,{revision:1,views:Object.fromEntries(['collections','event','round','history','battles'].map(k=>[k,p.views[k]]))});
   assert.deepEqual((await ctl.get()).data().versions,Object.fromEntries(DOMAINS.map(d=>[d,1])));
  });
  await t.test('role scoped server read, private documents inaccessible directly even to owner',async()=>{
   for(const [i,token] of tokens.entries()){
    for(const path of ['labSecureCoreControl/current','labSecureCoreSource/round','labSecureCoreSource/bindings','labSecureCoreView/collections','labSecureCoreView/roundAudit']){
     assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
    }
    assert.equal((await lab.readSecureCore(token,{views:['archive']})).revision,1);
    if(i===2)await assert.rejects(lab.readSecureCore(token,{views:['aliases']}),/forbidden/);
    else assert.deepEqual((await lab.readSecureCore(token,{views:['aliases']})).views.aliases,{walkiAliasy:main.walkiAliasy});
    if(i!==0)await assert.rejects(lab.readSecureCore(token,{views:['collections','roundAudit']}),/forbidden/);
   }
   assert.deepEqual((await lab.readSecureCore(tokens[0],{views:['roundAudit','historyAudit']})).views, {roundAudit:prepareCore(data).views.roundAudit,historyAudit:prepareCore(data).views.historyAudit});
   for(const views of [[],['collections','collections'],['bindings'],['__proto__'],['metadata']])await assert.rejects(lab.readSecureCore(tokens[0],{views}),/invalid-command/);
   await assert.rejects(lab.readSecureCore('invalid-token'),/unauthenticated/);
  });
  await t.test('no-op costs zero writes and unrelated documents keep their revisions',async()=>{
   assert.deepEqual(await stageSecureCore({data,expectedRevision:1}),{revision:1,changed:0});
   const next=copy();next.main.walki=[...main.walki,{id:'next',gracze:[]}];
   assert.deepEqual(await stageSecureCore({data:next,expectedRevision:1}),{revision:2,changed:3});
   const m=(await ctl.get()).data();
   assert.equal(m.versions.battles,2);assert.equal(m.versions.collections,1);assert.equal(m.versions.round,1);
   assert.deepEqual(reconstructCore(await sources()),next);
  });
  await t.test('stale concurrent full snapshots one winner, no lost cross-domain change',async()=>{
   const base=reconstructCore(await sources()),a={...base,main:{...base.main,posiadane:{...base.main.posiadane,'b_d_Card':true}}};
   const z={...base,main:{...base.main,walki:[...base.main.walki,{id:'race',gracze:[]}]}};
   const results=await Promise.allSettled([stageSecureCore({data:a,expectedRevision:2}),stageSecureCore({data:z,expectedRevision:2})]);
   assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal(results.filter(x=>x.status==='rejected'&&/stale-projection/.test(x.reason.message)).length,1);
   const current=reconstructCore(await sources());
   assert.deepEqual(current,results[0].status==='fulfilled'?a:z);
   // Explicit rebase of losing operation on latest canonical snapshot; no stale overwrite.
   const rebased={...current,main:{...current.main,posiadane:a.main.posiadane,walki:z.main.walki}};
   assert.equal((await stageSecureCore({data:rebased,expectedRevision:3})).revision,4);
   assert.deepEqual(reconstructCore(await sources()),rebased);
  });
  await t.test('coupled event reset shaped fixture changes roster/event together; failures leave all data intact',async()=>{
   const base=reconstructCore(await sources()),next={...base,main:{...base.main,czlonkowie:base.main.czlonkowie.map(c=>Object.hasOwn(c,'kragEvent')?{...c,kragEvent:1}:c)},event:{...base.event,eventEpoch:'next-epoch',posiadaneEvent:{},duplikatyEvent:{},talieEvent:base.event.talieEvent.map(d=>({...d,nazwa:'',karty:[]}))}};
   const bad={...next,event:{...next.event,posiadaneEvent:{orphan:true}}};
   await assert.rejects(stageSecureCore({data:bad,expectedRevision:4}),/orphan-card-key/);
   await assert.rejects(stageSecureCore({data:{...next,bindings:[{...data.bindings[0],uid:'missing-core-account'}]},expectedRevision:4}),/invalid-roster-link/);
   await assert.rejects(stageSecureCore({data:next,expectedRevision:4,abort:true}),/fixture-abort/);
   assert.deepEqual(reconstructCore(await sources()),base);
   assert.equal((await ctl.get()).data().revision,4);
   assert.deepEqual(await stageSecureCore({data:next,expectedRevision:4}),{revision:5,changed:5});
   const out=await lab.readSecureCore(tokens[2],{views:['collections','event']});
   assert.equal(out.views.collections.czlonkowie[0].kragEvent,1);
   assert.equal(out.views.collections.czlonkowie[0].krag,2);assert.equal(out.views.event.eventEpoch,'next-epoch');
   assert.deepEqual(reconstructCore(await sources()),next);
  });
  await t.test('missing/mixed view revision and malformed manifest fail closed; no automatic repair',async()=>{
   const base=reconstructCore(await sources());
   await db.doc('labSecureCoreView/event').update({revision:99});
   await assert.rejects(lab.readSecureCore(tokens[2]),/core-unavailable/);
   await assert.rejects(stageSecureCore({data:base,expectedRevision:5}),/core-unavailable/);
   assert.equal((await ctl.get()).data().revision,5);
   const m=(await ctl.get()).data();
   await db.doc('labSecureCoreView/event').set({revision:m.versions.event,value:prepareCore(base).views.event});
   await db.doc('labSecureCoreView/event').delete();
   await assert.rejects(lab.readSecureCore(tokens[2]),/core-unavailable/);
   await db.doc('labSecureCoreView/event').set({revision:m.versions.event,value:prepareCore(base).views.event});
   await ctl.update({'versions.event':999});
   await assert.rejects(lab.readSecureCore(tokens[2]),/core-unavailable/);
   await ctl.set(m);
  });
  await t.test('secure app sections expose only selected read models and explicit own binding',async()=>{
   for(const [i,token] of tokens.entries()){
    const out=await lab.readSecureApp(token);
    assert.deepEqual(Object.keys(out.views).sort(),['collections','event']);
    assert.equal(out.profile.uid,actors[i]);assert.equal(out.profile.role,['admin','deputy','member'][i]);assert.equal(out.profile.membershipVersion,1);
    assert.equal(out.profile.selfLegacyId,i===2?1:null);
    const round=await lab.readSecureApp(token,{section:'round'});
    assert.deepEqual(Object.keys(round.views).sort(),['collections','event','history','round']);
    assert.ok(!JSON.stringify(round).includes('private core actor'));assert.ok(!JSON.stringify(round).includes('private core closer'));
    const battles=await lab.readSecureApp(token,{section:'battles'});
    assert.deepEqual(Object.keys(battles.views).sort(),['archive','battles','collections','event']);
    assert.ok(!Object.hasOwn(battles.views,'aliases'));
    if(i===2)await assert.rejects(lab.readSecureApp(token,{section:'report'}),/forbidden/);
    else assert.deepEqual(Object.keys((await lab.readSecureApp(token,{section:'report'})).views).sort(),['battles','collections','event']);
    if(i===0){const audit=await lab.readSecureStaff(token,{section:'audit'});assert.deepEqual(Object.keys(audit.views).sort(),['historyAudit','roundAudit']);assert.ok(JSON.stringify(audit).includes('private core actor'));assert.ok(JSON.stringify(audit).includes('private core closer'));}
    else await assert.rejects(lab.readSecureStaff(token,{section:'audit'}),/forbidden/);
    for(const section of ['aliases','roundAudit','historyAudit','bindings','__proto__',null])await assert.rejects(lab.readSecureApp(token,{section}),/invalid-command/);
   }
  });
  await t.test('revocation and version change deny all selected reads without mutating source',async()=>{
   const base=reconstructCore(await sources());
   await member(actors[1]).update({version:2});
   await member(actors[2]).update({active:false,revoked:true});
   await assert.rejects(lab.readSecureCore(tokens[1]),/forbidden/);
   await assert.rejects(lab.readSecureCore(tokens[2]),/forbidden/);
   assert.deepEqual(reconstructCore(await sources()),base);
  });
 }finally{await lab.close();}
});

test('SECURE COMMANDS 1.0 canonical confirmation and card writes',async t=>{
 const lab=createAuthLab(),{db,auth,member,stageSecureCore}=lab.fixture;
 const ctl=db.doc('labSecureCoreControl/current');
 const actors=['cmd-owner','cmd-deputy','cmd-member'],tokens=[];
 const roster=[{id:1,nazwa:'Command Member'},{id:2,nazwa:'Command Receiver'},{id:3,nazwa:'Command Deputy'}];
 const main={czlonkowie:roster,talie:[{id:'d',numer:1,nazwa:'Deck',karty:[{nazwa:'Gold',typ:'złota'},{nazwa:'Other',typ:'złota'}]}],posiadane:{'1_d_Gold':true,'3_d_Other':true},duplikaty:{'1_d_Gold':true,'3_d_Other':true},aktywnaWymiana:{idRozpiski:'command-round',wersjaRozpiski:1,data:'2026-12-01',typWymiany:'złote',wymiany:[{od:'Command Member',do:'Command Receiver',talia:'Deck',karta:'Gold'},{od:'Command Deputy',do:'Command Receiver',talia:'Deck',karta:'Other'}],potwierdzone:{}},walki:[{id:'keep',gracze:[]}]};
 const event={talieEvent:[{id:'e',numer:1,nazwa:'Event',karty:[{nazwa:'Diamond',typ:'diamentowa'}]}],posiadaneEvent:{'1_e_Diamond':true},duplikatyEvent:{},eventEpoch:'command-epoch'};
 const data={main,event,historyDoc:null,bindings:[{uid:actors[1],legacyId:3,accountNick:'command deputy'},{uid:actors[2],legacyId:1,accountNick:'command member'}]};
 const revision=async()=>((await ctl.get()).data()).revision;
 const views=()=>lab.readSecureCore(tokens[0],{views:['collections','event','round','roundAudit','battles']});
 const command=(token,input)=>lab.commandSecureCore(token,input);
 const id=n=>'command-request-'+String(n).padStart(4,'0');
 let base;
 const confirm=(n,rev,memberId=1,value=true,extra={})=>({type:'confirm',requestId:id(n),expectedRevision:rev,roundId:'command-round',roundVersion:1,memberId,value,eventEpoch:null,...extra});
 const card=(n,rev,extra={})=>({type:'card',requestId:id(n),expectedRevision:rev,collection:'main',memberId:2,deckId:'d',cardName:'Gold',field:'owned',value:true,eventEpoch:null,...extra});
 const count=async(name)=>(await db.collection(name).get()).size;
 try{
  for(const [i,role] of ['admin','deputy','member'].entries()){
   await member(actors[i]).set({active:true,role,version:1,nick:['command owner','command deputy','command member'][i],revoked:false});
   tokens.push(await exchange(await auth.createCustomToken(actors[i],{familyVersion:1})));
  }
  base=(await stageSecureCore({data,expectedRevision:(await ctl.get()).data()?.revision??0})).revision;
  await t.test('reject wrong identity, unknown payload, stale snapshot and direct writes',async()=>{
   await assert.rejects(command(tokens[2],confirm(1,base,3)),/forbidden/);
   await assert.rejects(command(tokens[2],card(2,base)),/forbidden/);
   await assert.rejects(command(tokens[0],{...confirm(3,base),kto:'fake'}),/invalid-command/);
   await assert.rejects(command(tokens[2],confirm(4,base,1,true,{roundVersion:0})),/stale-round/);
   await assert.rejects(command(tokens[2],confirm(5,base-1)),/stale-core/);
   assert.equal(await revision(),base);
   for(const token of tokens)for(const path of ['labSecureCoreSource/round','labSecureCoreView/round','labCoreCommandLedger/demo','labCoreCommandAudit/demo','labCoreBackupIntents/demo']){
    assert.equal(await request(path,token),403);assert.equal(await request(path,token,'PATCH'),403);
   }
  });
  const outcome=(token,input)=>lab.inspectSecureCommand(token,input);
  const counters=async()=>[await count('labCoreCommandLedger'),await count('labCoreCommandAudit'),await count('labCoreBackupIntents')];
  await t.test('outcome read validates identity and input; missing ledger is unknown and read-only',async()=>{
   const before=await views(),n=await counters(),input=confirm(101,base);
   assert.deepEqual(await outcome(tokens[2],input),{status:'unknown'});
   await assert.rejects(outcome('not-a-token',input),/unauthenticated/);
   await assert.rejects(outcome(tokens[2],{...input,actorUid:actors[0]}),/invalid-command/);
   assert.deepEqual(await counters(),n);
   assert.deepEqual(await views(),before);
  });
  let first;
  await t.test('self confirmation atomically records recipient ownership, audit, intent and retry',async()=>{
   const before=[await count('labCoreCommandAudit'),await count('labCoreBackupIntents'),await count('labCoreCommandLedger')];
   first=confirm(6,base);
   const result=await command(tokens[2],first);
   assert.deepEqual(result,{status:'committed',revision:base+1,replayed:false});
   const v=(await views()).views;
   assert.equal(v.round.active.potwierdzone['Command Member'],true);
   assert.equal(v.collections.posiadane['2_d_Gold'],true);
   assert.equal(v.collections.duplikaty['1_d_Gold'],true);
   assert.deepEqual(v.battles.walki,main.walki);
   assert.ok(Object.values(v.roundAudit.audit.logiPotwierdzen).some(x=>x.kto==='command member'&&x.po===true));
   assert.deepEqual(await command(tokens[2],first),{...result,replayed:true});
   assert.deepEqual([await count('labCoreCommandAudit'),await count('labCoreBackupIntents'),await count('labCoreCommandLedger')],before.map(x=>x+1));
   await assert.rejects(command(tokens[2],{...first,value:false}),/command-conflict/);
  });
  await t.test('inspect exact committed intent without replay or exposing another actor ledger',async()=>{
   const before=await views(),n=await counters();
   assert.deepEqual(await outcome(tokens[2],first),{status:'committed',revision:base+1});
   for(const token of tokens.slice(0,2))assert.deepEqual(await outcome(token,first),{status:'unknown'});
   await assert.rejects(outcome(tokens[2],{...first,value:false}),/command-conflict/);
   await assert.rejects(outcome(tokens[2],{...first,expectedRevision:base+1}),/command-conflict/);
   assert.deepEqual(await counters(),n);
   assert.deepEqual(await views(),before);
  });
  await t.test('concurrent outcome read may be unknown; no-op ledger resolves lost response without writing again',async()=>{
   const r=await revision(),input=confirm(102,r),n=await counters(),before=await views();
   const [observed]=await Promise.all([outcome(tokens[2],input),command(tokens[2],input)]);
   assert.ok(['unknown','unchanged'].includes(observed.status));
   if(observed.status==='unchanged')assert.deepEqual(observed,{status:'unchanged',revision:r});
   assert.deepEqual(await outcome(tokens[2],input),{status:'unchanged',revision:r});
   assert.deepEqual(await counters(),[n[0]+1,n[1],n[2]]);
   assert.deepEqual(await views(),before);
  });
  await t.test('undo preserves received cards; delayed replay cannot re-confirm',async()=>{
   const rev=await revision(),result=await command(tokens[2],confirm(7,rev,1,false));
   assert.equal(result.status,'committed');
   assert.equal((await views()).views.round.active.potwierdzone['Command Member'],false);
   assert.equal((await views()).views.collections.posiadane['2_d_Gold'],true);
   assert.equal((await command(tokens[2],first)).replayed,true);
   assert.equal((await views()).views.round.active.potwierdzone['Command Member'],false);
   const n=await count('labCoreCommandAudit'),r=await revision();
   assert.deepEqual(await command(tokens[2],confirm(8,r,1,false)),{status:'unchanged',revision:r,replayed:false});
   assert.equal(await count('labCoreCommandAudit'),n);
  });
  await t.test('historical outcome stays committed after undo and does not reconfirm',async()=>{
   const before=await views(),n=await counters();
   assert.equal(before.views.round.active.potwierdzone['Command Member'],false);
   assert.deepEqual(await outcome(tokens[2],first),{status:'committed',revision:base+1});
   assert.deepEqual(await views(),before);
   assert.deepEqual(await counters(),n);
  });
  await t.test('simultaneous commands reject stale revision, explicit rebase retains both',async()=>{
   const r=await revision(),inputs=[confirm(9,r,1,true),confirm(10,r,3,true)];
   const result=await Promise.allSettled([command(tokens[2],inputs[0]),command(tokens[1],inputs[1])]);
   assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
   const lost=result.findIndex(x=>x.status==='rejected');
   assert.match(result[lost].reason.message,/stale-core/);
   await command(lost===0?tokens[2]:tokens[1],{...inputs[lost],expectedRevision:await revision()});
   const v=(await views()).views;
   assert.equal(v.round.active.potwierdzone['Command Member'],true);assert.equal(v.round.active.potwierdzone['Command Deputy'],true);
   assert.equal(v.collections.posiadane['2_d_Gold'],true);assert.equal(v.collections.posiadane['2_d_Other'],true);
  });
  await t.test('staff card edits validate target and atomically maintain duplicate invariant',async()=>{
   let r=await revision();
   await assert.rejects(command(tokens[1],card(11,r,{cardName:'Missing'})),/unknown-card/);
   await assert.rejects(command(tokens[1],card(12,r,{memberId:3,field:'duplicate',value:true})),/duplicate-without-card/);
   await command(tokens[1],card(13,r,{field:'duplicate'}));r=await revision();
   await command(tokens[0],card(14,r,{value:null}));
   let v=(await views()).views;
   assert.equal(Object.hasOwn(v.collections.posiadane,'2_d_Gold'),false);
   assert.equal(Object.hasOwn(v.collections.duplikaty,'2_d_Gold'),false);
   await command(tokens[1],card(15,await revision(),{value:false}));
   v=(await views()).views;assert.equal(v.collections.posiadane['2_d_Gold'],false);
   assert.equal(v.collections.posiadane['2_d_Other'],true);
  });
  await t.test('event epoch fence and atomic event confirmation; no ordinary card change',async()=>{
   let r=await revision();
   await assert.rejects(command(tokens[1],card(16,r,{collection:'event',deckId:'e',cardName:'Diamond',eventEpoch:'old'})),/stale-event/);
   await command(tokens[1],card(17,r,{collection:'event',deckId:'e',cardName:'Diamond',eventEpoch:'command-epoch'}));
   const {reconstructCore,DOMAINS}=await import('./secure-core.mjs');
   const sources=Object.fromEntries(await Promise.all(DOMAINS.map(async d=>[d,(await db.doc('labSecureCoreSource/'+d).get()).data().value])));
   const current=reconstructCore(sources),next={...current,main:{...current.main,aktywnaWymiana:{idRozpiski:'event-round',wersjaRozpiski:2,data:'2026-12-02',typWymiany:'event',wymiany:[{od:'Command Member',do:'Command Deputy',talia:'Event',karta:'Diamond'}],potwierdzone:{}}}};
   r=(await stageSecureCore({data:next,expectedRevision:await revision()})).revision;
   const opts={roundId:'event-round',roundVersion:2,eventEpoch:'command-epoch'};
   await assert.rejects(command(tokens[2],confirm(18,r,1,true,{...opts,eventEpoch:'old'})),/stale-event/);
   const before=(await views()).views.collections;
   await command(tokens[2],confirm(19,r,1,true,opts));
   const v=(await views()).views;assert.equal(v.event.posiadaneEvent['3_e_Diamond'],true);assert.deepEqual(v.collections,before);
  });
  await t.test('server admission validates full command before reserving; private slot denied to all clients',async()=>{
   const r=await revision(),before=await views(),n=await counters();
   const bad=card(201,r,{cardName:'Missing'});
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[2],bad),/forbidden/);
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],bad),/unknown-card/);
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],card(202,r-1)),/stale-core/);
   await assert.rejects(async()=>lab.reserveSecureAdmission('invalid-token',card(203,r)),/unauthenticated/);
   assert.deepEqual(await lab.readSecureAdmission(tokens[0]),{status:'empty'});
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(tokens[0],card(204,r)),/admission-required/);
   for(const token of tokens){
    assert.equal(await request('labCoreCommandAdmission/demo',token),403);
    assert.equal(await request('labCoreCommandAdmission/demo',token,'PATCH'),403);
   }
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),n);
  });
  let admitted;
  await t.test('two devices race for one server slot; lost local ID recovers exact intent without executing',async()=>{
   const r=await revision(),before=await views(),n=await counters();
   const intents=[card(205,r,{value:true}),card(206,r,{value:true})];
   const attempts=await Promise.allSettled(intents.map(input=>lab.reserveSecureAdmission(tokens[0],input)));
   assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
   const i=attempts.findIndex(x=>x.status==='fulfilled');
   admitted=intents[i];assert.match(attempts[1-i].reason.message,/pending-exists/);
   const slots=await db.collection('labCoreCommandAdmission').get();assert.equal(slots.size,1);
   for(const token of tokens){assert.equal(await request(slots.docs[0].ref.path,token),403);assert.equal(await request(slots.docs[0].ref.path,token,'PATCH'),403);}
   assert.deepEqual(await lab.readSecureAdmission(tokens[0]),{status:'unknown',input:admitted});
   assert.deepEqual(await lab.readSecureAdmission(tokens[1]),{status:'empty'});
   assert.deepEqual(await lab.reserveSecureAdmission(tokens[0],admitted),{status:'reserved',requestId:admitted.requestId});
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],{...admitted,value:!admitted.value}),/pending-exists/);
   await assert.rejects(async()=>command(tokens[0],admitted),/pending-exists/);
   await assert.rejects(async()=>lab.acknowledgeSecureAdmission(tokens[0],admitted),/outcome-unresolved/);
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),n);
  });
  await t.test('admitted execution replays exact historical result, explicit terminal acknowledgment releases slot only',async()=>{
   const n=await counters();
   const result=await lab.commandAdmittedSecureCore(tokens[0],admitted);
   assert.equal(result.status,'committed');
   const before=await views(),after=await counters();
   assert.equal(after[0],n[0]+1);
   assert.deepEqual(await lab.readSecureAdmission(tokens[0]),{status:result.status,revision:result.revision,input:admitted});
   assert.deepEqual(await lab.commandAdmittedSecureCore(tokens[0],admitted),{...result,replayed:true});
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],card(207,await revision())),/pending-exists/);
   await assert.rejects(async()=>lab.acknowledgeSecureAdmission(tokens[0],{...admitted,value:!admitted.value}),/pending-exists/);
   assert.deepEqual(await lab.acknowledgeSecureAdmission(tokens[0],admitted),{status:result.status,revision:result.revision});
   assert.deepEqual(await lab.readSecureAdmission(tokens[0]),{status:'empty'});
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(tokens[0],admitted),/admission-required/);
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],admitted),/command-already-recorded/);
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),after);
   const noop=card(212,await revision(),{value:true});
   await lab.reserveSecureAdmission(tokens[0],noop);
   const unchanged=await lab.commandAdmittedSecureCore(tokens[0],noop);
   assert.deepEqual(unchanged,{status:'unchanged',revision:noop.expectedRevision,replayed:false});
   assert.deepEqual(await lab.acknowledgeSecureAdmission(tokens[0],noop),{status:'unchanged',revision:noop.expectedRevision});
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),[after[0]+1,after[1],after[2]]);
  });
  await t.test('terminal fence cancels before execution and survives release and delayed reserve',async()=>{
   const r=await revision(),input=card(301,r,{value:false}),before=await views(),n=await counters();
   await lab.reserveSecureAdmission(tokens[0],input);
   assert.deepEqual(await lab.cancelSecureAdmission(tokens[0],input),{status:'cancelled'});
   assert.deepEqual(await lab.inspectSecureCommand(tokens[0],input),{status:'cancelled'});
   assert.deepEqual(await lab.cancelSecureAdmission(tokens[0],input),{status:'cancelled'});
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(tokens[0],input),/command-cancelled/);
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],input),/command-cancelled/);
   assert.deepEqual(await lab.acknowledgeSecureAdmission(tokens[0],input),{status:'cancelled'});
   assert.deepEqual(await lab.acknowledgeSecureAdmission(tokens[0],input),{status:'cancelled'});
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],input),/command-cancelled/);
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],{...input,value:true}),/command-conflict/);
   await assert.rejects(async()=>command(tokens[0],input),/command-cancelled/);
   const delayed=card(302,r,{value:false});
   assert.deepEqual(await lab.cancelSecureAdmission(tokens[0],delayed),{status:'cancelled'});
   await assert.rejects(async()=>lab.reserveSecureAdmission(tokens[0],delayed),/command-cancelled/);
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),[n[0]+2,n[1],n[2]]);
  });
  await t.test('execution wins before cancellation; lost release retry preserves newer slot',async()=>{
   const r=await revision(),input=card(303,r,{value:false}),n=await counters();
   await lab.reserveSecureAdmission(tokens[0],input);
   const result=await lab.commandAdmittedSecureCore(tokens[0],input);
   assert.deepEqual(result,{status:'committed',revision:r+1,replayed:false});
   const before=await views();
   assert.deepEqual(await lab.cancelSecureAdmission(tokens[0],input),{status:'committed',revision:r+1});
   await lab.acknowledgeSecureAdmission(tokens[0],input);
   const next=card(304,r+1,{value:true});
   await lab.reserveSecureAdmission(tokens[0],next);
   assert.deepEqual(await lab.acknowledgeSecureAdmission(tokens[0],input),{status:'committed',revision:r+1});
   assert.deepEqual(await lab.readSecureAdmission(tokens[0]),{status:'unknown',input:next});
   await lab.cancelSecureAdmission(tokens[0],next);
   await lab.acknowledgeSecureAdmission(tokens[0],next);
   assert.deepEqual(await views(),before);
   assert.deepEqual(await counters(),[n[0]+2,n[1]+1,n[2]]);
  });
  await t.test('concurrent cancellation and execution have exactly one authoritative outcome',async()=>{
   const r=await revision(),input=card(305,r,{value:true}),n=await counters(),before=await views();
   await lab.reserveSecureAdmission(tokens[0],input);
   const [execution,cancellation]=await Promise.allSettled([lab.commandAdmittedSecureCore(tokens[0],input),lab.cancelSecureAdmission(tokens[0],input)]);
   assert.equal(cancellation.status,'fulfilled');
   const out=await lab.inspectSecureCommand(tokens[0],input);
   assert.deepEqual(cancellation.value,out);
   if(out.status==='cancelled'){
    assert.equal(execution.status,'rejected');assert.match(execution.reason.message,/command-cancelled/);
    assert.deepEqual(await views(),before);assert.deepEqual(await counters(),[n[0]+1,n[1],n[2]]);
   }else{
    assert.equal(out.status,'committed');assert.equal(execution.status,'fulfilled');
    assert.equal(await revision(),r+1);assert.deepEqual(await counters(),[n[0]+1,n[1]+1,n[2]]);
   }
   await lab.acknowledgeSecureAdmission(tokens[0],input);
   if(out.status==='cancelled'){
    const restore=card(307,await revision(),{value:true});
    await lab.reserveSecureAdmission(tokens[0],restore);
    await lab.commandAdmittedSecureCore(tokens[0],restore);
    await lab.acknowledgeSecureAdmission(tokens[0],restore);
   }
  });
  await t.test('changed scope can only recover minimal own status; cannot execute old intent',async()=>{
   const input=card(306,await revision(),{value:false}),before=await views(),n=await counters();
   const recover=(token,action,requestId=null)=>lab.recoverSecureAdmission(token,{action,requestId});
   await lab.reserveSecureAdmission(tokens[1],input);
   await member(actors[1]).update({version:2,role:'member'});
   const fresh=await exchange(await auth.createCustomToken(actors[1],{familyVersion:2}));
   await assert.rejects(async()=>recover(tokens[1],'inspect'),/forbidden/);
   assert.deepEqual(await recover(tokens[0],'inspect',input.requestId),{status:'unknown',requestId:input.requestId});
   assert.deepEqual(await recover(fresh,'inspect'),{status:'unknown',requestId:input.requestId});
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(fresh,input),/admission-quarantined/);
   await assert.rejects(async()=>recover(fresh,'acknowledge',input.requestId),/outcome-unresolved/);
   assert.deepEqual(await recover(fresh,'cancel',input.requestId),{status:'cancelled',requestId:input.requestId});
   assert.deepEqual(await recover(fresh,'acknowledge',input.requestId),{status:'cancelled',requestId:input.requestId});
   assert.deepEqual(await recover(fresh,'acknowledge',input.requestId),{status:'cancelled',requestId:input.requestId});
   await assert.rejects(async()=>lab.reserveSecureAdmission(fresh,input),/command-conflict/);
   await member(actors[1]).update({active:false,revoked:true});
   await assert.rejects(async()=>recover(fresh,'inspect',input.requestId),/forbidden/);
   await member(actors[1]).update({version:1,role:'deputy',active:true,revoked:false});
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),[n[0]+1,n[1],n[2]]);
  });
  await t.test('stale operation stays reserved; membership version change quarantines without revealing intent',async()=>{
   const r=await revision(),input=card(208,r,{value:true});
   await lab.reserveSecureAdmission(tokens[0],input);
   // Other actor may advance the global revision, but cannot take this UID's slot.
   await command(tokens[1],card(209,r,{value:false}));
   const before=await views(),n=await counters();
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(tokens[0],input),/stale-core/);
   await assert.rejects(async()=>lab.acknowledgeSecureAdmission(tokens[0],input),/outcome-unresolved/);
   assert.deepEqual(await lab.readSecureAdmission(tokens[0]),{status:'unknown',input});
   await member(actors[0]).update({version:2});
   await assert.rejects(async()=>lab.readSecureAdmission(tokens[0]),/forbidden/);
   const fresh=await exchange(await auth.createCustomToken(actors[0],{familyVersion:2}));
   assert.deepEqual(await lab.readSecureAdmission(fresh),{status:'quarantined'});
   await assert.rejects(async()=>lab.reserveSecureAdmission(fresh,card(210,await revision())),/admission-quarantined/);
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(fresh,input),/admission-quarantined/);
   await assert.rejects(async()=>lab.acknowledgeSecureAdmission(fresh,input),/admission-quarantined/);
   await assert.rejects(async()=>command(fresh,card(211,await revision())),/pending-exists/);
   await member(actors[0]).update({active:false,revoked:true});
   await assert.rejects(async()=>lab.readSecureAdmission(fresh),/forbidden/);
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(fresh,input),/forbidden/);
   await assert.rejects(async()=>lab.acknowledgeSecureAdmission(fresh,input),/forbidden/);
   // Restore test-only synthetic membership for existing regression subtests; not a real account operation.
   await member(actors[0]).update({version:1,active:true,revoked:false});
   assert.deepEqual(await views(),before);assert.deepEqual(await counters(),n);
  });
  await t.test('unresolvable recipient blocks whole transaction; revoked token cannot replay',async()=>{
   const {reconstructCore,DOMAINS}=await import('./secure-core.mjs');
   const sources=Object.fromEntries(await Promise.all(DOMAINS.map(async d=>[d,(await db.doc('labSecureCoreSource/'+d).get()).data().value])));
   const current=reconstructCore(sources),next={...current,main:{...current.main,aktywnaWymiana:{...main.aktywnaWymiana,idRozpiski:'bad-round',wymiany:[{...main.aktywnaWymiana.wymiany[0],do:'Unknown'}]}}};
   const r=(await stageSecureCore({data:next,expectedRevision:await revision()})).revision;
   const before=await views(),n=await count('labCoreCommandLedger');
   await assert.rejects(command(tokens[2],confirm(20,r,1,true,{roundId:'bad-round'})),/recipient-review/);
   assert.deepEqual(await views(),before);assert.equal(await count('labCoreCommandLedger'),n);
   await member(actors[2]).update({active:false,revoked:true,version:2});
   await assert.rejects(command(tokens[2],first),/forbidden/);
  });
  await t.test('revoked or changed session cannot inspect prior intent, even with new token',async()=>{
   const n=await counters(),before=await views();
   await assert.rejects(outcome(tokens[2],first),/forbidden/);
   const input=card(103,await revision(),{value:false});
   await command(tokens[1],input);
   assert.equal((await outcome(tokens[1],input)).status,'unchanged');
   await member(actors[1]).update({version:2});
   await assert.rejects(outcome(tokens[1],input),/forbidden/);
   const fresh=await exchange(await auth.createCustomToken(actors[1],{familyVersion:2}));
   await assert.rejects(outcome(fresh,input),/command-conflict/);
   assert.deepEqual(await counters(),[n[0]+1,n[1],n[2]]);
   assert.deepEqual(await views(),before);
  });
 }finally{await lab.close();}
});

test('LEDGER RETENTION 1.4 bounded admission generation, actual emulator',async t=>{
 const lab=createAuthLab(),{db,auth,member,stageSecureCore,provisionSecureFence}=lab.fixture;
 const {FENCE_RETAIN,makeFencedRequestId}=await import('./secure-commands.mjs');
 const ctl=db.doc('labSecureCoreControl/current');
 const owner={uid:'fence-owner',role:'admin',version:1,nick:'fence owner'};
 const sender={uid:'fence-member',role:'member',version:1,nick:'fence sender'};
 const roster=[{id:1,nazwa:'Fence Sender'},{id:2,nazwa:'Fence Receiver'}];
 const main={czlonkowie:roster,talie:[{id:'d',numer:1,nazwa:'Deck',karty:[{nazwa:'Gold',typ:'złota'}]}],posiadane:{'1_d_Gold':true,'2_d_Gold':true},duplikaty:{'1_d_Gold':true},aktywnaWymiana:{idRozpiski:'fence-main',wersjaRozpiski:1,data:'2026-12-01',typWymiany:'złote',wymiany:[{od:'Fence Sender',do:'Fence Receiver',talia:'Deck',karta:'Gold'}],potwierdzone:{}}};
 const event={talieEvent:[{id:'e',numer:1,nazwa:'Event',karty:[{nazwa:'Diamond',typ:'diamentowa'}]}],posiadaneEvent:{'1_e_Diamond':true},duplikatyEvent:{'1_e_Diamond':true},eventEpoch:'fence-epoch'};
 const data={main,event,historyDoc:null,bindings:[{uid:sender.uid,legacyId:1,accountNick:sender.nick}]};
 let token,memberToken,legacy,first,committed;
 const revision=async()=>((await ctl.get()).data()).revision;
 const views=()=>lab.readSecureCore(token,{views:['collections','event','round','roundAudit']});
 const card=async(value=true)=>({type:'card',requestId:'fence-legacy-placeholder',expectedRevision:await revision(),collection:'main',memberId:2,deckId:'d',cardName:'Gold',field:'owned',value,eventEpoch:null});
 const confirm=async(value,eventMode=false)=>({type:'confirm',requestId:'fence-confirm-placeholder',expectedRevision:await revision(),roundId:eventMode?'fence-event':'fence-main',roundVersion:eventMode?2:1,memberId:1,value,eventEpoch:eventMode?'fence-epoch':null});
 const intent=async(tok,actor,input,offer)=>{
  const o=offer??await lab.readSecureFence(tok);
  assert.equal(o.status,'ready');
  return {...input,requestId:makeFencedRequestId(o,actor,input)};
 };
 const count=async(name,uid=owner.uid)=>(await db.collection(name).where('actorUid','==',uid).get()).size;
 const recover=(tok,action,requestId=null)=>lab.recoverSecureAdmission(tok,{action,requestId});
 const submit=async(tok,input)=>{
  await lab.reserveSecureAdmission(tok,input);
  const out=await lab.commandAdmittedSecureCore(tok,input);
  await lab.acknowledgeSecureAdmission(tok,input);
  return out;
 };
 try{
  for(const a of [owner,sender])await member(a.uid).set({active:true,role:a.role,version:a.version,nick:a.nick,revoked:false});
  token=await exchange(await auth.createCustomToken(owner.uid,{familyVersion:1}));
  memberToken=await exchange(await auth.createCustomToken(sender.uid,{familyVersion:1}));
  await stageSecureCore({data,expectedRevision:(await ctl.get()).data()?.revision??0});
  await t.test('explicit one-way bootstrap; legacy records retained, private fence and old mutation route denied',async()=>{
   assert.deepEqual(await lab.readSecureFence(token),{status:'unprovisioned'});
   legacy=await card();
   assert.equal((await lab.commandSecureCore(token,legacy)).status,'unchanged');
   const offer=await provisionSecureFence(token);
   assert.equal(offer.status,'ready');assert.equal(offer.sequence,1);
   assert.deepEqual(await provisionSecureFence(token),offer);
   assert.deepEqual(await lab.readSecureFence(token),offer);
   const other=await provisionSecureFence(memberToken);
   assert.notEqual(other.namespace,offer.namespace);
   assert.equal((await lab.inspectSecureCommand(token,legacy)).status,'unchanged');
   await assert.rejects(async()=>lab.commandSecureCore(token,await card()),/fence-admission-required/);
   await assert.rejects(async()=>lab.reserveSecureAdmission(token,await card()),/fence-generation/);
   await assert.rejects(async()=>lab.cancelSecureAdmission(token,await card()),/fence-generation/);
   const good=await intent(token,owner,await card(false),offer);
   await assert.rejects(async()=>lab.reserveSecureAdmission(token,{...good,value:true}),/command-conflict/);
   const future={...good,requestId:makeFencedRequestId({...offer,sequence:2},owner,good)};
   await assert.rejects(async()=>lab.reserveSecureAdmission(token,future),/fence-future/);
   await assert.rejects(async()=>lab.cancelSecureAdmission(token,future),/fence-future/);
   const docs=await db.collection('labCoreCommandFence').get();
   assert.ok(docs.size>=2);
   for(const d of docs.docs)for(const tok of [token,memberToken]){
    assert.equal(await request(d.ref.path,tok),403);assert.equal(await request(d.ref.path,tok,'PATCH'),403);
   }
   assert.equal(await count('labCoreCommandLedger'),1);
  });
  await t.test('cancel before reserve occupies generation; two intents cannot share an outcome; lost ack preserves next slot',async()=>{
   const before=await views(),offer=await lab.readSecureFence(token);
   first=await intent(token,owner,await card(false),offer);
   const alternative=await intent(token,owner,await card(true),offer);
   assert.notEqual(first.requestId,alternative.requestId);
   assert.deepEqual(await lab.cancelSecureAdmission(token,first),{status:'cancelled'});
   assert.deepEqual(await lab.readSecureFence(token),{status:'pending',requestId:first.requestId});
   assert.deepEqual(await provisionSecureFence(token),{status:'pending',requestId:first.requestId});
   await assert.rejects(async()=>lab.reserveSecureAdmission(token,first),/command-cancelled/);
   await assert.rejects(async()=>lab.cancelSecureAdmission(token,alternative),/pending-exists/);
   assert.deepEqual(await lab.acknowledgeSecureAdmission(token,first),{status:'cancelled'});
   const next=await lab.readSecureFence(token);
   assert.equal(next.sequence,2);assert.equal(next.namespace,offer.namespace);
   assert.deepEqual(await recover(token,'inspect',alternative.requestId),{status:'retired',requestId:alternative.requestId});
   committed=await intent(token,owner,await card(false),next);
   await lab.reserveSecureAdmission(token,committed);
   assert.deepEqual(await lab.acknowledgeSecureAdmission(token,first),{status:'cancelled'});
   assert.deepEqual(await lab.readSecureFence(token),{status:'pending',requestId:committed.requestId});
   assert.equal((await lab.commandAdmittedSecureCore(token,committed)).status,'committed');
   await lab.acknowledgeSecureAdmission(token,committed);
   assert.equal((await views()).views.collections.posiadane['2_d_Gold'],false);
   assert.equal((await views()).views.collections.duplikaty['1_d_Gold'],before.views.collections.duplikaty['1_d_Gold']);
  });
  await t.test('compaction stays bounded and cannot reopen either cancelled or committed retired requests',async()=>{
   const before=await views(),n=await count('labCoreCommandAudit'),backup=await count('labCoreBackupIntents');
   for(let i=0;i<FENCE_RETAIN+1;i++){
    const input=await intent(token,owner,await card(false));
    if(i%2===0){
     await lab.cancelSecureAdmission(token,input);
    }else{
     await lab.reserveSecureAdmission(token,input);
     assert.equal((await lab.commandAdmittedSecureCore(token,input)).status,'unchanged');
    }
    await lab.acknowledgeSecureAdmission(token,input);
    assert.ok(await count('labCoreCommandLedger')<=FENCE_RETAIN+1); // retained + untouched legacy
   }
   assert.equal(await count('labCoreCommandLedger'),FENCE_RETAIN+1);
   for(const old of [first,committed]){
    assert.deepEqual(await lab.inspectSecureCommand(token,old),{status:'retired'});
    assert.deepEqual(await recover(token,'inspect',old.requestId),{status:'retired',requestId:old.requestId});
    await assert.rejects(async()=>lab.reserveSecureAdmission(token,old),/command-retired/);
    await assert.rejects(async()=>lab.commandAdmittedSecureCore(token,old),/command-retired/);
    await assert.rejects(async()=>lab.cancelSecureAdmission(token,old),/command-retired/);
    await assert.rejects(async()=>lab.acknowledgeSecureAdmission(token,old),/command-retired/);
    await assert.rejects(async()=>lab.commandSecureCore(token,old),/fence-admission-required/);
   }
   assert.deepEqual(await views(),before);
   assert.equal(await count('labCoreCommandAudit'),n);assert.equal(await count('labCoreBackupIntents'),backup);
   assert.equal((await lab.inspectSecureCommand(token,legacy)).status,'unchanged');
  });
  await t.test('admitted main confirmation and undo preserve ownership, donor duplicate, and audit',async()=>{
   const n=await count('labCoreCommandAudit',sender.uid),backup=await count('labCoreBackupIntents',sender.uid);
   const input=await intent(memberToken,sender,await confirm(true));
   assert.equal((await submit(memberToken,input)).status,'committed');
   let v=(await views()).views;
   assert.equal(v.round.active.potwierdzone['Fence Sender'],true);
   assert.equal(v.collections.posiadane['2_d_Gold'],true);
   assert.equal(v.collections.duplikaty['1_d_Gold'],true);
   assert.equal((await submit(memberToken,await intent(memberToken,sender,await confirm(false)))).status,'committed');
   v=(await views()).views;
   assert.equal(v.round.active.potwierdzone['Fence Sender'],false);
   assert.equal(v.collections.posiadane['2_d_Gold'],true);
   assert.equal(await count('labCoreCommandAudit',sender.uid),n+2);
   assert.equal(await count('labCoreBackupIntents',sender.uid),backup+1);
   await assert.rejects(async()=>lab.reserveSecureAdmission(memberToken,input),/command-retired/);
  });
  await t.test('admitted event confirmation and undo keep ordinary collection unchanged',async()=>{
   const {reconstructCore,DOMAINS}=await import('./secure-core.mjs');
   const sources=Object.fromEntries(await Promise.all(DOMAINS.map(async d=>[d,(await db.doc('labSecureCoreSource/'+d).get()).data().value])));
   const current=reconstructCore(sources),next={...current,main:{...current.main,aktywnaWymiana:{idRozpiski:'fence-event',wersjaRozpiski:2,data:'2026-12-02',typWymiany:'event',wymiany:[{od:'Fence Sender',do:'Fence Receiver',talia:'Event',karta:'Diamond'}],potwierdzone:{}}}};
   await stageSecureCore({data:next,expectedRevision:await revision()});
   const before=(await views()).views.collections;
   const bad=await intent(memberToken,sender,{...await confirm(true,true),eventEpoch:'wrong'});
   await assert.rejects(async()=>lab.reserveSecureAdmission(memberToken,bad),/stale-event/);
   const input=await intent(memberToken,sender,await confirm(true,true));
   assert.equal((await submit(memberToken,input)).status,'committed');
   let v=(await views()).views;
   assert.equal(v.event.posiadaneEvent['2_e_Diamond'],true);assert.equal(v.event.duplikatyEvent['1_e_Diamond'],true);
   assert.deepEqual(v.collections,before);
   assert.equal((await submit(memberToken,await intent(memberToken,sender,await confirm(false,true)))).status,'committed');
   v=(await views()).views;
   assert.equal(v.round.active.potwierdzone['Fence Sender'],false);
   assert.equal(v.event.posiadaneEvent['2_e_Diamond'],true);assert.deepEqual(v.collections,before);
  });
  await t.test('changed scope recovery advances bounded fence without revealing intent or reviving old privileges',async()=>{
   const offer=await lab.readSecureFence(token);
   const input=await intent(token,owner,await card(false),offer);
   await lab.reserveSecureAdmission(token,input);
   await member(owner.uid).update({role:'member',version:2});
   const fresh=await exchange(await auth.createCustomToken(owner.uid,{familyVersion:2}));
   await assert.rejects(async()=>lab.readSecureFence(token),/forbidden/);
   assert.deepEqual(await recover(memberToken,'inspect',input.requestId),{status:'unknown',requestId:input.requestId});
   assert.deepEqual(await recover(fresh,'inspect'),{status:'unknown',requestId:input.requestId});
   await assert.rejects(async()=>lab.commandAdmittedSecureCore(fresh,input),/admission-quarantined/);
   assert.deepEqual(await recover(fresh,'cancel',input.requestId),{status:'cancelled',requestId:input.requestId});
   assert.deepEqual(await recover(fresh,'acknowledge',input.requestId),{status:'cancelled',requestId:input.requestId});
   assert.equal((await lab.readSecureFence(fresh)).sequence,offer.sequence+1);
   assert.deepEqual(await recover(fresh,'acknowledge',input.requestId),{status:'cancelled',requestId:input.requestId});
   assert.equal(await count('labCoreCommandLedger'),FENCE_RETAIN+1);
   await assert.rejects(async()=>lab.reserveSecureAdmission(fresh,input),/command-retired/);
   await member(owner.uid).update({active:false,revoked:true});
   await assert.rejects(async()=>recover(fresh,'inspect',input.requestId),/forbidden/);
  });
 }finally{await lab.close();}
});

test('BROWSER RECONCILIATION 1.5B server proof, actual emulator',async t=>{
 const lab=createAuthLab(),{db,auth,member,stageSecureCore,provisionSecureFence}=lab.fixture;
 const {FENCE_RETAIN,makeFencedRequestId}=await import('./secure-commands.mjs');
 const ctl=db.doc('labSecureCoreControl/current');
 const owner={uid:'proof-owner',role:'admin',version:1,nick:'proof owner'};
 const other={uid:'proof-other',role:'member',version:1,nick:'proof other'};
 const main={czlonkowie:[{id:1,nazwa:'Proof Owner'},{id:2,nazwa:'Proof Other'}],talie:[{id:'d',numer:1,nazwa:'Deck',karty:[{nazwa:'Gold',typ:'złota'}]}],posiadane:{'1_d_Gold':true,'2_d_Gold':true},duplikaty:{}};
 const event={talieEvent:[],posiadaneEvent:{},duplikatyEvent:{},eventEpoch:'proof-epoch'};
 const data={main,event,historyDoc:null,bindings:[]};
 let token,otherToken,first,committed,unchanged,retained,competing;
 const revision=async()=>((await ctl.get()).data()).revision;
 const make=async(value=true,offer)=>{const input={type:'card',requestId:'proof-placeholder-0001',expectedRevision:await revision(),collection:'main',memberId:2,deckId:'d',cardName:'Gold',field:'owned',value,eventEpoch:null};return {...input,requestId:makeFencedRequestId(offer??await lab.readSecureFence(token),owner,input)};};
 const proof=(input,tok=token)=>lab.readSecureServerProof(tok,{requestId:input?.requestId??null,input:input??null});
 const byId=(requestId,tok=token)=>lab.readSecureServerProof(tok,{requestId,input:null});
 const ledger=async input=>{const q=await db.collection('labCoreCommandLedger').where('actorUid','==',owner.uid).get();const d=q.docs.find(d=>d.data().input.requestId===input.requestId);assert.ok(d);return d;};
 const allState=async()=>{const out={};for(const name of ['labCoreCommandFence','labCoreCommandAdmission','labCoreCommandLedger','labCoreCommandAudit','labCoreBackupIntents','labSecureCoreControl','labSecureCoreSource','labSecureCoreView']){const q=await db.collection(name).get();out[name]=q.docs.map(d=>[d.id,d.data(),d.updateTime]);}return out;};
 const blocked=(p,status,slotState)=>{assert.equal(p.status,status);assert.equal(p.slotState,slotState);assert.equal(p.nextIntentPossible,false);assert.equal(p.snapshot,null);};
 try{
  for(const a of [owner,other])await member(a.uid).set({active:true,role:a.role,version:a.version,nick:a.nick,revoked:false});
  token=await exchange(await auth.createCustomToken(owner.uid,{familyVersion:1}));
  otherToken=await exchange(await auth.createCustomToken(other.uid,{familyVersion:1}));
  await stageSecureCore({data,expectedRevision:(await ctl.get()).data()?.revision??0});
  await t.test('missing fence, malformed requests, empty server and unknown cannot prove release',async()=>{
   await assert.rejects(proof(null),/fence-required/);
   await provisionSecureFence(token);await provisionSecureFence(otherToken);
   blocked(await proof(null),'empty','empty');
   first=await make(false);
   const p=await proof(first);blocked(p,'unknown','empty');assert.equal(p.releaseConfirmed,false);
   await assert.rejects(lab.readSecureServerProof(token,{requestId:first.requestId,input:null,views:['roundAudit']}),/invalid-command/);
   await assert.rejects(byId('legacy-proof-00000001'),/invalid-command/);
   await assert.rejects(proof({...first,value:true}),/command-conflict/);
   await assert.rejects(proof(first,otherToken),/fence-generation/);
   await assert.rejects(proof(first,'invalid-token'),/unauthenticated/);
   const offer=await lab.readSecureFence(token);
   await assert.rejects(proof(await make(true,{...offer,sequence:offer.sequence+1})),/fence-future/);
  });
  await t.test('lost reservation response: exact pending intent, competing ID, terminal cancellation not release',async()=>{
   competing=await make(true);
   await lab.reserveSecureAdmission(token,first);
   let p=await proof(first);blocked(p,'unknown','same');assert.equal(p.releaseConfirmed,false);
   blocked(await proof(competing),'unknown','other');
   blocked(await proof(null),'unknown','same');
   await lab.cancelSecureAdmission(token,first);
   p=await proof(first);blocked(p,'cancelled','same');assert.equal(p.releaseConfirmed,false);
   assert.equal((await proof(null)).status,'cancelled');
   await lab.acknowledgeSecureAdmission(token,first);
   p=await proof(first);assert.equal(p.status,'cancelled');assert.equal(p.releaseConfirmed,true);assert.equal(p.nextIntentPossible,true);assert.equal(p.slotState,'empty');assert.equal(p.snapshot.revision,await revision());assert.equal(Object.hasOwn(p,'outcomeRevision'),false);
   blocked(await proof(competing),'retired','empty');
  });
  await t.test('committed and unchanged require explicit release and coherent current revision',async()=>{
   committed=await make(false);
   await lab.reserveSecureAdmission(token,committed);
   const out=await lab.commandAdmittedSecureCore(token,committed);assert.equal(out.status,'committed');
   let p=await proof(committed);blocked(p,'committed','same');assert.equal(p.outcomeRevision,out.revision);
   await lab.acknowledgeSecureAdmission(token,committed);
   p=await proof(committed);assert.equal(p.releaseConfirmed,true);assert.equal(p.nextIntentPossible,true);assert.equal(p.snapshot.revision,out.revision);assert.equal(p.snapshot.views.collections.posiadane['2_d_Gold'],false);
   unchanged=await make(false);await lab.reserveSecureAdmission(token,unchanged);
   const noOp=await lab.commandAdmittedSecureCore(token,unchanged);assert.equal(noOp.status,'unchanged');
   p=await proof(unchanged);blocked(p,'unchanged','same');assert.equal(p.outcomeRevision,noOp.revision);
   await lab.acknowledgeSecureAdmission(token,unchanged);
   p=await proof(unchanged);assert.equal(p.releaseConfirmed,true);assert.equal(p.nextIntentPossible,true);assert.equal(p.snapshot.revision,noOp.revision);
  });
  await t.test('older released outcome never unlocks newer reservation; lost ACK retry cannot remove it',async()=>{
   retained=await make(true);await lab.reserveSecureAdmission(token,retained);
   await lab.acknowledgeSecureAdmission(token,committed);
   const p=await proof(committed);blocked(p,'committed','other');assert.equal(p.releaseConfirmed,true);
   blocked(await proof(retained),'unknown','same');
   await lab.commandAdmittedSecureCore(token,retained);await lab.acknowledgeSecureAdmission(token,retained);
   const newer=await proof(committed);assert.equal(newer.nextIntentPossible,true);assert.ok(newer.snapshot.revision>newer.outcomeRevision);assert.equal(newer.snapshot.views.collections.posiadane['2_d_Gold'],true);
  });
  await t.test('missing retained ledger, corrupt ledger and current terminal without slot fail closed',async()=>{
   const saved=await ledger(retained);
   await saved.ref.delete();try{await assert.rejects(proof(retained),/fence-corrupt/);}finally{await saved.ref.set(saved.data());}
   await saved.ref.update({result:{status:'committed',revision:retained.expectedRevision+9}});
   try{await assert.rejects(proof(retained),/core-unavailable/);}finally{await saved.ref.set(saved.data());}
   await assert.rejects(proof({...retained,value:false}),/command-conflict/);
   const pending=await make(false);await lab.cancelSecureAdmission(token,pending);
   const slotQuery=await db.collection('labCoreCommandAdmission').where('actor.uid','==',owner.uid).get();assert.equal(slotQuery.size,1);
   const slot=slotQuery.docs[0];await slot.ref.delete();
   try{await assert.rejects(proof(pending),/fence-corrupt/);}finally{await slot.ref.set(slot.data());}
   await lab.acknowledgeSecureAdmission(token,pending);
  });
  await t.test('missing or mixed view and rolled-back manifest cannot validate a terminal write',async()=>{
   const view=db.doc('labSecureCoreView/collections'),saved=await view.get(),manifest=await ctl.get();
   await view.delete();try{await assert.rejects(proof(retained),/core-unavailable/);}finally{await view.set(saved.data());}
   await view.update({revision:saved.data().revision+1});try{await assert.rejects(proof(retained),/core-unavailable/);}finally{await view.set(saved.data());}
   const previous=retained.expectedRevision,docs=[];
   // Coherent-looking revision rollback, not simply a mismatched projection.
   for(const name of ['collections','event','round','history','battles']){
    const ref=db.doc('labSecureCoreView/'+name),snap=await ref.get();docs.push(snap);
    await ref.update({revision:Math.min(snap.data().revision,previous)});
   }
   await ctl.set({...manifest.data(),revision:previous,versions:Object.fromEntries(Object.entries(manifest.data().versions).map(([k,v])=>[k,Math.min(v,previous)]))});
   try{await assert.rejects(proof(retained),/core-unavailable/);}finally{await ctl.set(manifest.data());for(const snap of docs)await snap.ref.set(snap.data());}
  });
  await t.test('bounded retention and read-only proof do not recreate or modify any data',async()=>{
   for(let i=0;i<FENCE_RETAIN;i++){const input=await make(true);await lab.cancelSecureAdmission(token,input);await lab.acknowledgeSecureAdmission(token,input);retained=input;}
   const before=await allState();
   blocked(await proof(first),'retired','empty');blocked(await proof(committed),'retired','empty');
   const p=await proof(retained);assert.equal(p.releaseConfirmed,true);assert.equal(p.nextIntentPossible,true);
   const idOnly=await byId(retained.requestId);assert.equal(idOnly.releaseConfirmed,true);assert.equal(Object.hasOwn(idOnly,'outcomeRevision'),false);
   assert.deepEqual(await allState(),before);
  });
  await t.test('changed scope only ID/status and current shared snapshot; old tokens and revoked accounts denied',async()=>{
   const input=await make(false);await lab.reserveSecureAdmission(token,input);const out=await lab.commandAdmittedSecureCore(token,input);assert.equal(out.status,'committed');
   await member(owner.uid).update({role:'member',version:2});
   const fresh=await exchange(await auth.createCustomToken(owner.uid,{familyVersion:2}));
   await assert.rejects(proof(input),/forbidden/);
   await assert.rejects(proof(input,fresh),/admission-quarantined/);
   let p=await byId(input.requestId,fresh);blocked(p,'committed','same');assert.equal(Object.hasOwn(p,'outcomeRevision'),false);
   await lab.recoverSecureAdmission(fresh,{action:'acknowledge',requestId:input.requestId});
   p=await byId(input.requestId,fresh);assert.equal(p.releaseConfirmed,true);assert.equal(p.nextIntentPossible,true);assert.equal(p.snapshot.revision,out.revision);
   assert.deepEqual(Object.keys(p).sort(),['nextIntentPossible','releaseConfirmed','requestId','slotState','snapshot','status']);
   assert.deepEqual(Object.keys(p.snapshot.views).sort(),['battles','collections','event','history','round']);
   await assert.rejects(proof(input,fresh),/admission-quarantined/);
   await member(owner.uid).update({active:false,revoked:true});
   await assert.rejects(byId(input.requestId,fresh),/forbidden/);
  });
 }finally{await lab.close();}
});
