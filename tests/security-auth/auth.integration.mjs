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
 }finally{await lab.close();}
});
