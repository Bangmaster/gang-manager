import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createAuthLab} from './auth-lab.mjs';
test('SECURE SESSION browser: real login screen, activation, trusted role, logout and no legacy fallback',async t=>{
 const lab=createAuthLab(),{auth,bootstrapOwner,stageSecureCore}=lab.fixture;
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
     else if(op==='data'&&exact(b,['section'])&&/^Bearer /.test(req.headers.authorization||'')){dataSections.push(b.section);result=await lab.readSecureApp(req.headers.authorization.slice(7),{section:b.section});dataResponses.push(result);if(holdData)await new Promise(r=>{releaseData=r;});}
     else throw Error('bad request');
     res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(result));return;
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
  assert.ok(requests.every(op=>['login','activate','profile','data'].includes(op)));
  await context.close();
 }finally{await browser?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await lab.close();}
});
