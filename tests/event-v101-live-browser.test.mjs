import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {eventImportFixture} from './smart-import-event-fixture.mjs';
test('file-only live tester 4 widths, download exact catalogue, reject changed state, no requests',async()=>{
 const file=resolve('build-event-v101-live/FAMILY-EVENT-SCANNER-LIVE-TEST.html'),url=pathToFileURL(file).href,html=await readFile(file,'utf8');
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com/);
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const context=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block',acceptDownloads:true});
  const page=await context.newPage(),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))requests.push(r.url())});
  await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.violatedDirective))});
  await page.goto(url);
  const {main,event,scan}=eventImportFixture();main.talie=[];main.duplikaty={};
  const b={wersja:'2.0',data:scan.katalog_przed.data,main,event,chat:{private:'never export'}},a={...structuredClone(b),data:new Date().toISOString()};
  const upload=(id,data)=>page.locator('#'+id).setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await upload('before',b);await page.locator('#before-status.ok').waitFor();
  const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#catalog').click()]);const cat=JSON.parse(await readFile(await dl.path(),'utf8'));assert.equal(cat.eventImportVersion,1);assert.equal(cat.eventEpoch,event.eventEpoch);assert.equal(cat.data,b.data);assert.ok(!('chat' in cat));
  await upload('scan',scan);await page.locator('#scan-status.ok').waitFor();await upload('after',a);await page.locator('#after-status.ok').waitFor();await page.locator('#validate').click();await page.locator('#result.ok').waitFor();assert.match(await page.locator('#result').textContent(),/126 kart/);
  const [summary]=await Promise.all([page.waitForEvent('download'),page.locator('#summary').click()]);const raw=await readFile(await summary.path(),'utf8');assert.doesNotMatch(raw,/One|Two|never export/);assert.equal(JSON.parse(raw).sloty,126);
  a.event.eventEpoch='changed';await upload('after',a);await page.locator('#after-status.ok').waitFor();await page.locator('#validate').click();await page.locator('#result.bad').waitFor();assert.equal(await page.locator('#summary').isDisabled(),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator('#reset').click();assert.equal(await page.locator('#validate').isDisabled(),true);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(await page.evaluate(()=>window.cspErrors),[]);await context.close();
 }}finally{await browser.close()}
});
