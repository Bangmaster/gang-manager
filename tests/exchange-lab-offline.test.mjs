import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {testOffline} from './family-tester-browser.mjs';
const fit=async(page,w)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),w+'px active state overflow');
test('LAB offline: real generator export, import, exact same SHA replay, errors and clear at four widths',async()=>{
 await testOffline('exchange-lab',async(page,w,sha)=>{
  await page.getByText('Generator testowy',{exact:true}).click();await fit(page,w);
  await page.getByRole('button',{name:'Porównaj V1 i V4'}).click();const save=page.getByRole('button',{name:'Zapisz próbę do laboratorium'});await save.waitFor({timeout:60000});await fit(page,w);
  const [download]=await Promise.all([page.waitForEvent('download'),save.click()]);const buffer=await readFile(await download.path());const data=JSON.parse(buffer.toString());assert.equal(data.format,'family-exchange-lab');assert.equal(data.build.sourceSha,sha);assert.equal(data.input.params.typWymiany,'złote');assert.ok(data.observed.v4.length>0);
  await page.getByText('Generator testowy',{exact:true}).click();const f=page.getByLabel('Pliki prób JSON');await f.setInputFiles([{name:'try.json',mimeType:'application/json',buffer},{name:'duplicate.json',mimeType:'application/json',buffer}]);await page.getByText('Wczytano: 1. Powtórki: 1.').waitFor();await page.getByText('Pliki: 2 • unikalne próby: 1',{exact:true}).waitFor();await fit(page,w);
  await page.getByRole('button',{name:'Porównaj próby'}).click();await page.getByRole('heading',{name:'Wynik porównania'}).waitFor({timeout:60000});await page.getByText('Ta sama wersja',{exact:true}).waitFor();await page.getByText('Próby: 1 • prognoza po wysyłkach',{exact:true}).waitFor();await fit(page,w);await page.getByText('Szczegóły porównania',{exact:true}).click();await fit(page,w);await page.screenshot({path:'test-results/exchange-lab-'+w+'.png',fullPage:true});
  await page.getByRole('button',{name:'Wyczyść dane'}).click();assert.equal(await page.getByRole('heading',{name:'Wynik porównania'}).count(),0);
  await f.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});await page.getByRole('alert').waitFor();await fit(page,w);assert.equal(await page.getByRole('button',{name:'Porównaj próby'}).isDisabled(),true);
  await page.getByRole('button',{name:'Wyczyść dane'}).click();await page.getByText('Generator testowy',{exact:true}).click();await page.locator('.lab-generator select').first().selectOption('diamentowe');await page.getByRole('button',{name:'Porównaj V1 i V4'}).click();await save.waitFor({timeout:60000});const [d]=await Promise.all([page.waitForEvent('download'),save.click()]);assert.equal(JSON.parse((await readFile(await d.path())).toString()).input.params.typWymiany,'diamentowe');await fit(page,w);
  assert.equal(await page.evaluate(()=>{try{return localStorage.length+sessionStorage.length;}catch{return 0;}}),0);
 });
});
