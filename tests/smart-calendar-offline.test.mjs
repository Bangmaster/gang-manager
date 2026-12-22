import test from "node:test";
import assert from "node:assert/strict";
import {testOffline,monitorNetwork,assertNoNetwork} from "./family-tester-browser.mjs";
import {chromium} from "playwright";
test("SMART CALENDAR offline: actual view, forecast, date correction, cycle dedup, deletion, roles and no network",async()=>{
 await testOffline("calendar",async(page,width)=>{
  const panel=page.getByRole("region",{name:"FAMILY CALENDAR"}),analysis=panel.getByRole("region",{name:"Analiza wydarzeń"});
  await panel.waitFor();await analysis.getByText("Brak wiarygodnej prognozy",{exact:true}).waitFor();
  await analysis.getByRole("button",{name:"⚙ Ustawienia",exact:true}).click();
  await analysis.getByLabel("Wiarygodna historia od").fill("2026-11-20");
  await analysis.getByRole("button",{name:"Zapisz ustawienia"}).click();
  await analysis.getByText("24.12.2026 – 26.12.2026",{exact:true}).waitFor();
  await analysis.getByRole("button",{name:"⚙ Ustawienia",exact:true}).click();
  await page.screenshot({path:"test-results/smart-calendar-"+width+".png",fullPage:true});
  await panel.getByRole("button",{name:"Edytuj Diamentowa wymiana"}).click();
  const edit=panel.getByRole("form",{name:"Edytuj wydarzenie"});
  assert.equal(await edit.getByLabel("Rodzaj wydarzenia").isDisabled(),true);
  await edit.getByLabel("Data rozpoczęcia").fill("2026-12-17");
  await page.getByRole("button",{name:"Symuluj błąd zapisu"}).click();
  await edit.getByRole("button",{name:"Zapisz zmiany"}).click();await edit.getByRole("alert").waitFor();
  await page.getByRole("button",{name:"Wyłącz błąd zapisu"}).click();
  await edit.getByRole("button",{name:"Zapisz zmiany"}).click();await panel.getByRole("button",{name:/17\.12\.2026: Diamentowa wymiana/}).waitFor();
  await page.getByRole("button",{name:"Ponów poranną publikację"}).click();
  await panel.getByRole("button",{name:/18\.12\.2026: Card Heist$/}).waitFor();
  await page.getByRole("button",{name:"Symuluj wieczorną publikację"}).click();
  await panel.getByRole("button",{name:/18\.12\.2026: Card Heist, Diamentowa wymiana/}).waitFor();
  await panel.getByRole("button",{name:"Usuń Diamentowa wymiana"}).click();
  await page.getByRole("button",{name:"Ponów poranną publikację"}).click();
  await panel.getByRole("button",{name:/17\.12\.2026: brak wydarzeń/}).waitFor();
  await panel.getByRole("button",{name:/18\.12\.2026: Card Heist, Diamentowa wymiana/}).click();
  await page.getByLabel("Rola demo").selectOption("zastepca");
  assert.equal(await panel.getByRole("button",{name:"Edytuj Diamentowa wymiana"}).count(),0);
  assert.equal(await analysis.getByRole("button",{name:"⚙ Ustawienia",exact:true}).count(),0);
  assert.equal(await panel.getByRole("button",{name:"Edytuj Card Heist"}).count(),1);
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.getByLabel("Rola demo").selectOption("czlonek");await panel.waitFor({state:"detached"});
  await page.getByRole("button",{name:"Reset testera"}).click();await panel.waitFor();await analysis.getByText("Brak wiarygodnej prognozy",{exact:true}).waitFor();
 });
});
test("shared network guard intercepts a forbidden HTTP request without sending it",async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({serviceWorkers:"block"});
  const network=await monitorNetwork(page);
  await assert.rejects(page.goto("https://example.invalid/blocked"));
  assert.deepEqual(network,["https://example.invalid/blocked"]);
  assert.throws(()=>assertNoNetwork(network));
 }finally{await browser.close();}
});
