import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
test('HISTORIA 2.0: season and archive switch together, confirmation totals, offline, roles, mobile widths',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch(process.env.FAMILY_TEST_CHROMIUM?{executablePath:process.env.FAMILY_TEST_CHROMIUM,args:['--no-sandbox']}:{});const base='http://127.0.0.1:'+server.address().port;await mkdir('test-results',{recursive:true});
  for(const width of [320,360,393,430]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[],external=[];
   page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort()});
   await page.goto(base+'/?view=history-season');
   const section=page.locator('.history-season'),click=name=>page.getByRole('button',{name,exact:true}).click(),count=()=>page.getByTestId('history-archive').count(),rounds=()=>page.getByTestId('history-rounds').innerText();
   const checkWidth=async()=>{assert.ok(await section.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1),width+' section overflow');assert.ok(await section.locator('.hs-panel,.hs-rank-row,.hs-kpis').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)),width+' card overflow');};
   assert.equal(await section.getByRole('button',{name:'Aktualny sezon'}).getAttribute('aria-pressed'),'true');assert.equal(await count(),3);assert.equal(await rounds(),'2');
   assert.equal(await page.getByTestId('history-confirmed').innerText(),'2 / 3');assert.equal(await page.getByTestId('history-rank-row').count(),3);
   assert.match(await page.getByTestId('history-rank-row').filter({hasText:'BardzoDługiNick'}).innerText(),/—/);
   assert.equal(await section.getByText('Kopia — poza statystykami',{exact:true}).count(),1);await checkWidth();
   await page.screenshot({path:'test-results/history-season-current-'+width+'.png',fullPage:true});
   await click('Cała historia');assert.equal(await count(),6);assert.equal(await rounds(),'5');assert.equal(await page.getByTestId('history-confirmed').innerText(),'4 / 5');
   await checkWidth();await page.screenshot({path:'test-results/history-season-all-'+width+'.png',fullPage:true});
   await section.getByLabel('Poprzednie sezony').selectOption('past:S1');assert.equal(await count(),1);assert.equal(await rounds(),'1');assert.equal(await section.getByText('💎 Diamentowe',{exact:true}).count(),1);
   await section.getByLabel('Poprzednie sezony').selectOption('past:S0');assert.equal(await count(),1);assert.match(await section.locator('.hs-period').innerText(),/brak daty początku/);
   await click('Aktualny sezon');await click('Stan sezonu');assert.match(await section.getByRole('status').innerText(),/Brak potwierdzonej daty/);assert.equal(await count(),0);
   await click('Cała historia');assert.equal(await count(),6);await click('Stan historii');assert.equal(await count(),0);assert.equal(await section.getByRole('button',{name:/Archiwizuj aktywną wymianę/}).isDisabled(),true);
   await click('Stan historii');await click('Stan sezonu');await click('Aktualny sezon');
   await click('Zmień rolę');assert.equal(await section.getByText('Opublikowano rozpiskę',{exact:false}).count(),0);await click('Zmień rolę');assert.equal(await section.getByText('Opublikowano rozpiskę',{exact:false}).count(),1);
   await section.getByRole('button',{name:/Archiwizuj aktywną wymianę/}).click();assert.equal(await page.getByTestId('history-action').innerText(),'archive');
   await section.getByRole('button',{name:'Usuń wpis historii'}).first().click();assert.equal(await page.getByTestId('history-action').innerText(),'remove:6');assert.equal(await count(),2);
   await click('Cała historia');assert.equal(await count(),5);await checkWidth();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
