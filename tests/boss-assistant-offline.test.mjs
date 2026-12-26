import test from "node:test";
import assert from "node:assert/strict";
import {testOffline} from "./family-tester-browser.mjs";
test("Boss Assistant offline: real Command, ranking, periods, readiness, roles",async()=>{
 await testOffline("boss",async(page,width)=>{
   const panel=page.getByRole("region",{name:"FAMILY BOSS ASSISTANT"});await panel.waitFor();
   const fit=async()=>assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return e.scrollWidth<=e.clientWidth+1&&r.left>=0&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1}),width+" overflow");
   assert.match(await panel.locator(".ba-winner").innerText(),/ALFA.*\+10 LVL/s);assert.match(await panel.locator(".ba-winner").innerText(),/BRAVO.*\+10 LVL/s);
   assert.match(await panel.locator(".ba-summary").innerText(),/\+20/);assert.match(await panel.locator(".ba-summary").innerText(),/3\/4/);await fit();
   await panel.getByRole("button",{name:"Pokaż pełny ranking"}).click();
   assert.match(await panel.locator(".ba-player").last().innerText(),/BardzoDługiNickBezSpacjiDoTestuBossa/);
   assert.match(await panel.locator(".ba-player").last().innerText(),/Za mało pewnych pomiarów/);await fit();
   await panel.getByRole("button",{name:"Sezon",exact:true}).click();
   assert.match(await panel.locator(".ba-winner").innerText(),/BRAVO.*\+40 LVL/s);assert.match(await panel.locator(".ba-summary").innerText(),/\+60/);await fit();
   await panel.locator(".ba-winner button").click();
   assert.equal(await page.getByTestId("boss-profile").innerText(),"BRAVO");
   await page.screenshot({path:"test-results/boss-offline-"+width+".png",fullPage:true});
   await panel.getByRole("button",{name:"Zwiń ranking"}).click();await fit();
   await page.getByRole("button",{name:"Gotowość składu"}).click();
   assert.match(await panel.innerText(),/Dane gangu niepotwierdzone/);assert.equal(await panel.locator(".ba-player").count(),0);await fit();
   await page.getByRole("button",{name:"Gotowość składu"}).click();
   await page.getByRole("button",{name:"Puste walki"}).click();
   await panel.getByRole("button",{name:"Pokaż pełny ranking"}).click();
   assert.match(await panel.innerText(),/Za mało pewnych pomiarów/);assert.equal(await panel.locator(".ba-winner").count(),0);await fit();
   await page.getByRole("combobox",{name:"Rola Bossa"}).selectOption("zastepca");await panel.waitFor();
   await page.getByRole("combobox",{name:"Rola Bossa"}).selectOption("czlonek");assert.equal(await panel.count(),0);
 });
});
