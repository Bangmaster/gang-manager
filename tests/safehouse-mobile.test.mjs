import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
test("SAFEHOUSE layout, separate accessible inputs, catalogue and preserved instructions",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/" ? "/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;
  await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430]){
   const f=eventImportFixture(),page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block",acceptDownloads:true});
   const errors=[],external=[];page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.addInitScript(seed=>{window.__testSafehouse=seed;localStorage.setItem("gang_ostatni_backup","14.12.2026, 21:54:45");},{main:f.main,event:f.event});
   await page.goto(base+"/?view=safehouse");await page.getByRole("heading",{name:"FAMILY SAFEHOUSE"}).waitFor();
   const main=page.getByRole("region",{name:"Import kart zwykłych"}),event=page.getByRole("region",{name:"SMART IMPORT EVENT"});
   const sections=await page.locator(".safehouse-panel[aria-label]").evaluateAll(x=>x.map(e=>e.getAttribute("aria-label")));
   assert.deepEqual(sections,["Pełny backup danych gangu","Pobierz katalog","Import kart zwykłych","SMART IMPORT EVENT","Przywróć dane z backupu"]);
   for(const [panel,label,theme] of [[main,"Wczytaj wynik skanu","safehouse-gold"],[event,"Wczytaj wynik eventowy","safehouse-green"]]){
    assert.ok((await panel.getAttribute("class")).includes(theme));const input=panel.getByLabel(label,{exact:true});assert.equal(await input.isEnabled(),true);
    const box=await input.boundingBox();assert.ok(box&&box.height>=44&&box.width>=100&&box.width<180,width+" "+label+" target "+JSON.stringify(box));
    await input.scrollIntoViewIfNeeded();
    assert.equal(await input.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e;}),true,width+" "+label+" touch target");
   }
   const downloadPromise=page.waitForEvent("download");await page.getByRole("button",{name:"↓ Pobierz katalog",exact:true}).click();const download=await downloadPromise;assert.equal(download.suggestedFilename(),"katalog.json");
   const catalogue=JSON.parse(await readFile(await download.path(),"utf8"));assert.equal(catalogue.czlonkowie.length,f.main.czlonkowie.length);assert.equal(catalogue.talieEvent.length,f.event.talieEvent.length);assert.ok(catalogue.eventEpoch);
   await page.getByText("Instrukcje i zawartość backupu",{exact:true}).click();await page.getByText("Co zawiera backup:",{exact:true}).waitFor();await page.getByText("Instrukcje i zawartość backupu",{exact:true}).click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   await page.screenshot({path:"test-results/safehouse-"+width+".png",fullPage:true});
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
