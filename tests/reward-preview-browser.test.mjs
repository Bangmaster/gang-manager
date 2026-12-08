import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {rewardDemo} from '../src/rewardPreviewData.mjs';
test('REWARD preview actual workers, upload, invalidation, mobile layout and zero external requests',async()=>{
 const root=resolve('build');const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/'))throw Error('path');const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css'}[extname(p)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type});res.end(await readFile(p));}catch{res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await chromium.launch();const ctx=await browser.newContext({viewport:{width:393,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});const bad=[],errors=[];const page=await ctx.newPage();
  await ctx.route('**/*',r=>{const u=r.request().url();if(!u.startsWith(url+'/')||r.request().method()!=='GET'||new URL(u).pathname.startsWith('/api/')){bad.push(u);return r.abort();}return r.continue();});
  page.on('pageerror',e=>errors.push(e.message));await page.goto(url);const panel=page.getByRole('region',{name:'REWARD ENGINE LIVE PREVIEW'});await panel.getByRole('heading',{name:'REWARD ENGINE 2.0'}).waitFor();
  const go=panel.getByRole('button',{name:'Porównaj trzy algorytmy'}),status=panel.getByTestId('reward-status'),result=panel.getByTestId('reward-result'),kind=panel.getByLabel('Rodzaj wymiany'),file=panel.getByLabel('Wczytaj backup lub TIME MACHINE JSON');
  await go.click();await result.waitFor({timeout:65000});assert.match(await status.textContent(),/zakończone/);
  const explainer=panel.getByRole('region',{name:'DECISION EXPLAINER 1.0'});await explainer.waitFor();await explainer.getByText('Analiza graczy (',{exact:false}).click();await explainer.getByText('Analiza decyzji (',{exact:false}).click();await explainer.getByText('Analiza dawców:',{exact:false}).click();assert.ok(await explainer.locator('details[open]').count()>=4);
  for(const w of [320,360,393,430]){await page.setViewportSize({width:w,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await panel.getByLabel('Podgląd rozpiski').selectOption('v1');assert.ok(await panel.locator('.reward-rows li').count()>0);
  await kind.selectOption('diamentowe');assert.equal(await result.count(),0);await go.click();await result.waitFor({timeout:65000});
  await file.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')});await panel.getByRole('alert').waitFor();assert.equal(await go.isEnabled(),false);assert.equal(await result.count(),0);
  const doc={typ:'family-time-machine',wersja:1,snapshots:[{collection:rewardDemo().collection},{collection:rewardDemo().collection}]};
  await file.setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});await panel.getByLabel('Stan kolekcji').locator('option').nth(1).waitFor({state:'attached'});await panel.getByLabel('Stan kolekcji').selectOption('1');await go.click();await panel.getByRole('button',{name:'Anuluj porównanie'}).click();assert.match(await status.textContent(),/anulowane/);assert.equal(await result.count(),0);
  assert.equal(await panel.getByRole('button',{name:/opublikuj|zapisz|przywróć/i}).count(),0);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
