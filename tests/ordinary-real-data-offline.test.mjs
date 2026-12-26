import test from 'node:test';
import assert from 'node:assert/strict';
import {testOffline} from './family-tester-browser.mjs';
import {syntheticBackup} from './ordinary-real-data-fixture.mjs';
const fit=async(page,w)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),w+'px active state overflow');
const results=async(page,w)=>{
 await page.getByRole('heading',{name:'Wyniki porównania'}).waitFor({timeout:60000});
 assert.equal(await page.getByText('plan legalny wg wspólnego walidatora',{exact:false}).count(),3);
 await page.getByRole('heading',{name:'Kompromis SMART AMMO 1.1'}).waitFor();
 await page.getByText('Znalezione warianty',{exact:true}).click();await fit(page,w);
 await fit(page,w);
};
test('ordinary REAL DATA offline: imports, neutral gold/diamond, filters, expanded result, failure, clear on four widths',async()=>{
 await testOffline('ordinary-real-data',async(page,w)=>{
  await page.getByRole('button',{name:'Użyj próbki syntetycznej'}).click();
  await page.getByText('Próbka syntetyczna · 8 graczy',{exact:false}).waitFor();
  await page.getByText('Filtry i ręczne przydziały').click();await fit(page,w);
  await page.locator('.rd-player').filter({hasText:'Demo D1'}).getByLabel('Dawca').uncheck();
  await page.locator('.rd-player').filter({hasText:'Demo B'}).getByLabel('Limit').selectOption('1');
  await page.getByText('Filtry i ręczne przydziały').click();
  await page.getByRole('button',{name:'Porównaj V1 / V4 / kandydat'}).click();await page.getByText('Obliczanie…',{exact:true}).waitFor();await fit(page,w);await results(page,w);
  await page.getByText('Rozpiska — Kandydat V4',{exact:true}).click();await fit(page,w);
  await page.screenshot({path:'test-results/ordinary-real-data-'+w+'.png',fullPage:true});
  await page.getByLabel('Rodzaj wymiany').selectOption('diamentowe');
  await page.getByRole('button',{name:'Porównaj V1 / V4 / kandydat'}).click();await results(page,w);
  await page.getByRole('button',{name:'Wyczyść dane'}).click();
  const file=page.getByLabel('Import backupu JSON');
  await file.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await page.getByRole('alert').waitFor();await fit(page,w);
  await file.setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(syntheticBackup()))});
  await page.getByText('Backup lokalny · 8 graczy',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Porównaj V1 / V4 / kandydat'}).click();await results(page,w);
  await page.getByRole('button',{name:'Wyczyść dane'}).click();
  assert.equal(await page.getByRole('heading',{name:'Wyniki porównania'}).count(),0);
 });
});
