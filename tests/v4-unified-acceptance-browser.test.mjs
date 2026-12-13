import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
test('unified standalone V4.1: actual workers, both summary types and EVENT active UI on four widths',async()=>{
 const file=resolve('build-v4-unified-acceptance/FAMILY-V4-1-UNIFIED.html'),url=pathToFileURL(file).href,html=await readFile(file,'utf8');
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com/);
 const browser=await chromium.launch();
 try{await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  const context=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))requests.push(r.url())});
  await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.violatedDirective))});
  page.on('dialog',d=>d.accept());await page.goto(url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const summary=page.getByTestId('unified-summary').first();
  await click('Generuj podgląd');await page.getByText('Podgląd gotowy',{exact:true}).waitFor();await summary.waitFor();
  assert.equal(await summary.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  assert.ok(await summary.getByText(/KOMPLET/).count()>0);
  await click('Porównaj z V1');await page.locator('.unified-compare').waitFor({timeout:50000});
  await page.getByText('Rozpiska i korzyści V1',{exact:true}).click();assert.equal(await page.getByTestId('unified-summary').count(),2);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' EVENT overflow');
  await page.screenshot({path:'test-results/v4-unified-event-'+width+'.png',fullPage:true});
  await click('Opublikuj EVENT V4');await page.getByTestId('ev4-active').waitFor();
  const progress=page.getByRole('progressbar',{name:'Postęp wysyłek'});assert.equal(await progress.getAttribute('aria-valuenow'),'0');
  await page.getByRole('combobox',{name:'Rola EVENT V4'}).selectOption('czlonek');
  const confirm=page.getByRole('button',{name:'Potwierdź wysyłkę',exact:true});assert.equal(await confirm.count(),1);await confirm.click();
  await page.locator('[data-testid^="ev4-active-row-"][data-state="sent"]').first().waitFor();assert.equal(await progress.getAttribute('aria-valuenow'),'1');
  assert.equal(await page.getByRole('button',{name:'Podmień',exact:true}).count(),0);
  await page.getByRole('combobox',{name:'Rola EVENT V4'}).selectOption('admin');
  assert.equal(await page.locator('[data-testid^="ev4-active-row-"][data-state="sent"]').getByRole('button').count(),0);
  assert.equal(await page.getByRole('button',{name:/Cofnij|Archiwizuj/}).count(),0);
  const pending=page.locator('[data-testid^="ev4-active-row-"][data-state="pending"]');
  assert.equal(await pending.first().getByRole('button',{name:'Usuń',exact:true}).textContent(),'✕');
  assert.equal(await pending.first().getByRole('button',{name:'Podmień',exact:true}).textContent(),'🔄 Podmień');
  assert.equal(await pending.first().getByRole('button',{name:/Potwierdź za/}).textContent(),'⏳');
  let replaced=false;for(let i=0;i<await pending.count()&&!replaced;i++){const row=pending.nth(i);await row.getByRole('button',{name:'Podmień',exact:true}).click();const options=page.getByTestId('ev4-alternatives').getByRole('button',{name:'✓ Wybierz',exact:true});if(await options.count()){await options.first().click();await page.waitForFunction(()=>document.querySelector('[data-testid="ev4-fixture-writes"]').textContent==='3');replaced=true;}else await row.getByRole('button',{name:'Podmień',exact:true}).click();}
  assert.equal(replaced,true);const count=await pending.count();await pending.first().getByRole('button',{name:'Usuń',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-testid="ev4-fixture-writes"]').textContent==='4');assert.equal(await pending.count(),count-1);
  assert.equal(await page.getByTestId('ev4-fixture-owned').textContent(),'1');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' active overflow');
  await page.screenshot({path:'test-results/v4-unified-active-'+width+'.png',fullPage:true});
  await click('Zamknij wymianę');await page.getByText('Historia wymian (symulacja)',{exact:true}).waitFor();
  await click('Zwykłe V4');await click('Porównaj V1 i V4');await page.getByText('Obliczenia zakończone',{exact:true}).waitFor({timeout:60000});
  await page.getByText('🏆 Po tej wymianie gang zamknie — V4',{exact:true}).waitFor();
  assert.ok(await summary.getByText(/KOMPLET/).count()>0);assert.ok(await summary.getByText(/AMMO/).count()>0);
  await page.getByText('Podsumowanie V1',{exact:true}).click();await page.getByText('👥 Podsumowanie odbiorców — V1',{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' ordinary overflow');
  await page.screenshot({path:'test-results/v4-unified-ordinary-'+width+'.png',fullPage:true});
  await page.getByRole('button',{name:/^V4 • /}).click();await click('Opublikuj wybraną rozpiskę');await page.getByText('Opublikowano V4',{exact:true}).waitFor();
  await click('Zamknij testową rozpiskę');await page.getByRole('combobox',{name:'Typ zwykłej wymiany'}).selectOption('złote');
  await click('Porównaj V1 i V4');await page.getByText('Obliczenia zakończone',{exact:true}).waitFor({timeout:60000});await summary.waitFor();assert.ok(await summary.getByText(/KOMPLET/).count()>0);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(await page.evaluate(()=>window.cspErrors||[]),[]);
  await context.close();
 }
 }finally{await browser.close()}
});
