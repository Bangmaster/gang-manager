import test from 'node:test';
import assert from 'node:assert/strict';
import {testOffline} from './family-tester-browser.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import manifest from '../scripts/family-tester-config.cjs';
test('SMART BALANCE: real offline worker, twelve business scenarios, roles, final, history, four mobile widths',async()=>{
 const p=manifest.profiles['event-fair'],html=await readFile(p.output+'/'+p.filename,'utf8');
 assert.match(html,/worker-src blob:/);
 assert.ok(html.includes('sha256-'+createHash('sha256').update(html.match(/<script>([\s\S]*)<\/script>/)[1]).digest('base64')));
 await testOffline('event-fair',async(page,width)=>{
  const panel=page.getByTestId('event-fair-trade'),res=page.getByTestId('ev4-result');
  const player=id=>panel.locator('.ev4-fair-row').filter({hasText:'TEST '+id});
  const run=async()=>{await page.getByRole('button',{name:'Generuj podgląd',exact:true}).click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();};
  const choose=async kind=>{await page.getByLabel('Scenariusz',{exact:true}).selectOption(kind);assert.equal(await res.count(),0);};
  const rows=id=>res.locator('.ev4-row').filter({hasText:new RegExp('→ TEST '+id+'(?:\\D|$)')});
  await player(1).getByText(/Brakuje 6 kart/).waitFor();assert.match(await player(1).textContent(),/3 bez kart/);
  await run();await player(1).getByText(/Przydzielono 2.*krąg przygotowany/).waitFor();
  assert.equal(await rows(1).count(),2);assert.equal(await rows(2).count(),0);
  await page.screenshot({path:'test-results/event-fair-offline-'+width+'.png',fullPage:true});
  await choose('five');await run();await player(1).getByText(/Przydzielono 1.*krąg przygotowany/).waitFor();
  assert.equal(await rows(1).count(),1);assert.equal(await rows(2).count(),0);
  await page.getByLabel('Ostatnia wymiana eventu').check();await panel.getByText(/przygotowanie kręgów wyłączone/).waitFor();await run();assert.equal(await rows(2).count(),1);
  const tier=async(n,count)=>{const label=new RegExp('^'+String(n).replace(/(\d+)(\d{3})$/,'$1\\s*$2')+'$');const cell=res.locator('.ev4-tiers > div > span').filter({hasText:label});assert.equal(await cell.count(),1);assert.equal(await cell.locator('..').locator('strong').textContent(),count===1?'1 talia':'0 talii');};
  for(const [kind,value] of [['protect12',12000],['protect11',11000],['protect10',10000]]){
   await choose(kind);await run();assert.equal(await rows(1).count(),0);assert.equal(await rows(2).count(),1);await tier(value,1);
  }
  await choose('budget');await run();assert.equal(await rows(1).count(),0);assert.equal(await rows(2).count(),1);assert.equal(await rows(3).count(),1);await tier(4000,1);await tier(3000,1);
  await choose('circle');await run();assert.equal(await rows(1).count(),4);await res.getByText('👑 Wyjątek — pełny krąg',{exact:true}).waitFor();
  for(const kind of ['seven','scarce','profit']){await choose(kind);await run();assert.equal(await rows(2).count(),1);assert.equal(await rows(1).count(),0);}
  await choose('fair');assert.match(await player(2).textContent(),/3 bez kart/);await run();assert.equal(await rows(2).count(),1);assert.equal(await rows(1).count(),0);
  await choose('fairTier');await run();assert.equal(await rows(2).count(),1);assert.equal(await rows(1).count(),0);await tier(11000,1);
  await choose('fair');await run();
  for(const role of ['zastepca','gracz']){await page.getByLabel('Rola',{exact:true}).selectOption(role);assert.equal(await panel.count(),0);}
  await page.getByLabel('Rola',{exact:true}).selectOption('admin');await panel.waitFor();
  await page.getByRole('button',{name:'Odłącz historię'}).click();await panel.getByText(/Brak potwierdzonej historii/).waitFor();assert.equal(await res.count(),0);
  await run();assert.equal(await rows(1).count()+await rows(2).count(),1);
  for(const strategy of ['MAX PROFIT','FAIR PLAY']){await page.getByRole('button',{name:strategy,exact:true}).click();assert.equal(await panel.count(),0);await run();}
  await page.getByRole('button',{name:'BALANCED',exact:true}).click();await panel.waitFor();
  assert.equal(await page.getByRole('button',{name:/Opublikuj EVENT/}).count(),0);
 });
});
