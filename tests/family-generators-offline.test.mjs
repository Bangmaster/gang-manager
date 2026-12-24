import test from "node:test";
import assert from "node:assert/strict";
import {testOffline} from "./family-tester-browser.mjs";
test("ROZPISKI 2.0: four widths, four roles, routes, toolbar, placement, themes and independent active exchange",async()=>{
 await testOffline("generators",async(page,width)=>{
  const nav=page.locator(".family-nav"),panel=page.locator(".fg-panel"),role=page.getByLabel("Rola");
  await panel.waitFor();
  assert.equal(await nav.locator("button").count(),12);
  assert.equal(await nav.locator('[data-tab="wynik"],[data-tab="wynikV3"],[data-tab="wynikV4"]').count(),0);
  assert.equal(await panel.locator("[data-generator]").count(),4);
  assert.equal(await nav.locator('[data-tab="generatory"]').getAttribute("aria-current"),"page");
  assert.ok(await panel.locator("button").evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44&&e.getBoundingClientRect().width>0)));
  await page.screenshot({path:"test-results/generators-"+width+"-admin.png"});
  const open=async(id,label,type)=>{
   await panel.locator('[data-generator="'+id+'"]').click();
   await page.getByTestId("generator-preview").waitFor();
   assert.equal(await page.locator(".fg-toolbar strong").textContent(),label);
   assert.equal(await page.getByTestId("exchange-type").textContent(),type);
   assert.equal(await nav.locator('[data-tab="generatory"]').getAttribute("aria-current"),"page");
   await page.getByRole("button",{name:"‹ Generatory",exact:true}).click();
   await panel.waitFor();
  };
  await open("v1","V1","złote");
  await page.getByLabel("Zmień typ wymiany").click();
  await open("v3","V3","diamentowe");
  await open("v4","V4","diamentowe");
  await open("event-v4","EVENT V4","event");
  await open("v4","V4","złote");
  await page.getByLabel("Pasek").selectOption("bottom");
  assert.equal(await nav.getAttribute("data-position"),"bottom");
  await page.getByLabel("Motyw").selectOption("vice");
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--family-tone").trim()),"#ff3eb5");
  await page.screenshot({path:"test-results/generators-"+width+"-bottom.png"});
  await nav.locator('[data-tab="command"]').click();
  await page.getByRole("button",{name:"Generuj V4",exact:true}).click();
  await page.getByTestId("generator-preview").waitFor();
  assert.equal(await page.locator(".fg-toolbar strong").textContent(),"V4");
  await page.getByRole("button",{name:"Symuluj przejście do rozpiski"}).click();
  await page.getByTestId("active-exchange").waitFor();
  assert.equal(await nav.locator('[data-tab="aktywna"]').getAttribute("aria-current"),"page");
  await role.selectOption("zastepca");await panel.waitFor();assert.equal(await panel.locator("[data-generator]").count(),4);
  await open("event-v4","EVENT V4","event");
  for(const name of ["czlonek","guest"]){
   await role.selectOption(name);
   await page.getByTestId("active-exchange").waitFor();
   assert.equal(await nav.locator("button").count(),4);
   assert.equal(await nav.locator('[data-tab="generatory"]').count(),0);
   assert.equal(await panel.count(),0);
   assert.equal(await page.locator(".fg-toolbar").count(),0);
   assert.equal(await nav.locator('[data-tab="aktywna"]').getAttribute("aria-current"),"page");
  }
  await page.screenshot({path:"test-results/generators-"+width+"-member.png"});
 });
});
