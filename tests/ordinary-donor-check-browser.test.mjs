import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
test('members without spare cards: both states, one-tap receiver switch, real comparison',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await chromium.launch();const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 await page.goto(base+'/?view=donor-check');
 const panel=page.getByTestId('ordinary-no-duplicates'),table=page.getByTestId('ordinary-fair-trade');
 const row=name=>panel.locator('.ev4-fair-row').filter({has:page.getByText(name,{exact:true})});
 await panel.waitFor();
 assert.deepEqual(await panel.locator('.ev4-fair-row strong').allTextContents(),['Nowy','Zenek','BardzoDługiNickGracza']);
 assert.match(await row('Zenek').innerText(),/🔴 Brak złotych duplikatów/);
 assert.match(await row('BardzoDługiNickGracza').innerText(),/🟠 Ma 2 złote duplikaty, nikt nie potrzebuje/);
 const fairRow=table.locator('.ev4-fair-row').filter({has:page.getByText('Zenek',{exact:true})});
 assert.match(await fairRow.innerText(),/🔴 Brak duplikatów/);
 const compare=async()=>{await page.getByRole('button',{name:'Porównaj V1 i V4'}).click();await page.getByText('Obliczenia zakończone').waitFor({timeout:90000});await page.getByRole('button',{name:'Gracze',exact:true}).click();
  return page.locator('.fgm-v4-scroll tr').filter({has:page.getByRole('rowheader',{name:'Zenek',exact:true})}).locator('td').allTextContents();};
 const before=await compare();assert.ok(Number(before[0])+Number(before[1])>0,'receives a card while switched on');
 await panel.getByRole('button',{name:'Wyłącz z odbioru Zenek',exact:true}).click();
 assert.match(await row('Zenek').innerText(),/bez odbioru/);
 await page.getByText('Filtry wymiany (5 odbiorców / 6 nadawców)').waitFor();
 assert.equal(await panel.locator('.ev4-fair-row').count(),3);
 const after=await compare();assert.deepEqual([after[0],after[1]],['0','0']);
 await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  await page.setViewportSize({width,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' overflow');
  for(const b of await panel.locator('button').evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect(),t=b.previousElementSibling.getBoundingClientRect();return {h:r.height,gap:r.left-t.right,text:t.width};}))){assert.ok(b.h>=44&&b.gap>=0&&b.text>=100,width+JSON.stringify(b));}
  await panel.screenshot({path:`test-results/donor-check-${width}.png`});
 }
 await panel.getByRole('button',{name:'Przywróć odbiór Zenek',exact:true}).click();
 await page.getByText('Filtry wymiany (6 odbiorców / 6 nadawców)').waitFor();
 await panel.getByRole('button',{name:'Wyłącz z odbioru Zenek',exact:true}).click();
 await page.getByRole('button',{name:'Zmień rodzaj'}).click();
 await panel.getByText('📦 Nic nie wyślą · diamentowe').waitFor();
 await page.getByText('Filtry wymiany (6 odbiorców / 6 nadawców)').waitFor();
 assert.equal(await row('Zenek').count(),0,'has needed diamond spares');
 await page.getByRole('button',{name:'Zmień rolę'}).click();
 assert.equal(await panel.count(),0,'administrator only');
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
test('EVENT: same panel above FAIR TRADE, real worker, filters and roles',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await chromium.launch();const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 await page.goto(base+'/?view=eventv4fair');
 const panel=page.getByTestId('event-no-duplicates'),fair=page.getByTestId('event-fair-trade'),result=page.getByTestId('ev4-result');
 const run=async()=>{await page.getByRole('button',{name:'Generuj podgląd',exact:true}).click();await result.waitFor({timeout:60000});return result.getByText(/TEST \d → TEST 1$/).count();};
 await panel.getByText('📦 Nic nie wyślą · event').waitFor();
 assert.deepEqual(await panel.locator('.ev4-fair-row strong').allTextContents(),['TEST 1']);
 assert.match(await panel.innerText(),/🔴 Brak duplikatów/);
 assert.match(await fair.locator('.ev4-fair-row').filter({hasText:'TEST 1'}).innerText(),/🔴 Brak duplikatów/);
 assert.ok(await page.evaluate(()=>!!(document.querySelector('[data-testid="event-no-duplicates"]').compareDocumentPosition(document.querySelector('[data-testid="event-fair-trade"]'))&Node.DOCUMENT_POSITION_FOLLOWING)));
 assert.equal(await run(),2,'receives two cards while switched on');
 await panel.getByRole('button',{name:'Wyłącz z odbioru TEST 1',exact:true}).click();
 assert.equal(await result.count(),0,'old preview is discarded');
 await page.getByText('Filtry wymiany (7 odbiorców / 8 nadawców)').waitFor();
 assert.match(await panel.innerText(),/bez odbioru/);
 assert.equal(await run(),0,'switched-off member receives nothing');
 await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  await page.setViewportSize({width,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' overflow');
  const box=await panel.locator('button').first().boundingBox();assert.ok(box.height>=44&&box.x+box.width<=width,width+JSON.stringify(box));
  await panel.screenshot({path:`test-results/event-donor-check-${width}.png`});
 }
 await panel.getByRole('button',{name:'Przywróć odbiór TEST 1',exact:true}).click();
 await page.getByText('Filtry wymiany (8 odbiorców / 8 nadawców)').waitFor();
 assert.equal(await run(),2);
 await page.getByLabel('Rola',{exact:true}).selectOption('zastepca');assert.equal(await panel.count(),0,'administrator only');
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
