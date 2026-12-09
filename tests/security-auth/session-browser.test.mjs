import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createAuthLab} from './auth-lab.mjs';
test('SECURE SESSION browser: real login screen, activation, trusted role, logout and no legacy fallback',async t=>{
 const lab=createAuthLab(),{auth,bootstrapOwner,stageSecureCore,stageGangCore,stageUtilityCore,stageDiagnosticCore,stageBackupCore,stageNotificationCore}=lab.fixture;
 const root=resolve('build'),pw='synthetic mobile passphrase 2026',requests=[],dataSections=[],dataResponses=[];
 let browser,server;
 const exact=(b,keys)=>b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k)&&typeof b[k]==='string');
 try{
  const owner=await bootstrapOwner('browser owner');await lab.activate('browser owner',owner.code,pw);
  const custom=await lab.login('browser owner',pw);
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:custom,returnSecureToken:true})});
  assert.equal(response.status,200);
  const ownerToken=(await response.json()).idToken;
  const invitation=await lab.invite(ownerToken,'browser member','member');
  const deputy=await lab.invite(ownerToken,'browser deputy','deputy');await lab.activate('browser deputy',deputy.code,pw);
  const data={main:{czlonkowie:[{id:1,nazwa:'Browser Member',krag:2,kragEvent:3},{id:2,nazwa:'Browser Deputy'},{id:3,nazwa:'Browser Owner'}],talie:[{id:'d',numer:1,nazwa:'Demo Deck',karty:[{nazwa:'Demo Card',typ:'złota'}]}],posiadane:{'1_d_Demo Card':true},duplikaty:{'1_d_Demo Card':true},aktywnaWymiana:{idRozpiski:'demo-round',wersjaRozpiski:1,data:'2026-12-01',typWymiany:'złote',wymiany:[{od:'Browser Member',do:'Browser Deputy',karta:'Demo Card',talia:'Demo Deck'}],potwierdzone:{'Browser Member':false},logiPotwierdzen:{demo:{typ:'demo',kto:'private demo audit',nick:'Browser Member',czas:123}}},walki:[{id:'demo-battle',nazwa:'Demo Battle',data:'2026-12-01',gracze:[{nazwa:'Browser Member',obrazenia:12345,tarcze:2,bylNaWalce:true}]}],archiwumWalk:[{sezon:'Demo Archive',data:'2026-11-01',walki:[]}],walkiAliasy:{demo:{id:1,nazwa:'Browser Member'}}},event:{talieEvent:[{id:'e',numer:1,nazwa:'Demo Event',karty:[{nazwa:'Event Card',typ:'diamentowa'}]}],posiadaneEvent:{'1_e_Event Card':true},duplikatyEvent:{},eventEpoch:'demo'},historyDoc:{historia:JSON.stringify([{id:1,data:'2026-11-01',typWymiany:'złote',wymiany:[],potwierdzone:{'Browser Member':true},zamknietaPrzez:'private demo closer'}])},bindings:[{uid:invitation.uid,legacyId:1,accountNick:'browser member'},{uid:deputy.uid,legacyId:2,accountNick:'browser deputy'},{uid:owner.uid,legacyId:3,accountNick:'browser owner'}]};
  await stageSecureCore({data,expectedRevision:0});
  await lab.invite(ownerToken,'browser pending');
  const revoked=await lab.invite(ownerToken,'browser revoked');await lab.revoke(ownerToken,revoked.uid);
  await stageNotificationCore({data:{tokens:[{id:'demo-token',data:{token:'PRIVATE-TOKEN',nick:'Demo Push',fingerprint:'PRIVATE-PUSH-FP',timestamp:123,userAgent:'PRIVATE-UA'}}],diagnostics:[{id:'D1234567890123456789',data:{nick:'Demo Push',zdarzenie:'TOKEN_POBRANY',dane:{tokenPrefix:'PRIVATE-PREFIX'},timestamp:123,userAgent:'PRIVATE-UA',platforma:'mobile'}}],history:[{id:'H1234567890123456789',data:{title:'Demo Notification',body:'Demo Message',timestamp:{seconds:1767225600,nanoseconds:1},sent:1,failed:0}}]},expectedRevision:0});
  const snap={data:'2026-12-01',gracze:[{m:1,n:'Synthetic Rival',l:500}]};
  await stageGangCore({data:{index:{aktywny:'demo-active',historia:[{id:'demo-old',zakonczono:1767225600000,gangow:1}]},seasons:{'demo-active':{gangi:{rival:{id:'rival',nazwa:'Demo Rival',snapshoty:[snap]}}},'demo-old':{gangi:{old:{id:'old',nazwa:'Demo Old Rival',snapshoty:[snap]}}}}},expectedRevision:0});
  const now=new Date(),date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  await stageUtilityCore({data:{online:null,calendar:{eventy:JSON.stringify({[date]:[{id:1,typ:'inne',tekst:'Demo Calendar Event'}]})},chat:null},expectedRevision:0});
  await stageDiagnosticCore({data:{logi:[{nick:'Demo Login',rola:'admin',czas:123,typ:'login',fp:'PRIVATE-FP',noweUrzadzenie:true}],zablokowane:[{nick:'Demo Block',czas:124,fp:'PRIVATE-BLOCK',powod:'PRIVATE-REASON'}]},expectedRevision:0});
  await stageBackupCore({rows:[{id:'A1234567890123456789',data:{timestamp:123,powod:'przed_importem_skanu',data:'Demo Backup',main:{czlonkowie:[],talie:[],posiadane:{},duplikaty:{},_rev:{PRIVATE_BACKUP:1}},eventBackupId:null}}],expectedRevision:0});
  let memberBearer=null;const staffResponses=[];
  let holdData=false,releaseData;
  server=createServer(async(req,res)=>{
   try{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    if(path.startsWith('/lab/session/')){
     const op=path.split('/').pop();requests.push(op);
     if(req.method!=='POST'||req.headers['content-type']!=='application/json')throw Error('bad request');
     let n=0;const chunks=[];for await(const chunk of req){n+=chunk.length;if(n>4096)throw Error('too large');chunks.push(chunk);}
     const b=JSON.parse(Buffer.concat(chunks).toString());let result;
     if(op==='login'&&exact(b,['nick','password']))result={token:await lab.login(b.nick,b.password)};
     else if(op==='activate'&&exact(b,['nick','code','password']))result=await lab.activate(b.nick,b.code,b.password);
     else if(op==='profile'&&exact(b,[])&&/^Bearer /.test(req.headers.authorization||''))result=await lab.sessionProfile(req.headers.authorization.slice(7));
     else if(op==='data'&&exact(b,['section'])&&/^Bearer /.test(req.headers.authorization||'')){dataSections.push(b.section);result=await lab.readSecureApp(req.headers.authorization.slice(7),{section:b.section});if(result.profile.role==='member')memberBearer=req.headers.authorization;dataResponses.push(result);if(holdData)await new Promise(r=>{releaseData=r;});}
     else if(op==='staff'&&(exact(b,['section'])||exact(b,['section','id']))&&/^Bearer /.test(req.headers.authorization||'')){result=await lab.readSecureStaff(req.headers.authorization.slice(7),b);staffResponses.push({section:b.section,result});}
     else if(op==='outcome'&&/^Bearer /.test(req.headers.authorization||''))result=await lab.inspectSecureCommand(req.headers.authorization.slice(7),b);
     else throw Error('bad request');
     res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(result));return;
    }
    if(path==='/lab/journal-module.mjs'||path==='/lab/journal-test'){
     res.writeHead(200,{'content-type':path.endsWith('.mjs')?'application/javascript':'text/html','cache-control':'no-store'});
     res.end(path.endsWith('.mjs')?await readFile(resolve('src/security/browserJournal.mjs')):'<!doctype html><title>Journal lab only</title>');return;
    }
    const p=resolve(root,'.'+(path==='/'?'/index.html':path));if(!p.startsWith(root+'/'))throw Error('path');
    const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[extname(p)]||'application/octet-stream';
    res.writeHead(200,{'content-type':mime});res.end(await readFile(p));
   }catch{if(!res.headersSent)res.writeHead(403,{'content-type':'application/json'});res.end('{"error":"denied"}');}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch();
  const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage(),external=[],legacyApi=[];
  await page.route('**/*',route=>{
   const u=route.request().url();
   if(u.startsWith(base+'/api/')){legacyApi.push(u);return route.abort();}
   if(u.startsWith(base+'/')||u.startsWith('http://127.0.0.1:9099/'))return route.continue();
   external.push(u);return route.abort();
  });
  await page.addInitScript(()=>{localStorage.setItem('gang_user',JSON.stringify({login:'fake admin',rola:'admin'}));localStorage.setItem('gang_historia_wymian','synthetic old history');});
  await page.goto(base);
  await page.getByRole('heading',{name:'Logowanie'}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Sesja zweryfikowana'}).count(),0);
  assert.deepEqual(requests,[]);
  await page.getByRole('button',{name:'Mam kod zaproszenia'}).click();
  await page.getByLabel('Nick',{exact:true}).fill('browser member');
  await page.getByLabel('Kod zaproszenia').fill(invitation.code);
  await page.getByLabel('Hasło',{exact:true}).fill(pw);
  await page.getByRole('button',{name:'Aktywuj konto'}).click();
  await page.getByText('Konto aktywowane. Zaloguj się nowym hasłem.').waitFor();
  await page.getByLabel('Hasło',{exact:true}).fill('incorrect password');
  await page.getByRole('button',{name:'Zaloguj się'}).click();
  await page.getByRole('alert').waitFor();
  await page.getByLabel('Hasło',{exact:true}).fill(pw);
  await page.getByRole('button',{name:'Zaloguj się'}).click();
  await page.getByRole('heading',{name:'Sesja zweryfikowana'}).waitFor();
  await page.getByText('czlonek',{exact:true}).waitFor();
  await t.test('actual DANE component after verified member login, event and no writes',async()=>{
   const card=page.getByRole('button',{name:'Karta Demo Card',exact:true});await card.waitFor();
   assert.equal(await card.getAttribute('aria-pressed'),'true');assert.equal(await card.getAttribute('aria-disabled'),'true');
   assert.equal(await page.locator('.gm-dup').count(),0);assert.equal(await page.locator('.gm-deck-action').count(),0);
   await page.getByRole('button',{name:'EVENT',exact:true}).click();await page.getByRole('button',{name:'Karta Event Card'}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Karta Event Card'}).getAttribute('aria-pressed'),'true');
   await page.getByRole('button',{name:'Dane gangu',exact:true}).click();await card.waitFor();
   assert.equal(await page.evaluate(()=>localStorage.getItem('gang_historia_wymian')),'synthetic old history');
   assert.ok(requests.indexOf('data')>requests.indexOf('profile'));
  });
  await t.test('real duplicates and round, lazy scoped reads, private audit excluded and no mutations',async()=>{
   const before=dataSections.length;
   await page.getByRole('button',{name:'Duplikaty',exact:true}).click();
   await page.getByText('Demo Card',{exact:true}).first().waitFor();
   assert.equal(dataSections.length,before);
   await page.getByRole('button',{name:'ROZPISKA',exact:true}).click();
   await page.getByText('📋 Status wszystkich wysyłek',{exact:true}).waitFor();
   assert.equal(dataSections.at(-1),'round');
   await page.getByText('1 wymian z rzędu',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:/Potwierdzam|Cofnij potwierdzenie|Archiwizuj|Podmień|Zamknij/}).count(),0);
   assert.deepEqual(Object.keys(dataResponses.at(-1).views).sort(),['collections','event','history','round']);
   assert.ok(!JSON.stringify(dataResponses.at(-1)).includes('private demo'));
  });
  await t.test('real WALKI and archive, lazy read and no OCR or editing',async()=>{
   await page.getByRole('button',{name:'Walki',exact:true}).click();
   await page.getByRole('button',{name:'📜 Historia (1)',exact:true}).waitFor();
   await page.getByText('Demo Battle',{exact:false}).first().waitFor();
   assert.equal(dataSections.at(-1),'battles');
   assert.deepEqual(Object.keys(dataResponses.at(-1).views).sort(),['archive','battles','collections','event']);
   assert.equal(await page.getByRole('button',{name:/Wgraj walkę|Wgraj ranking|Napraw i scal/}).count(),0);
   await page.getByRole('button',{name:'📚 Poprzednie sezony (1)',exact:true}).click();
   await page.getByText('Demo Archive',{exact:false}).first().waitFor();
   await page.getByRole('button',{name:'Dane gangu',exact:true}).click();
   await page.getByRole('button',{name:'Karta Demo Card',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>localStorage.getItem('gang_historia_wymian')),'synthetic old history');
  });
  await t.test('member cannot open staff views or request staff or owner data directly',async()=>{
   for(const name of ['GANGI','Historia wymian','RAPORT','Kalendarz','Diagnostyka','Backup','Powiadomienia','Członkowie i katalog','Konta','Audyt wymian'])assert.equal(await page.getByRole('button',{name,exact:true}).count(),0);
   assert.ok(memberBearer);
   for(const section of ['gangi','calendar','diagnostics','backups','accounts','audit','notifications']){
    const r=await fetch(base+'/lab/session/staff',{method:'POST',headers:{'content-type':'application/json',authorization:memberBearer},body:JSON.stringify({section})});assert.equal(r.status,403);
   }
   const r=await fetch(base+'/lab/session/data',{method:'POST',headers:{'content-type':'application/json',authorization:memberBearer},body:JSON.stringify({section:'report'})});assert.equal(r.status,403);
  });
  await t.test('profile transport outage hides real views and online retry restores only verified session',async()=>{
   const profile=base+'/lab/session/profile';
   await page.route(profile,route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await page.getByRole('heading',{name:'Sesja wstrzymana'}).waitFor();
   assert.equal(await page.locator('.gm-view').count(),0);
   assert.equal(await page.getByRole('heading',{name:'Sesja zweryfikowana'}).count(),0);
   assert.equal(await page.getByRole('button',{name:'ROZPISKA',exact:true}).count(),0);
   await page.unroute(profile);
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await page.getByRole('heading',{name:'Sesja zweryfikowana'}).waitFor();
   await page.getByRole('button',{name:'Karta Demo Card',exact:true}).waitFor();
   assert.equal(dataResponses.at(-1).profile.membershipVersion,1);
  });
  await t.test('loopback outcome route is authenticated read-only; absent intent is unknown',async()=>{
   const body={type:'confirm',requestId:'browser-outcome-0001',expectedRevision:1,roundId:'demo-round',roundVersion:1,memberId:1,value:true,eventEpoch:null};
   const post=(path,input,authorization)=>fetch(base+'/lab/session/'+path,{method:'POST',headers:{'content-type':'application/json',...(authorization?{authorization}:{})},body:JSON.stringify(input)});
   const r=await post('outcome',body,memberBearer);assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'unknown'});
   assert.equal(r.headers.get('cache-control'),'no-store');
   assert.equal((await post('outcome',body,null)).status,403);
   assert.equal((await post('outcome',{...body,actorUid:'forged'},memberBearer)).status,403);
   assert.equal((await post('command',body,memberBearer)).status,403);
  });
  const journalInput={type:'confirm',requestId:'journal-browser-0001',expectedRevision:1,roundId:'demo-round',roundVersion:1,memberId:1,value:false,eventEpoch:null};
  const journalScope={uid:invitation.uid,login:'browser member',rola:'czlonek',membershipVersion:1};
  await t.test('IndexedDB missing journal fails closed; explicit provisioning and atomic concurrent reservations',async()=>{
   const a=await context.newPage(),b=await context.newPage();
   try{
    await Promise.all([a.goto(base+'/lab/journal-test'),b.goto(base+'/lab/journal-test')]);
    const setup=async({user,input,provision})=>{
     const {createBrowserJournal}=await import('/lab/journal-module.mjs');
     const state={status:'ready',user};
     const j=createBrowserJournal({controller:{getSnapshot:()=>state}});
     if(provision){
      let absent=false;try{await j.inspect(()=>{throw Error('unexpected network');});}catch(e){absent=e.message==='journal-unavailable';}
      if(!absent)throw Error('missing journal did not fail closed');
      await j.provision();
      let invalid=false;try{await j.reserve({...input,token:'synthetic-invalid-field'});}catch(e){invalid=e.message==='invalid-command';}
      if(!invalid)throw Error('unexpected field accepted');
     }
     return true;
    };
    await a.evaluate(setup,{user:journalScope,input:journalInput,provision:true});
    const reserve=async({user,input})=>{
     const {createBrowserJournal}=await import('/lab/journal-module.mjs'),state={status:'ready',user};
     try{await createBrowserJournal({controller:{getSnapshot:()=>state}}).reserve(input);return 'reserved';}catch(e){return e.message;}
    };
    const results=await Promise.all([a.evaluate(reserve,{user:journalScope,input:journalInput}),b.evaluate(reserve,{user:journalScope,input:journalInput})]);
    assert.deepEqual(results.sort(),['pending-exists','reserved']);
    const recovered=await b.evaluate(async({user,input})=>{
     const {createBrowserJournal}=await import('/lab/journal-module.mjs'),state={status:'ready',user};
     let sent=null;const result=await createBrowserJournal({controller:{getSnapshot:()=>state}}).inspect(async x=>{sent=x;return {status:'unknown'};});
     return {result,sent};
    },{user:journalScope,input:journalInput});
    assert.deepEqual(recovered,{result:{status:'unknown'},sent:journalInput});
   }finally{await a.close();await b.close();}
  });
  await t.test('journal survives reload and explicit login; verified fixture only reads unresolved outcome',async()=>{
   const n=requests.filter(x=>x==='outcome').length;
   await page.reload();await page.getByRole('heading',{name:'Logowanie'}).waitFor();
   assert.equal(await page.getByTestId('journal-status').count(),0);
   await page.getByLabel('Nick',{exact:true}).fill('browser member');
   await page.getByLabel('Hasło',{exact:true}).fill(pw);await page.getByRole('button',{name:'Zaloguj się'}).click();
   await page.getByTestId('journal-status').filter({hasText:'Operacja nierozstrzygnięta'}).waitFor();
   assert.ok(requests.filter(x=>x==='outcome').length>n);
   const commandCount=requests.filter(x=>x==='command').length;
   // Actual emulator transaction, test harness only: no-op leaves business data unchanged.
   const before=await lab.readSecureCore(ownerToken,{views:['collections','event','round']});
   const result=await lab.commandSecureCore(memberBearer.slice(7),journalInput);
   assert.equal(result.status,'unchanged');
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await page.getByTestId('journal-status').filter({hasText:'Serwer potwierdził brak zmiany'}).waitFor();
   assert.equal(requests.filter(x=>x==='command').length,commandCount);
   assert.deepEqual(await lab.readSecureCore(ownerToken,{views:['collections','event','round']}),before);
   // No unlock/clear, even after confirmed historical outcome.
   const status=await page.evaluate(async({user,input})=>{
    const {createBrowserJournal}=await import('/lab/journal-module.mjs'),state={status:'ready',user};
    try{await createBrowserJournal({controller:{getSnapshot:()=>state}}).reserve({...input,requestId:'journal-browser-0002'});return 'unexpected';}catch(e){return e.message;}
   },{user:journalScope,input:journalInput});
   assert.equal(status,'pending-exists');
  });
  await t.test('different account cannot see pending, changed scope quarantined, late inspection ignored',async()=>{
   const results=await page.evaluate(async({user})=>{
    const {createBrowserJournal}=await import('/lab/journal-module.mjs');
    let state={status:'ready',user};const j=createBrowserJournal({controller:{getSnapshot:()=>state}});
    const unexpected=()=>{throw Error('unexpected network');};
    state={status:'ready',user:{...user,uid:'other-synthetic-user'}};
    const other=await j.inspect(unexpected);
    state={status:'ready',user:{...user,membershipVersion:user.membershipVersion+1}};
    const changed=await j.inspect(unexpected);
    state={status:'ready',user};
    let entered,release;const start=new Promise(r=>{entered=r;}),hold=new Promise(r=>{release=r;});
    const pending=j.inspect(async()=>{entered();await hold;return {status:'unknown'};}).catch(e=>e.message);
    await start;state={status:'signed-out',user:null};release();
    return {other,changed,late:await pending};
   },{user:journalScope});
   assert.deepEqual(results,{other:{status:'empty'},changed:{status:'quarantined'},late:'session-changed'});
  });
  await t.test('1.5C journal release: proof matrix, old records and missing storage fail closed',async()=>{
   const p=await context.newPage();
   try{
    await p.goto(base+'/lab/journal-test');
    const result=await p.evaluate(async({user,baseInput})=>{
     const {createBrowserJournal}=await import('/lab/journal-module.mjs');
     const state=Object.freeze({status:'ready',user:Object.freeze(user)}),controller={getSnapshot:()=>state,subscribe:()=>()=>{}};
     const input={...baseInput,requestId:'F_'+'A'.repeat(22)+'_1_'+'B'.repeat(43)};
     const name='journal-release-matrix',j=createBrowserJournal({controller,name,releaseLab:true});
     const old=createBrowserJournal({controller,name});
     const out={status:'committed',requestId:input.requestId,releaseConfirmed:true,slotState:'empty',nextIntentPossible:true,outcomeRevision:input.expectedRevision+1,snapshot:{revision:input.expectedRevision+1,views:{collections:{},event:null,round:{},history:{},battles:{}}}};
     let calls=0;
     const attempt=async response=>{try{return await j.reconcileRelease(async(body,s)=>{calls++;if(s!==state||JSON.stringify(body.input)!==JSON.stringify(input)||body.requestId!==input.requestId)throw Error('wrong-binding');return response;});}catch(e){return e.message;}};
     const absent=await attempt(out);await j.provision();const empty=await attempt(out);
     await old.reserve(baseInput);const legacy=await attempt(out);
     // No destructive cleanup of the legacy journal; independent synthetic UID.
     const nextUser={...user,uid:user.uid+'-v2'},nextState=Object.freeze({status:'ready',user:Object.freeze(nextUser)});
     const v2=createBrowserJournal({controller:{getSnapshot:()=>nextState,subscribe:()=>()=>{}},name,releaseLab:true});
     await v2.reserve(input);
     const read=async response=>{try{return await v2.reconcileRelease(async(body,s)=>{calls++;if(s!==nextState||JSON.stringify(body.input)!==JSON.stringify(input)||body.requestId!==input.requestId)throw Error('wrong-binding');return response;});}catch(e){return e.message;}};
     const retained=async()=>{try{await v2.reserve(input);return false;}catch(e){return e.message==='pending-exists';}};
     const blocked=[];
     const {outcomeRevision,...noRev}=out;
     for(const response of [
      {...noRev,status:'unknown',releaseConfirmed:false,nextIntentPossible:false,snapshot:null},
      {...noRev,status:'retired',releaseConfirmed:false,nextIntentPossible:false,snapshot:null},
      {...out,releaseConfirmed:false,slotState:'same',nextIntentPossible:false,snapshot:null},
      {...out,slotState:'other',nextIntentPossible:false,snapshot:null},
      {...out,requestId:input.requestId+'x'},
      {...out,snapshot:{...out.snapshot,revision:input.expectedRevision}},
      {...out,snapshot:{...out.snapshot,views:{collections:{}}}},
      {...out,outcomeRevision:input.expectedRevision},
      {...noRev},
      {...out,extra:true}
     ])blocked.push([await read(response),await retained()]);
     const success=await read(out),again=await read(out);
     // Cancellation and unchanged have distinct terminal revision rules.
     await v2.reserve(input);const cancelled=await read({...noRev,status:'cancelled',snapshot:{...out.snapshot,revision:input.expectedRevision}});
     await v2.reserve(input);const unchanged=await read({...out,status:'unchanged',outcomeRevision:input.expectedRevision,snapshot:{...out.snapshot,revision:input.expectedRevision}});
     return {absent,empty,legacy,oldRelease:typeof old.reconcileRelease,blocked,success,again,cancelled,unchanged,calls,oldStill:(await old.inspect(async()=>({status:'unknown'}))).status};
    },{user:journalScope,baseInput:journalInput});
    assert.equal(result.absent,'journal-unavailable');assert.deepEqual(result.empty,{status:'empty-blocked'});assert.deepEqual(result.legacy,{status:'legacy-blocked'});assert.equal(result.oldRelease,'undefined');assert.equal(result.oldStill,'unknown');
    assert.deepEqual(result.blocked.slice(0,4),Array.from({length:4},()=>[{status:'blocked'},true]));
    assert.deepEqual(result.blocked.slice(4),Array.from({length:6},()=>['proof-invalid',true]));
    assert.equal(result.success.status,'released');assert.equal(result.success.revision,2);assert.deepEqual(result.again,{status:'empty-blocked'});assert.equal(result.cancelled.revision,1);assert.equal(result.unchanged.revision,1);assert.equal(result.calls,13);
   }finally{await p.close();}
  });
  await t.test('1.5C journal release: stale proof cannot erase identical replacement in another tab',async()=>{
   const a=await context.newPage(),b=await context.newPage();
   try{
    await Promise.all([a.goto(base+'/lab/journal-test'),b.goto(base+'/lab/journal-test')]);
    const setup=async({user,baseInput})=>{
     const {createBrowserJournal}=await import('/lab/journal-module.mjs');
     const state=Object.freeze({status:'ready',user:Object.freeze(user)});
     const j=createBrowserJournal({controller:{getSnapshot:()=>state,subscribe:()=>()=>{}},name:'journal-release-aba',releaseLab:true});
     const input={...baseInput,requestId:'F_'+'C'.repeat(22)+'_2_'+'D'.repeat(43)};
     const proof={status:'cancelled',requestId:input.requestId,releaseConfirmed:true,slotState:'empty',nextIntentPossible:true,snapshot:{revision:1,views:{collections:{},event:null,round:{},history:{},battles:{}}}};
     window.releaseFixture={j,input,proof};
    };
    await Promise.all([a.evaluate(setup,{user:journalScope,baseInput:journalInput}),b.evaluate(setup,{user:journalScope,baseInput:journalInput})]);
    await a.evaluate(async()=>{const {j,input}=window.releaseFixture;await j.provision();await j.reserve(input);});
    await a.evaluate(()=>{const {j,proof}=window.releaseFixture;window.delayed=j.reconcileRelease(async()=>{window.entered=true;await new Promise(r=>window.deliver=r);return proof;}).catch(e=>e.message);});
    await a.waitForFunction(()=>window.entered===true);
    const second=await b.evaluate(async()=>{const {j,input,proof}=window.releaseFixture;const first=await j.reconcileRelease(async()=>proof);await j.reserve(input);return first;});
    assert.equal(second.status,'released');
    const stale=await a.evaluate(async()=>{window.deliver();return window.delayed;});
    assert.equal(stale,'journal-changed');
    const remaining=await b.evaluate(async()=>{const {j,input}=window.releaseFixture;try{await j.reserve(input);return 'lost';}catch(e){return e.message;}});
    assert.equal(remaining,'pending-exists');
   }finally{await a.close();await b.close();}
  });
  await t.test('1.5C journal release: changed scope, stale session and corrupt record preserve lock',async()=>{
   const p=await context.newPage();
   try{
    await p.goto(base+'/lab/journal-test');
    const result=await p.evaluate(async({user,baseInput})=>{
     const {createBrowserJournal}=await import('/lab/journal-module.mjs');
     const original=Object.freeze({status:'ready',user:Object.freeze(user)});let state=original;
     const listeners=new Set(),controller={getSnapshot:()=>state,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
     const set=s=>{state=s;for(const fn of listeners)fn();};
     const name='journal-release-session',j=createBrowserJournal({controller,name,releaseLab:true});
     const input={...baseInput,requestId:'F_'+'E'.repeat(22)+'_3_'+'F'.repeat(43)};
     const proof={status:'cancelled',requestId:input.requestId,releaseConfirmed:true,slotState:'empty',nextIntentPossible:true,snapshot:{revision:1,views:{collections:{},event:null,round:{},history:{},battles:{}}}};
     await j.provision();await j.reserve(input);
     let calls=0;const cb=async()=>{calls++;return proof;};
     set({status:'ready',user:{...user,membershipVersion:user.membershipVersion+1}});const changed=await j.reconcileRelease(cb);
     set({status:'ready',user:{...user,uid:'other-release-user'}});const other=await j.reconcileRelease(cb);
     set(original);
     let entered,deliver;const start=new Promise(r=>entered=r),hold=new Promise(r=>deliver=r);
     const delayed=j.reconcileRelease(async()=>{entered();await hold;return proof;}).catch(e=>e.message);
     await start;set({status:'signed-out',user:null});set(Object.freeze({status:'ready',user:Object.freeze({...user})}));deliver();
     const stale=await delayed;
     let retained;try{await j.reserve(input);retained=false;}catch(e){retained=e.message==='pending-exists';}
     // Synthetic corruption of the record schema, never an application cleanup.
     const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
     await new Promise((resolve,reject)=>{const tx=db.transaction('pending','readwrite');tx.objectStore('pending').put({uid:user.uid,actor:user,intent:input,recordVersion:2,nonce:'bad'});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();
     const corrupt=await j.reconcileRelease(cb).catch(e=>e.message);
     return {changed,other,stale,retained,corrupt,calls,listeners:listeners.size};
    },{user:journalScope,baseInput:journalInput});
    assert.deepEqual(result,{changed:{status:'quarantined'},other:{status:'empty-blocked'},stale:'session-changed',retained:true,corrupt:'journal-corrupt',calls:0,listeners:0});
   }finally{await p.close();}
  });
  assert.equal(await page.getByText('fake admin',{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.getByRole('button',{name:'Wyloguj'}).click();
  await page.getByRole('heading',{name:'Logowanie'}).waitFor();
  await page.getByLabel('Nick',{exact:true}).fill('browser member');
  await page.getByLabel('Hasło',{exact:true}).fill(pw);
  await page.getByRole('button',{name:'Zaloguj się'}).click();
  await page.getByRole('heading',{name:'Sesja zweryfikowana'}).waitFor();
  await lab.revoke(ownerToken,invitation.uid);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByRole('heading',{name:'Logowanie'}).waitFor();
  await page.getByRole('alert').waitFor();
  assert.deepEqual(external.filter(u=>/firebase|googleapis|\/api\//i.test(u)),[]);
  assert.ok(requests.includes('profile'));
  await t.test('staff roles keep verified role but controls remain read-only at mobile widths',async()=>{
   for(const [nick,role,width] of [['browser deputy','zastepca',320],['browser owner','admin',430]]){
    await page.setViewportSize({width,height:800});
    await page.getByLabel('Nick',{exact:true}).fill(nick);await page.getByLabel('Hasło',{exact:true}).fill(pw);await page.getByRole('button',{name:'Zaloguj się'}).click();
    await page.getByText(role,{exact:true}).waitFor();await page.getByRole('button',{name:'Karta Demo Card',exact:true}).waitFor();
    assert.equal(await page.locator('.gm-dup').count(),0);assert.equal(await page.locator('.gm-deck-action').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.getByRole('button',{name:'ROZPISKA',exact:true}).click();await page.getByText('📋 Status wszystkich wysyłek',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:/Potwierdzam|Cofnij potwierdzenie|Archiwizuj|Podmień|Zamknij/}).count(),0);
    await page.getByRole('button',{name:'Walki',exact:true}).click();await page.getByRole('button',{name:'📜 Historia (1)',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:/Wgraj walkę|Wgraj ranking|Napraw i scal/}).count(),0);
    await page.getByRole('button',{name:'GANGI',exact:true}).click();
    await page.getByText('📈 Porównanie gangów',{exact:true}).waitFor();await page.getByText('Demo Rival',{exact:false}).first().waitFor();
    assert.equal(await page.getByText('💾 Kopia statystyk GANGI',{exact:true}).count(),0);
    await page.getByRole('button',{name:'📚 Historia sezonów',exact:true}).click();await page.getByText('Demo Old Rival',{exact:false}).first().waitFor();
    await page.getByRole('button',{name:'Historia wymian',exact:true}).click();await page.getByText('📜 Historia wymian',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:/Archiwizuj/}).count(),0);assert.equal(await page.evaluate(()=>localStorage.getItem('gang_historia_wymian')),'synthetic old history');
    await page.getByRole('button',{name:'RAPORT',exact:true}).click();await page.getByText('📋 Raport: jak komu idzie',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Kalendarz',exact:true}).click();await page.getByText('📅 Kalendarz eventów gangu',{exact:true}).waitFor();await page.getByText('Demo Calendar Event',{exact:true}).first().waitFor();
    assert.equal(await page.getByPlaceholder('Opis eventu...').count(),0);
    await page.getByRole('button',{name:'Diagnostyka',exact:true}).click();await page.getByText('🔒 Logi logowań',{exact:true}).waitFor();await page.getByText('Demo Login',{exact:true}).first().waitFor();
    assert.ok(!JSON.stringify(staffResponses.at(-1)).includes('PRIVATE-'));
    assert.equal(await page.getByRole('button',{name:/Zablokuj|Odblokuj/}).count(),0);
    await page.getByRole('button',{name:'Powiadomienia',exact:true}).click();await page.getByText('Demo Notification',{exact:true}).waitFor();await page.getByText('Demo Push',{exact:true}).waitFor();
    assert.ok(!JSON.stringify(staffResponses.at(-1)).includes('PRIVATE-'));
    await page.getByRole('button',{name:'Członkowie i katalog',exact:true}).click();await page.getByRole('heading',{name:'Członkowie i katalog – podgląd'}).waitFor();await page.getByText('1. Browser Member',{exact:true}).waitFor();
    await page.getByText('1. Demo Deck (1 kart)',{exact:true}).click();await page.getByText('Demo Card · złota',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:/Edytuj|Usuń|Dodaj|Zapisz/}).count(),0);
    if(role==='admin'){
     await page.getByRole('button',{name:'Konta',exact:true}).click();await page.getByRole('heading',{name:'Konta użytkowników – lider'}).waitFor();await page.getByText('browser pending',{exact:true}).waitFor();await page.getByText('browser revoked',{exact:true}).waitFor();
     assert.ok(staffResponses.at(-1).result.rows.every(r=>Object.keys(r).sort().join(',')==='nick,role,status,uid'));
     assert.equal(staffResponses.at(-1).result.rows.find(r=>r.nick==='browser pending').status,'pending');
     assert.equal(staffResponses.at(-1).result.rows.find(r=>r.nick==='browser revoked').status,'revoked');
     await page.getByRole('button',{name:'Audyt wymian',exact:true}).click();await page.getByRole('heading',{name:'Audyt wymian – lider'}).waitFor();await page.getByText('private demo audit — Browser Member',{exact:true}).waitFor();
     await page.locator('summary').filter({hasText:'Wpis 1'}).click();await page.getByText('Zamknął: private demo closer',{exact:true}).waitFor();
     await page.getByRole('button',{name:'Backup',exact:true}).click();await page.getByText('Demo Backup',{exact:true}).waitFor();
     assert.ok(!JSON.stringify(staffResponses.at(-1)).includes('PRIVATE_BACKUP'));
     assert.equal(await page.getByRole('button',{name:/Przywróć|Pobierz kopię|Usuń/}).count(),0);
    }else{
     for(const name of ['Backup','Konta','Audyt wymian'])assert.equal(await page.getByRole('button',{name,exact:true}).count(),0);
     const custom=await lab.login('browser deputy',pw);
     const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:custom,returnSecureToken:true})});
     assert.equal(r.status,200);const token=(await r.json()).idToken;
     for(const section of ['backups','accounts','audit']){const denied=await fetch(base+'/lab/session/staff',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({section})});assert.equal(denied.status,403);}
    }
    await page.getByRole('button',{name:'Wyloguj'}).click();await page.getByRole('heading',{name:'Logowanie'}).waitFor();
    assert.equal(await page.locator('.gm-view').count(),0);
   }
  });
  await t.test('late data response after logout cannot mount actual view',async()=>{
   holdData=true;
   await page.getByLabel('Nick',{exact:true}).fill('browser owner');await page.getByLabel('Hasło',{exact:true}).fill(pw);await page.getByRole('button',{name:'Zaloguj się'}).click();
   await page.getByText('Pobieranie zabezpieczonych danych…').waitFor();
   await new Promise((resolve,reject)=>{let n=0;const timer=setInterval(()=>{if(releaseData){clearInterval(timer);resolve();}else if(++n>200){clearInterval(timer);reject(Error('missing held response'));}},25);});
   await page.getByRole('button',{name:'Wyloguj'}).click();await page.getByRole('heading',{name:'Logowanie'}).waitFor();holdData=false;releaseData();
   assert.equal(await page.locator('.gm-view').count(),0);
  });
  assert.deepEqual(external.filter(u=>/firebase|googleapis|\/api\//i.test(u)),[]);
  assert.deepEqual(legacyApi,[]);
  assert.ok(requests.every(op=>['login','activate','profile','data','staff','outcome','command'].includes(op)));
  await context.close();
 }finally{await browser?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await lab.close();}
});
