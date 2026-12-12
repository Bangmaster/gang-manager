import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {demoFixture} from '../src/eventV4Demo.mjs';
test('single-file EVENT backup tester works on file URL offline, no network or publication',async()=>{
 const root=resolve('build-event-v4-offline'),name='FAMILY-EVENT-V4-OFFLINE.html';
 assert.deepEqual(await readdir(root),[name]);
 const file=resolve(root,name),html=await readFile(file,'utf8');
 assert.ok(html.includes("connect-src 'none'")&&html.includes("worker-src blob:")&&html.includes("default-src 'none'"));
 const d=demoFixture();
 const backup={wersja:'2.0',data:'2026-12-10T12:00:00Z',main:{czlonkowie:d.members,walki:d.walki,aktywnaWymiana:{typWymiany:'event',wymiany:[]}},event:d.eventData,chat:{privateTest:'NEVER DISPLAY'}};
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const context=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],network=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(/^https?:/i.test(req.url()))network.push(req.url());});
  await context.route('http://**/*',r=>r.abort());await context.route('https://**/*',r=>r.abort());
  await page.goto(pathToFileURL(file).href);
  const generate=page.getByRole('button',{name:'Generuj podgląd'}),result=page.getByTestId('ev4-result'),input=page.locator('input[type=file]');
  const load=async(b)=>input.setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(b))});
  const run=async()=>{await generate.click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();};
  assert.equal(await generate.count(),0);await load(backup);
  await page.getByText(/Backup poprawny strukturalnie/).waitFor();
  await page.getByText(/Istnieje aktywna rozpiska/).waitFor();
  assert.ok(await page.getByText(/Dane z pliku backupu/).count());
  assert.equal(await page.getByText(/Ostatnie migawki gangu i eventu potwierdzone/).count(),0);
  assert.equal(await page.getByText('NEVER DISPLAY').count(),0);
  await run();assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  await page.locator('.ev4-filters summary').click();const limit=page.getByRole('combobox',{name:'Limit TEST 1',exact:true});
  assert.deepEqual(await limit.locator('option').evaluateAll(options=>options.map(o=>o.value)),['auto','0','1','2','3','4']);
  await limit.selectOption('4');assert.equal(await result.count(),0);await run();assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  await limit.selectOption('3');assert.equal(await result.count(),0);await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Wyczyść filtry'}).click();await page.getByLabel('Ostatnia wymiana eventu').check();await run();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  assert.equal(await page.getByRole('button',{name:/Opublikuj|Potwierdzam|Zapisz/}).count(),0);
  // Deliberate probe: CSP must block a request before any network transport.
  const blocked=await page.evaluate(()=>new Promise(resolve=>{const t=setTimeout(()=>resolve(false),1500);document.addEventListener('securitypolicyviolation',e=>{if(e.effectiveDirective==='connect-src'){clearTimeout(t);resolve(true)}},{once:true});fetch('https://example.invalid/offline-probe').catch(()=>{});}));
  assert.equal(blocked,true,'CSP connect-src');
  await load({...backup,event:{...backup.event,eventEpoch:'legacy'}});await page.getByRole('alert').waitFor();assert.equal(await result.count(),0);assert.equal(await generate.count(),0);
  await load(backup);await run();await page.getByRole('button',{name:'Wyczyść dane'}).click();assert.equal(await result.count(),0);assert.equal(await generate.count(),0);assert.equal(await input.inputValue(),'');
  await page.reload();assert.equal(await generate.count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('EVENT V4 offline file PASS: '+width+'px');await context.close();
 }}finally{await browser.close()}
});
