import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
test('standalone EVENT V4 acceptance: actual lifecycle, offline, four mobile widths',async()=>{
 const file=resolve('build-event-v4-smart-import-acceptance/FAMILY-EVENT-V4-SMART-IMPORT-ACCEPTANCE.html'),url=pathToFileURL(file).href,html=await readFile(file,'utf8');
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com/);
 const browser=await chromium.launch();
 try{await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  const context=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],requests=[],csp=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))requests.push(r.url())});
  await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.violatedDirective))});
  page.on('dialog',d=>d.accept());await page.goto(url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const publish=page.getByRole('button',{name:'Opublikuj EVENT V4',exact:true});
  const writes=page.getByTestId('ev4-fixture-writes'),owned=page.getByTestId('ev4-fixture-owned'),history=page.getByTestId('ev4-fixture-history');
  const run=async()=>{await click('Generuj podgląd');await page.getByText('Podgląd gotowy',{exact:true}).waitFor();await publish.waitFor();assert.equal(await publish.isEnabled(),true)};
  await run();assert.equal(await writes.textContent(),'0');assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  await page.getByText('Symulacja awarii i nieaktualnych danych',{exact:true}).click();
  await click('Zmień źródło potwierdzeń');assert.equal(await publish.count(),0);await run();
  await click('Gotowość EVENT: TAK');assert.equal(await publish.count(),0);await click('Gotowość EVENT: NIE');await run();
  await click('Odrzuć następny zapis');await publish.click();await page.getByText(/Symulowany błąd zapisu/).waitFor();assert.equal(await writes.textContent(),'0');await run();await publish.click();
  await page.getByTestId('ev4-active').waitFor();assert.equal(await writes.textContent(),'1');assert.equal(await owned.textContent(),'0');
  const role=page.getByRole('combobox',{name:'Rola EVENT V4'}),rows=page.locator('[data-testid^="ev4-active-row-"]');
  const first=await rows.first().getAttribute('data-donor');
  await role.selectOption('czlonek');await page.getByRole('combobox',{name:'Gracz testowy'}).selectOption({label:first});
  const confirm=page.getByRole('button',{name:'Potwierdź wysyłkę',exact:true});
  assert.equal(await confirm.count(),1);assert.equal(await page.getByRole('button',{name:'Podmień',exact:true}).count(),0);
  await click('Gotowość gangu: TAK');assert.equal(await confirm.isEnabled(),false);await click('Gotowość gangu: NIE');
  await click('Konflikt następnego zapisu');await confirm.click();await page.getByText(/Rozpiska zmieniła się/).waitFor();assert.equal(await owned.textContent(),'0');
  await confirm.click();await page.locator('[data-testid^="ev4-active-row-"][data-state="sent"]').first().waitFor();assert.equal(await owned.textContent(),'1');assert.equal(await confirm.count(),0);assert.equal(await writes.textContent(),'2');
  await role.selectOption('zastepca');assert.equal(await page.locator('[data-testid^="ev4-active-row-"][data-state="sent"]').getByRole('button').count(),0);
  // Try a real valid alternative receiver through the actual replacement UI.
  const pending=page.locator('[data-testid^="ev4-active-row-"][data-state="pending"]');let replaced=false;
  for(let i=0;i<await pending.count()&&!replaced;i++){
   const row=pending.nth(i);await row.getByRole('button',{name:'Podmień',exact:true}).click();
   const options=page.getByTestId('ev4-alternatives').getByRole('button',{name:'✓ Wybierz',exact:true});
   if(await options.count()){await options.first().click();await page.waitForFunction(()=>document.querySelector('[data-testid="ev4-fixture-writes"]').textContent==='3');replaced=true;}
   else await row.getByRole('button',{name:'Podmień',exact:true}).click();
  }
  assert.equal(replaced,true,'no valid replacement');assert.equal(await owned.textContent(),'1');
  const count=await rows.count();await pending.first().getByRole('button',{name:'Usuń',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-testid="ev4-fixture-writes"]').textContent==='4');
  assert.equal(await rows.count(),count-1);assert.equal(await owned.textContent(),'1');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  await page.screenshot({path:'test-results/event-v4-smart-import-acceptance-'+width+'.png',fullPage:true});
  await click('Zakończ i archiwizuj');await page.getByRole('button',{name:'Generuj podgląd'}).waitFor();assert.equal(await history.textContent(),'1');assert.equal(await writes.textContent(),'5');assert.equal(await owned.textContent(),'1');
  await page.locator('details.ev4-row').first().locator('summary').click();await page.getByText(/Zamknięta niepełna/).waitFor();await page.getByText(/replace · TEST ZASTĘPCA/).waitFor();await page.getByText(/remove · TEST ZASTĘPCA/).waitFor();
  await click('Reset testera');assert.equal(await history.textContent(),'0');assert.equal(await owned.textContent(),'0');assert.equal(await writes.textContent(),'0');
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(await page.evaluate(()=>window.cspErrors||[]),[]);
  await context.close();
 }
 }finally{await browser.close()}
});

test('combined offline acceptance: real importer, stale preview, round guard, paired restore and circle transition',async()=>{
 const file=resolve('build-event-v4-smart-import-acceptance/FAMILY-EVENT-V4-SMART-IMPORT-ACCEPTANCE.html'),url=pathToFileURL(file).href;
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const context=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block',acceptDownloads:true});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))requests.push(r.url())});
  await page.addInitScript(()=>{window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.violatedDirective))});
  page.on('dialog',d=>d.accept());await page.goto(url);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const publish=page.getByRole('button',{name:'Opublikuj EVENT V4',exact:true}),input=page.getByLabel('Wczytaj wynik eventowy');
  const writes=page.getByTestId('ev4-fixture-writes'),owned=page.getByTestId('ev4-fixture-owned'),backups=page.getByTestId('combined-backups'),circle=page.getByTestId('combined-circle');
  const run=async()=>{await click('Generuj podgląd');await page.getByText('Podgląd gotowy',{exact:true}).waitFor();await publish.waitFor();};
  const sample=async name=>{const [dl]=await Promise.all([page.waitForEvent('download'),click(name)]);return {name:dl.suggestedFilename(),mimeType:'application/json',buffer:await readFile(await dl.path())};};
  const one=await sample('Pobierz fikcyjny raport (+1 karta)');
  await run();await input.setInputFiles(one);
  const save=page.getByRole('button',{name:'Zapisz 1 zmian eventowych (1 osób)',exact:true});await save.waitFor();
  await page.getByText('Symulacja awarii i nieaktualnych danych',{exact:true}).click();await click('Odrzuć następny zapis');await save.click();await page.getByText(/Symulowany błąd zapisu/).waitFor();
  assert.equal(await writes.textContent(),'0');assert.equal(await backups.textContent(),'0');assert.equal(await save.count(),0);assert.equal(await page.getByText('IMPORT ZWERYFIKOWANY',{exact:true}).count(),0);
  await input.setInputFiles(await sample('Pobierz fikcyjny raport (+1 karta)'));await save.waitFor();await save.click();await page.getByText('Zapisano 1 zmian eventowych.',{exact:true}).waitFor();await page.getByText('IMPORT ZWERYFIKOWANY',{exact:true}).waitFor();
  assert.equal(await writes.textContent(),'1');assert.equal(await backups.textContent(),'1');await click('Sprawdź ponownie (bez zapisu)');await page.getByText('STAN DANYCH ZGODNY',{exact:true}).waitFor();assert.equal(await writes.textContent(),'1');assert.equal(await backups.textContent(),'1');
  assert.equal(await owned.textContent(),'1');assert.equal(await backups.textContent(),'1');assert.equal(await publish.count(),0);
  await run();await publish.click();await page.getByTestId('ev4-active').waitFor();
  assert.equal(await input.isDisabled(),true);await click('Przywróć ostatnią kopię testową');await page.getByText(/Nie przywracamy backupu/).waitFor();assert.equal(await writes.textContent(),'2');
  await click('Zakończ i archiwizuj');await page.getByRole('button',{name:'Generuj podgląd'}).waitFor();
  await input.setInputFiles(one);await page.getByText(/Kolekcja zmieniła się od pobrania katalogu/).waitFor();
  await click('Przywróć ostatnią kopię testową');assert.equal(await owned.textContent(),'0');assert.equal(await backups.textContent(),'2');
  const next=await sample('Pobierz fikcyjny raport (nowy krąg)');await run();await input.setInputFiles(next);
  await page.getByText(/Krąg eventowy K1 → K2/).waitFor();await page.getByRole('button',{name:/Zapisz \d+ zmian eventowych/}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="combined-circle"]').textContent==='2');await page.getByText('IMPORT ZWERYFIKOWANY',{exact:true}).waitFor();assert.equal(await backups.textContent(),'3');assert.equal(await publish.count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);assert.deepEqual(await page.evaluate(()=>window.cspErrors||[]),[]);
  await context.close();
 }}finally{await browser.close()}
});
