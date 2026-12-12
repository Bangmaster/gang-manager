import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
test('EVENT V4 live preview: readiness, filters, names, stale epoch, no write UI',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort()});
  await page.goto(base+'/?view=eventv4live');
  const generate=page.getByRole('button',{name:'Generuj podgląd'}),result=page.getByTestId('ev4-result');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const run=async()=>{await generate.click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();};
  assert.equal(await generate.count(),0);await click('Serwer EVENT');await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  assert.ok(await page.getByText(/Zaangażowanie neutralne/).count());
  await page.locator('.ev4-filters summary').click();
  const limit=page.getByRole('combobox',{name:'Limit TEST 1',exact:true});
  assert.equal(await limit.count(),1);assert.equal(await limit.inputValue(),'auto');
  assert.deepEqual(await limit.locator('option').evaluateAll(options=>options.map(o=>o.value)),['auto','0','1','2','3','4']);
  await limit.selectOption('4');assert.equal(await limit.inputValue(),'4');assert.equal(await result.count(),0);await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  await limit.selectOption('3');assert.equal(await limit.inputValue(),'3');assert.equal(await result.count(),0);await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),0);
  await page.getByLabel('Nadawca TEST 5',{exact:true}).uncheck();assert.equal(await result.count(),0);await run();
  await page.getByLabel('Odbiorca TEST 1',{exact:true}).uncheck();assert.equal(await result.count(),0);await run();
  await click('Wyczyść filtry');assert.equal(await limit.inputValue(),'auto');await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  await page.screenshot({path:'test-results/event-v4-live-'+width+'.png',fullPage:true});
  await click('Zmień nazwę');assert.equal(await result.count(),0);await run();await result.getByText(/TEST NOWY/).first().waitFor();
  await click('Cache EVENT');assert.equal(await result.count(),0);assert.equal(await generate.count(),0);
  await click('Potwierdź EVENT');await run();await click('Błąd EVENT');assert.equal(await generate.count(),0);
  await click('Potwierdź EVENT');await run();await click('Gotowość gangu');assert.equal(await generate.count(),0);await click('Gotowość gangu');await run();
  await click('Reset EVENT');assert.equal(await generate.count(),0);await click('Stara epoka');assert.equal(await generate.count(),0);
  await click('Potwierdź EVENT');await run();
  assert.equal(await page.getByRole('button',{name:/Opublikuj|Potwierdzam|Zapisz/}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
