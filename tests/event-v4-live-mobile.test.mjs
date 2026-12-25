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
  const limit=page.getByRole('combobox',{name:'Dokładnie TEST 1',exact:true});
  assert.equal(await limit.count(),1);assert.equal(await limit.inputValue(),'auto');
  assert.deepEqual(await limit.locator('option').evaluateAll(options=>options.map(o=>o.value)),['auto','0','1','2','3','4']);
  await limit.selectOption('4');assert.equal(await limit.inputValue(),'4');assert.equal(await result.count(),0);await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  await limit.selectOption('3');assert.equal(await limit.inputValue(),'3');assert.equal(await result.count(),0);await run();
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),0);
  await page.getByLabel('Nadawca TEST 5',{exact:true}).uncheck();assert.equal(await page.getByText('Zablokowana wysyłka',{exact:true}).count(),1);assert.equal(await result.count(),0);await run();
  await page.getByLabel('Odbiorca TEST 1',{exact:true}).uncheck();assert.equal(await page.getByText('Bez odbioru',{exact:true}).count(),1);assert.equal(await limit.isDisabled(),true);assert.equal(await result.count(),0);await run();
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
  await click('Gotowość historii');
  await page.getByText('Zaangażowanie (0/8 potwierdzonych)',{exact:true}).click();
  await page.getByRole('checkbox',{name:'TEST 2',exact:true}).check();
  await click('Potwierdzam ciągłość (1)');await page.getByText(/Uwzględnione zapisy WALK: 2\./).waitFor();await run();
  await click('Nowa walka');await page.getByText(/Uwzględnione zapisy WALK: 3\./).waitFor();assert.equal(await result.count(),0);await run();
  await click('Gotowość historii');assert.equal(await result.count(),0);await page.getByText(/Zaangażowanie neutralne/).waitFor();
  await page.goto(base+'/?view=eventv4fair');
  const fair=page.getByTestId('event-fair-trade'),near=fair.locator('.ev4-fair-row').filter({hasText:'TEST 1'});
  await fair.waitFor();await fair.getByText(/SMART BALANCE chroni liczbę domknięć/).waitFor();assert.ok((await near.textContent()).includes('3 bez kart'));assert.ok((await near.textContent()).includes('Brakuje 6 kart'));
  await run();await near.getByText(/krąg przygotowany w podglądzie/).waitFor();
  assert.ok((await near.textContent()).includes('Przydzielono 2'));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px FAIR TRADE overflow');
  await page.screenshot({path:'test-results/event-fair-trade-'+width+'.png',fullPage:true});
  await page.getByLabel('Ostatnia wymiana eventu').check();assert.equal(await result.count(),0);await fair.getByText(/przygotowanie kręgów wyłączone/).waitFor();
  await page.getByLabel('Rola',{exact:true}).selectOption('zastepca');assert.equal(await fair.count(),0);
  await page.getByLabel('Rola',{exact:true}).selectOption('admin');await fair.waitFor();await click('Stan historii');await fair.getByText(/Brak potwierdzonej historii/).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});

test('EVENT V4 membership memory: server-backed UI fixture persists across reload, rejects failure, revokes on rename',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;
 for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort()});
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const panel=n=>page.getByText('Zaangażowanie ('+n+'/8 potwierdzonych)',{exact:true});
  await page.goto(base+'/?view=eventv4memory');await panel(0).click();
  await page.getByRole('checkbox',{name:'TEST 2',exact:true}).check();
  await click('Następny zapis odrzucony');await click('Potwierdzam ciągłość (1)');
  await page.getByText('Symulowany błąd zapisu',{exact:true}).waitFor();await panel(0).waitFor();
  await click('Potwierdzam ciągłość (1)');await panel(1).waitFor();
  await page.getByText(/Uwzględnione zapisy WALK: 2\./).waitFor();
  await click('Przełącz widok');assert.equal(await panel(1).count(),0);await click('Przełącz widok');await panel(1).waitFor();
  await page.reload();await panel(1).waitFor();await panel(1).click();await page.getByText(/Uwzględnione zapisy WALK: 2\./).waitFor();
  await click('Gotowość serwera');assert.equal(await page.getByRole('button',{name:'Generuj podgląd'}).count(),0);await click('Gotowość serwera');await panel(1).waitFor();
  await click('Zmień tożsamość');await panel(0).waitFor();await page.getByText(/Zaangażowanie neutralne/).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});

test('EVENT V4 end-to-end mobile: frozen preview, explicit publish, one member confirmation, admin close',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(bytes)}catch{if(!res.headersSent)res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort()});
  page.on('dialog',d=>d.accept());await page.goto(base+'/?view=eventv4e2e');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const publish=page.getByRole('button',{name:'Opublikuj EVENT V4',exact:true});
  const result=page.getByTestId('ev4-result'),writes=page.getByTestId('ev4-fixture-writes'),owned=page.getByTestId('ev4-fixture-owned');
  const run=async()=>{await click('Generuj podgląd');await page.getByText('Podgląd gotowy',{exact:true}).waitFor();await publish.waitFor();assert.equal(await publish.isEnabled(),true);};
  assert.equal(await publish.count(),0);await run();assert.equal(await writes.textContent(),'0');
  await click('Zmień źródło potwierdzeń');assert.equal(await result.count(),0);await run();
  await click('Gotowość serwera');assert.equal(await publish.count(),0);await click('Gotowość serwera');await run();
  await click('Odrzuć następny zapis');await publish.click();await page.getByText(/Symulowany konflikt publikacji/).waitFor();assert.equal(await writes.textContent(),'0');assert.equal(await publish.isEnabled(),false);
  await run();await publish.click();await page.getByTestId('ev4-active').waitFor();assert.equal(await writes.textContent(),'1');assert.equal(await owned.textContent(),'0');
  const role=page.getByRole('combobox',{name:'Rola EVENT V4'});
  const audit=page.getByText('Historia operacji rozpiski (admin)',{exact:false});
  assert.equal(await audit.count(),1);
  assert.equal(await page.getByText(/Opublikowano rozpiskę/).count(),1);
  assert.equal(await page.getByRole('button',{name:/Archiwizuj aktywną wymianę/}).count(),0);
  assert.equal(await page.getByText(/EVENT V4 zostanie zarchiwizowany/).count(),1);
  await role.selectOption('czlonek');assert.equal(await audit.count(),0);
  const confirm=page.getByRole('button',{name:'Potwierdź wysyłkę',exact:true});
  assert.equal(await confirm.count(),1);assert.equal(await page.getByRole('button',{name:'Podmień',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Zakończ i archiwizuj',exact:true}).count(),0);
  await click('Gotowość serwera');assert.equal(await confirm.isEnabled(),false);await click('Gotowość serwera');
  await click('Odrzuć następny zapis');await confirm.click();await page.getByText(/Symulowany błąd zapisu/).waitFor();assert.equal(await owned.textContent(),'0');assert.equal(await writes.textContent(),'1');
  await confirm.click();await page.locator('[data-testid^="ev4-active-row-"][data-state="sent"]').first().waitFor();assert.equal(await confirm.count(),0);assert.equal(await owned.textContent(),'1');assert.equal(await writes.textContent(),'2');
  assert.equal(await page.getByRole('button',{name:/Cofnij|Potwierdź odbiór/}).count(),0);
  await role.selectOption('admin');assert.equal(await audit.count(),1);
  assert.equal(await page.getByText(/Potwierdzono wysyłkę/).count(),1);
  assert.equal(await page.getByText(/Potwierdzenia bez zgodnego logu/).count(),0);
  const auditFilter=page.locator('select').filter({has:page.locator('option[value="potwierdzenie"]')});
  await auditFilter.selectOption('potwierdzenie');assert.equal(await page.getByText(/Opublikowano rozpiskę/).count(),0);
  await auditFilter.selectOption('all');assert.equal(await page.getByText(/Opublikowano rozpiskę/).count(),1);
  await role.selectOption('zastepca');assert.equal(await audit.count(),0);const sent=page.locator('[data-testid^="ev4-active-row-"][data-state="sent"]');assert.equal(await sent.getByRole('button').count(),0);
  const pending=page.locator('[data-testid^="ev4-active-row-"][data-state="pending"]').first();await pending.getByRole('button',{name:'Podmień',exact:true}).click();
  await page.getByTestId('ev4-alternatives').waitFor();await pending.getByRole('button',{name:'Podmień',exact:true}).click();assert.equal(await page.getByTestId('ev4-alternatives').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  await page.screenshot({path:'test-results/event-v4-active-'+width+'.png',fullPage:true});
  await click('Zakończ i archiwizuj');await page.getByRole('button',{name:'Generuj podgląd'}).waitFor();assert.equal(await page.getByTestId('ev4-fixture-history').textContent(),'1');assert.equal(await owned.textContent(),'1');assert.equal(await writes.textContent(),'3');
  assert.equal(await page.getByText('🎉 EVENT V4',{exact:true}).count(),1);assert.equal(await audit.count(),0);
  await role.selectOption('admin');assert.equal(await audit.count(),1);assert.equal(await page.getByText(/Potwierdzono wysyłkę/).count(),1);assert.equal(await page.getByText(/Opublikowano rozpiskę/).count(),1);
  await role.selectOption('czlonek');assert.equal(await audit.count(),0);assert.equal(await page.getByText('🎉 EVENT V4',{exact:true}).count(),1);
  await page.goto(base+'/?view=eventv4history');
  for(const label of ['⭐ Złote','💎 Diamentowe','🎉 EVENT','🎉 EVENT V4'])assert.equal(await page.getByText(label,{exact:true}).count(),1);
  await page.getByRole('button',{name:/Archiwizuj aktywną wymianę/}).click();assert.equal(await page.getByTestId('history-fixture-archives').textContent(),'1');
  await click('Uszkodzona rozpiska');assert.equal(await page.getByRole('button',{name:/Archiwizuj aktywną wymianę/}).count(),0);
  await page.getByText(/Nieobsługiwana lub uszkodzona rozpiska/).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px history overflow');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
