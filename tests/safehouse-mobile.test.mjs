import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
import {mainGuardFixture} from "./smart-import-main-fixture.mjs";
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
   const backupSwitch=page.getByRole("button",{name:"BACKUP",exact:true}),importSwitch=page.getByRole("button",{name:"IMPORT KART",exact:true});
   const sections=()=>page.locator(".safehouse-panel[aria-label]:visible").evaluateAll(x=>x.map(e=>e.getAttribute("aria-label")));
   assert.equal(await importSwitch.getAttribute("aria-pressed"),"true");
   assert.equal(await backupSwitch.getAttribute("aria-pressed"),"false");
   assert.deepEqual(await sections(),["Pobierz katalog","Import kart zwykłych","SMART IMPORT EVENT"]);
   assert.equal(await page.getByRole("button",{name:"↓ Pobierz backup",exact:true}).count(),0);
   for(const toggle of [backupSwitch,importSwitch]){const r=await toggle.boundingBox();assert.ok(r.height>=44&&r.width>100,width+" switch");}
   const checkActionLayout=async()=>{
    const panels=page.locator(".safehouse-pane .safehouse-panel:visible");
    for(const panel of await panels.all()){
     const intro=panel.locator(":scope > .safehouse-intro"),action=panel.locator(":scope > .safehouse-actions");
     if(!await intro.count()||!await action.count())continue;
     const a=await intro.boundingBox(),b=await action.boundingBox();
     assert.ok(a&&b,width+" visible action geometry");
     const overlap=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>0.5&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>0.5;
     assert.equal(overlap,false,width+" overlapping intro and actions: "+await panel.getAttribute("aria-label")+" "+JSON.stringify({a,b}));
     const copy=await intro.locator(".safehouse-copy").evaluate(e=>({width:e.clientWidth,scrollWidth:e.scrollWidth}));
     assert.ok(copy.scrollWidth<=copy.width+1,width+" text overflow");
    }
   };
   await checkActionLayout();
   await page.screenshot({path:"test-results/safehouse-import-"+width+".png",fullPage:true});
   for(const [panel,label,theme] of [[main,"Wczytaj wynik skanu","safehouse-gold"],[event,"Wczytaj wynik eventowy","safehouse-green"]]){
    assert.ok((await panel.getAttribute("class")).includes(theme));const input=panel.getByLabel(label,{exact:true});assert.equal(await input.isEnabled(),true);
    const box=await input.boundingBox();assert.ok(box&&box.height>=44&&box.width>=100&&box.width<180,width+" "+label+" target "+JSON.stringify(box));
    await input.scrollIntoViewIfNeeded();
    assert.equal(await input.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e;}),true,width+" "+label+" touch target");
   }
   const downloadPromise=page.waitForEvent("download");await page.getByRole("button",{name:"↓ Pobierz katalog",exact:true}).click();const download=await downloadPromise;assert.equal(download.suggestedFilename(),"katalog.json");
   const catalogue=JSON.parse(await readFile(await download.path(),"utf8"));assert.equal(catalogue.czlonkowie.length,f.main.czlonkowie.length);assert.equal(catalogue.talieEvent.length,f.event.talieEvent.length);assert.ok(catalogue.eventEpoch);
   await event.getByLabel("Wczytaj wynik eventowy",{exact:true}).setInputFiles({name:"wynik_skanu_event.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(f.scan))});
   await page.getByRole("button",{name:"Zapisz 7 zmian eventowych (2 osób)"}).waitFor();
   const preview=await page.getByTestId("smart-preview-summary").textContent();
   await backupSwitch.click();
   assert.equal(await backupSwitch.getAttribute("aria-pressed"),"true");
   assert.deepEqual(await sections(),["Pełny backup danych gangu","Przywróć dane z backupu"]);
   assert.equal(await page.getByRole("button",{name:"Zapisz 7 zmian eventowych (2 osób)"}).count(),0);
   assert.equal(await page.getByRole("button",{name:"↓ Pobierz katalog",exact:true}).count(),0);
   assert.ok(await page.locator(".safehouse-stats").isVisible());
   assert.ok(await page.getByText("Auto-backupy Firebase",{exact:false}).isVisible());
   assert.ok(await page.getByLabel("Wybierz plik backup",{exact:true}).isEnabled());
   await checkActionLayout();
   await page.screenshot({path:"test-results/safehouse-backup-"+width+".png",fullPage:true});
   await page.getByText("Instrukcje i zawartość backupu",{exact:true}).click();await page.getByText("Co zawiera backup:",{exact:true}).waitFor();await page.getByText("Instrukcje i zawartość backupu",{exact:true}).click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   await importSwitch.click();
   assert.equal(await importSwitch.getAttribute("aria-pressed"),"true");
   assert.deepEqual(await sections(),["Pobierz katalog","Import kart zwykłych","SMART IMPORT EVENT"]);
   assert.equal(await page.getByTestId("smart-preview-summary").textContent(),preview);
   assert.ok(await page.getByRole("button",{name:"Zapisz 7 zmian eventowych (2 osób)"}).isEnabled());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" import preview overflow");
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
   // Ordinary import: selected people and consent survive a round trip, no saves.
   const g=mainGuardFixture(),p=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   const pErrors=[],pExternal=[];p.on("pageerror",e=>pErrors.push(e.message));await p.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();pExternal.push(route.request().url());return route.abort();});
   await p.addInitScript(seed=>{window.__testSafehouse=seed;},{main:g.current,event:null});
   await p.goto(base+"/?view=safehouse");await p.getByLabel("Wczytaj wynik skanu",{exact:true}).setInputFiles({name:"wynik_skanu.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(g.scan))});
   await p.getByLabel("Uwzględnij Lab 2",{exact:true}).uncheck();await p.getByLabel("Uwzględnij Lab 3",{exact:true}).uncheck();
   await p.getByText(/^Utraty do potwierdzenia/).first().click();await p.getByLabel(/Potwierdzam brak: Karta 0/).check();
   await p.getByRole("button",{name:"✅ Zapisz 6 zmian (1 osób)",exact:true}).waitFor();
   await p.getByRole("button",{name:"BACKUP",exact:true}).click();
   assert.equal(await p.getByRole("button",{name:"✅ Zapisz 6 zmian (1 osób)",exact:true}).count(),0);
   await p.getByRole("button",{name:"IMPORT KART",exact:true}).click();
   assert.equal(await p.getByLabel("Uwzględnij Lab 2",{exact:true}).isChecked(),false);
   assert.equal(await p.getByLabel("Uwzględnij Lab 3",{exact:true}).isChecked(),false);
   assert.equal(await p.getByLabel(/Potwierdzam brak: Karta 0/).isChecked(),true);
   assert.ok(await p.getByRole("button",{name:"✅ Zapisz 6 zmian (1 osób)",exact:true}).isEnabled());
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" ordinary preview overflow");
   assert.deepEqual(pErrors,[]);assert.deepEqual(pExternal,[]);await p.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
