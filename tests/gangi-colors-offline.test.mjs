import test from "node:test";
import assert from "node:assert/strict";
import {testOffline} from "./family-tester-browser.mjs";
test("offline actual GANGI views: candidate SHA, CSP, no network, manual colors and highlight",async()=>{
 await testOffline("gangi",async(page,width,candidate)=>{
   await page.getByText("Kandydat: "+candidate.slice(0,12),{exact:false}).waitFor();
   const select=page.getByRole("button",{name:"Podświetl gang NIGHT WOLVES",exact:true});
   const edit=page.getByRole("button",{name:"Zmień kolor gangu NIGHT WOLVES",exact:true});
   const line=page.locator('[data-gang-series="r1"] polyline');
   for(const edition of ["classic","new"]){
    if(edition==="new")await page.getByRole("button",{name:/Nowa wersja/}).click();
    await select.waitFor();assert.equal(await page.locator("[data-gang-series]").count(),11);
    await select.click();assert.equal(await line.getAttribute("stroke-width"),"5");
    assert.equal(await page.locator('[data-gang-series="fam"]').getAttribute("opacity"),"0.24");
    await edit.click();const choice=page.getByRole("button",{name:/^Kolor #/}).filter({hasNotText:"✓"});const options=await choice.all();
    let picked=false;
    for(const option of options){if(await option.isEnabled()){const label=await option.getAttribute("aria-label");await option.click();assert.equal(await line.getAttribute("stroke"),label.slice(6));picked=true;break;}}
    assert.ok(picked);await select.click();assert.equal(await select.getAttribute("aria-pressed"),"false");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
    await page.screenshot({path:"test-results/gangi-offline-"+edition+"-"+width+".png",fullPage:true});
   }
 });
});
