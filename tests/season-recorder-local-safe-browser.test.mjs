import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
test('LOCAL SAFE: real browser shutdown, restart, duplicate ack, concurrent tabs and corrupt storage',async()=>{
 const root=resolve('build'),profile=await mkdtemp(join(tmpdir(),'family-local-safe-'));
 const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/'))throw Error('path');const type={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'}[extname(p)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type});res.end(await readFile(p));}catch{res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;let ctx;const violations=[],errors=[];
 const start=async()=>{ctx=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:390,height:844},serviceWorkers:'block'});await ctx.route('**/*',r=>{if(!r.request().url().startsWith(url+'/')||r.request().method()!=='GET'||new URL(r.request().url()).pathname.startsWith('/api/')){violations.push(r.request().url());return r.abort();}return r.continue();});};
 const load=async(p)=>{p.on('pageerror',e=>errors.push(e.message));await p.goto(url);const lab=p.getByRole('region',{name:'FAMILY LOCAL SAFE LAB'});await lab.getByTestId('local-pending').waitFor();return lab;};
 // Dispatch simultaneous clicks without switching focused browser tabs, which would trigger refresh.
 const both=async(a,b,name)=>{const locs=[a,b].map(l=>l.getByRole('button',{name}));await Promise.all(locs.map(l=>l.evaluate(el=>{if(el.disabled)throw Error('button unexpectedly disabled');el.click();})));};
 const counts=async(lab,p,r)=>{await lab.getByText('Kolejka: '+p+'/32',{exact:true}).waitFor();await lab.getByText('Potwierdzenia demo: '+r,{exact:true}).waitFor();};
 try{
  await start();let p=ctx.pages()[0],lab=await load(p);
  await counts(lab,0,0);await lab.getByRole('button',{name:'Zapisz w trwałej kolejce'}).click();await counts(lab,1,0);
  await ctx.close();ctx=null;
  await start();p=ctx.pages()[0];lab=await load(p);await counts(lab,1,0);
  await lab.getByRole('button',{name:'Symuluj zapis bez potwierdzenia'}).click();await counts(lab,1,1);
  await ctx.close();ctx=null;
  await start();p=ctx.pages()[0];lab=await load(p);await counts(lab,1,1);
  await lab.getByRole('button',{name:'Odzyskaj maks. 3 rekordy lokalne'}).click();await counts(lab,0,1);assert.match(await lab.getByTestId('local-result').textContent(),/duplicate/);
  const p2=await ctx.newPage(),lab2=await load(p2);
  await lab.getByLabel('Rekord demo (dzień i faza)').selectOption('4');await lab2.getByLabel('Rekord demo (dzień i faza)').selectOption('4');
  await both(lab,lab2,'Zapisz w trwałej kolejce');
  await counts(lab,1,1);await counts(lab2,1,1);
  await both(lab,lab2,'Odzyskaj maks. 3 rekordy lokalne');
  await counts(lab,0,2);await counts(lab2,0,2);
  for(const width of [320,390,430]){await p.setViewportSize({width,height:844});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await p2.close();
  await p.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('family-recorder-local-safe-demo-v1',1);req.onsuccess=()=>{const db=req.result,tx=db.transaction('lab','readwrite');tx.objectStore('lab').put({version:999},'state');tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);};req.onerror=()=>reject(req.error);}));
  await lab.getByRole('button',{name:'Odczytaj magazyn'}).click();await lab.getByRole('alert').waitFor();assert.equal(await lab.getByRole('button',{name:'Zapisz w trwałej kolejce'}).isEnabled(),false);
  assert.equal(await p.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.open('family-recorder-local-safe-demo-v1',1);req.onsuccess=()=>{const db=req.result,tx=db.transaction('lab','readonly'),get=tx.objectStore('lab').get('state');get.onsuccess=()=>resolve(get.result.version);tx.oncomplete=()=>db.close();};req.onerror=()=>reject(req.error);})),999);
  assert.deepEqual(errors,[]);assert.deepEqual(violations,[]);
 }finally{await ctx?.close();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});}
});
