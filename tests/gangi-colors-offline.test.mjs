import test from "node:test";
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright";
import {createHash} from "node:crypto";
const filename=resolve("build-gangi-colors-offline/FAMILY-GANGI-COLOR-TESTER.html");
test("offline actual GANGI views: candidate SHA, CSP, no network, manual colors and highlight",async()=>{
 const html=await readFile(filename,"utf8");assert.match(html,/connect-src 'none'/);
 const code=html.match(/<script>([\s\S]*)<\/script>/)[1];assert.ok(html.includes("sha256-"+createHash("sha256").update(code).digest("base64")));
 assert.doesNotMatch(code,/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/gemini/);
 const browser=await chromium.launch();
 try{
  await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});const errors=[],network=[];
   page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
   await page.route("http**://**/*",route=>route.abort());await page.goto(pathToFileURL(filename).href);
   await page.getByText("Kandydat: 2676c31398cd",{exact:false}).waitFor();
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
   assert.deepEqual(network,[]);assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser.close();}
});
