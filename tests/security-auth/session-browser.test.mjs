import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createAuthLab} from './auth-lab.mjs';
test('SECURE SESSION browser: real login screen, activation, trusted role, logout and no legacy fallback',async()=>{
 const lab=createAuthLab(),{auth,member}=lab.fixture;
 const root=resolve('build'),pw='synthetic mobile passphrase 2026',requests=[];
 let browser,server;
 const exact=(b,keys)=>b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k)&&typeof b[k]==='string');
 try{
  await member('browser-owner-fixture').set({active:true,role:'admin',version:1,nick:'browser owner'});
  const custom=await auth.createCustomToken('browser-owner-fixture',{familyVersion:1});
  const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:custom,returnSecureToken:true})});
  assert.equal(response.status,200);
  const ownerToken=(await response.json()).idToken;
  const invitation=await lab.invite(ownerToken,'browser member','member');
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
  const page=await context.newPage(),external=[];
  await page.route('**/*',route=>{
   const u=route.request().url();
   if(u.startsWith(base+'/')||u.startsWith('http://127.0.0.1:9099/'))return route.continue();
   external.push(u);return route.abort();
  });
  await page.addInitScript(()=>{localStorage.setItem('gang_user',JSON.stringify({login:'fake admin',rola:'admin'}));});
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
  await context.close();
 }finally{await browser?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}await lab.close();}
});
