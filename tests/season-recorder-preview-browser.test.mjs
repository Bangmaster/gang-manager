import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {demoInventory} from '../src/seasonRecorderPreview.mjs';
import {verifySeasonExport} from '../src/seasonRecorderSafety.mjs';
test('RECORDER: responsive isolated preview, real download and read-back, no API or writes',async()=>{
 const root=resolve('build');const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/'))throw Error('path');const type={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'}[extname(p)]||'application/octet-stream';const data=await readFile(p);res.writeHead(200,{'Content-Type':type});res.end(data);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await chromium.launch();
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'block'});
  const external=[],writes=[],errors=[],api=[];const page=await ctx.newPage();
  await ctx.route('**/*',r=>{const u=r.request().url();if(!u.startsWith(url+'/')){external.push(u);return r.abort();}if(r.request().method()!=='GET')writes.push(r.request().method());if(new URL(u).pathname.startsWith('/api/')){api.push(u);return r.abort();}return r.continue();});
  page.on('pageerror',e=>errors.push(e.message));await page.goto(url);await page.getByRole('heading',{name:'SEASON RECORDER',exact:true}).waitFor();
  const selector=page.getByLabel('Symulowany stan recordera'),btn=page.getByRole('button',{name:'Pobierz archiwum JSON'}),file=page.getByLabel('Wybierz zapisany plik JSON do weryfikacji');
  for(const width of [320,360,390,393,430]){
   await page.setViewportSize({width,height:844});
   for(const mode of ['normal','warning','limit','error','disabled','archive']){
    await selector.selectOption(mode);
    assert.equal(await btn.isEnabled(),mode==='archive');assert.equal(await file.isEnabled(),mode==='archive');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   }
  }
  await page.setViewportSize({width:390,height:844});
  await selector.selectOption('warning');assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'8');
  await selector.selectOption('limit');assert.equal(await page.getByRole('progressbar').getAttribute('aria-valuenow'),'10');
  await selector.selectOption('archive');
  const [dl]=await Promise.all([page.waitForEvent('download'),btn.click()]);
  const path=await dl.path(),json=await readFile(path,'utf8');
  assert.equal(verifySeasonExport(json,demoInventory()).recordCount,93);
  await file.setInputFiles({name:dl.suggestedFilename(),mimeType:'application/json',buffer:Buffer.from(json)});
  await page.getByRole('status').filter({hasText:'Archiwum zgodne'}).waitFor();
  await file.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await page.getByRole('status').filter({hasText:'Weryfikacja odrzucona'}).waitFor();
  await file.setInputFiles({name:'changed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...JSON.parse(json),recordCount:92}))});
  await page.getByRole('status').filter({hasText:'Weryfikacja odrzucona'}).waitFor();
  await selector.selectOption('normal');assert.equal(await page.getByRole('status').count(),0);
  const lab=page.getByRole('region',{name:'RECORDER LIFECYCLE LAB'}),scenario=lab.getByLabel('Scenariusz cyklu życia'),run=lab.getByRole('button',{name:'Uruchom symulację'}),res=lab.getByTestId('lifecycle-result');
  for(const mode of ['normal','cancel','confirmed','edit','replace','offline','ack','unknown','crash','journal','permission','disabled','rollover','event']){
   await scenario.selectOption(mode);await run.click();await res.waitFor();
   assert.match(await res.textContent(),mode==='confirmed'?/Anulowanie odrzucone/:/Operacja domenowa/);
   if(mode==='offline'||mode==='ack'||mode==='unknown'){await lab.getByRole('button',{name:'Symuluj ponowne uruchomienie'}).click();await lab.getByRole('button',{name:'Odzyskaj maks. 3 zapisy demo'}).click();await res.getByText('Historia zgodna',{exact:true}).waitFor();}
   for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  }
  assert.equal(await page.getByRole('button',{name:/usuń|kasuj|resetuj|przywróć/i}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(api,[]);assert.deepEqual(external,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
