import test from "node:test";
import assert from "node:assert/strict";
import {testOffline} from "./family-tester-browser.mjs";
test("EXCHANGE INTELLIGENCE: four widths, analytics samples, error states, roles and existing routes",async()=>{
 await testOffline("generators",async(page,width)=>{
  const nav=page.locator(".family-nav"),panel=page.locator(".fg-panel"),role=page.getByLabel("Rola");
  await panel.waitFor();
  assert.equal(await nav.locator("button").count(),12);
  assert.equal(await nav.locator('[data-tab="wynik"],[data-tab="wynikV3"],[data-tab="wynikV4"]').count(),0);
  assert.equal(await panel.locator("[data-generator]").count(),4);
  assert.equal(await nav.locator('[data-tab="generatory"]').getAttribute("aria-current"),"page");
  assert.ok(await panel.locator("[data-generator]").evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44&&e.getBoundingClientRect().width>0)));
  await page.screenshot({path:"test-results/generators-"+width+"-admin.png"});
  const section=page.locator(".ei-wrapper");
  const fit=async()=>{assert.equal(await page.evaluate(()=>innerWidth),width);assert.ok(await section.evaluate(el=>[el,...el.querySelectorAll(".ei-panel,.ei-grid,.ei-stat,.ei-block,.ei-compare,.ei-switch,.ei-history")].filter(e=>e.getClientRects().length).every(e=>e.scrollWidth<=e.clientWidth+1)),"analytics overflow at "+width);};
  await page.getByRole("button",{name:"Analiza wymian"}).click();
  const load=()=>section.getByRole("button",{name:/Pobierz dane|Odśwież/}).click();
  await load();await section.getByText("8 rozpisek · 8 zakończonych · 0 w toku").waitFor();
  assert.match(await section.locator(".ei-stat").first().innerText(),/88,9%/);
  assert.match(await section.locator(".ei-stat").nth(1).innerText(),/80/);
  assert.match(await section.locator(".ei-stat").nth(2).innerText(),/800[\s\u00a0]000/);
  await fit();await section.locator(".ei-grid").scrollIntoViewIfNeeded();
  await page.screenshot({path:"test-results/generators-"+width+"-analytics.png"});
  await section.getByText("Historia rozpisek (8)").click();await fit();
  await page.screenshot({path:"test-results/generators-"+width+"-history.png"});
  await section.getByRole("button",{name:"7 wymian",exact:true}).click();
  await section.getByText("7 rozpisek · 7 zakończonych · 0 w toku").waitFor();await fit();
  await section.getByRole("button",{name:"Sezon",exact:true}).click();
  await section.getByText("7 rozpisek · 7 zakończonych · 0 w toku").waitFor();
  await section.getByRole("button",{name:"EVENT",exact:true}).click();
  await section.getByText("1 rozpisek · 0 zakończonych · 1 w toku").waitFor();
  assert.equal(await section.getByText("Przewidywane AMMO",{exact:true}).count(),0);
  await fit();
  await section.getByRole("button",{name:"Diamentowe",exact:true}).click();
  assert.equal(await section.locator(".ei-stat").nth(1).locator("strong").textContent(),"0");
  assert.equal(await section.locator(".ei-stat").nth(2).locator("strong").textContent(),"0");
  await section.getByRole("button",{name:"Złote",exact:true}).click();
  await section.getByRole("button",{name:"30 wymian",exact:true}).click();
  for(const [sample,message] of [["empty","Nie zgromadzono jeszcze danych"],["missing","pokrycie archiwum nieznane"],["disabled","Archiwum nie jest jeszcze aktywne"],["session","Sesja analityczna wygasła"],["error","Archiwum niedostępne"]]){
   await page.getByLabel("Próbka testowa").selectOption(sample);await load();
   await section.getByText(message,{exact:false}).waitFor();await fit();
   if(sample==="missing")assert.equal(await section.locator(".ei-stat").nth(1).locator("strong").textContent(),"—");
   if(sample==="error")await page.screenshot({path:"test-results/generators-"+width+"-error.png"});
  }
  await page.getByLabel("Próbka testowa").selectOption("full");
  await page.getByRole("button",{name:"Analiza wymian"}).click();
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
   assert.equal(await panel.count(),0);assert.equal(await page.locator(".ei-wrapper").count(),0);
   assert.equal(await page.locator(".fg-toolbar").count(),0);
   assert.equal(await nav.locator('[data-tab="aktywna"]').getAttribute("aria-current"),"page");
  }
  await page.screenshot({path:"test-results/generators-"+width+"-member.png"});
 });
});

