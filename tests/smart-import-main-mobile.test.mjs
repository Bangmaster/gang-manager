import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {mainGuardFixture} from "./smart-import-main-fixture.mjs";
test("MAIN GUARD mobile selection, consent, verified report and read-only recheck",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}
  catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;
  for(const width of [320,360,393,430]){
   const f=mainGuardFixture(),page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const errors=[],dialogs=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>{dialogs.push(d.message());d.accept();});
   await page.addInitScript(seed=>{window.__testMainImport=seed;},{main:f.current});
   await page.goto(base+"/?view=smart-main-import");
   await page.getByLabel("Wczytaj wynik skanu",{exact:true}).setInputFiles({name:"wynik_skanu.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(f.scan))});
   await page.getByLabel("Uwzględnij Lab 2",{exact:true}).uncheck();await page.getByLabel("Uwzględnij Lab 3",{exact:true}).uncheck();
   await page.getByText("Pominięci gracze: Lab 2, Lab 3.",{exact:true}).waitFor();
   await page.getByRole("button",{name:"✅ Zapisz 4 zmian (1 osób)",exact:true}).waitFor();
   await page.getByText(/^Utraty do potwierdzenia/).first().click();await page.getByLabel(/Potwierdzam brak: Karta 0/).check();
   await page.getByRole("button",{name:"✅ Zapisz 6 zmian (1 osób)",exact:true}).click();
   await page.getByText("IMPORT ZWERYFIKOWANY",{exact:true}).waitFor();
   assert.match(dialogs[0],/POMINIĘCI GRACZE: Lab 2, Lab 3/);assert.equal(await page.getByTestId("main-save-calls").textContent(),"1");
   await page.getByRole("button",{name:"Sprawdź ponownie (bez zapisu)"}).click();await page.getByText("STAN DANYCH ZGODNY",{exact:true}).waitFor();
   assert.equal(await page.getByTestId("main-save-calls").textContent(),"1");assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   assert.deepEqual(errors,[]);await page.close();
   const p=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await p.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const failures=[];p.on("pageerror",e=>failures.push(e.message));p.on("dialog",d=>d.accept());
   const f2=mainGuardFixture();await p.addInitScript(seed=>{window.__testMainImport=seed;},{main:f2.current,missing:["1_t0_Karta 1","1_t0_Karta 2"]});
   await p.goto(base+"/?view=smart-main-import");
   await p.getByLabel("Wczytaj wynik skanu",{exact:true}).setInputFiles({name:"wynik_skanu.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(f2.scan))});
   await p.getByLabel("Uwzględnij Lab 2",{exact:true}).uncheck();await p.getByLabel("Uwzględnij Lab 3",{exact:true}).uncheck();
   await p.getByRole("button",{name:"✅ Zapisz 4 zmian (1 osób)",exact:true}).click();
   await p.getByText("ROZBIEŻNOŚĆ PO ZAPISIE",{exact:true}).waitFor();
   await p.getByLabel("Napraw: Karta 1",{exact:true}).check();
   assert.equal(await p.getByRole("button",{name:"NAPRAW ZAZNACZONE (1)",exact:true}).isDisabled(),true);
   await p.getByLabel(/Sprawdziłem w grze/).check();await p.getByRole("button",{name:"NAPRAW ZAZNACZONE (1)",exact:true}).click();
   await p.waitForFunction(()=>document.querySelector('[data-testid="main-repair-calls"]')?.textContent==="1");
   await p.getByLabel("Napraw: Karta 2",{exact:true}).check();
   await p.getByLabel(/Sprawdziłem w grze/).check();await p.getByRole("button",{name:"NAPRAW ZAZNACZONE (1)",exact:true}).click();
   await p.getByText("IMPORT ZWERYFIKOWANY PO NAPRAWIE",{exact:true}).waitFor();
   assert.equal(await p.getByTestId("main-save-calls").textContent(),"1");assert.equal(await p.getByTestId("main-repair-calls").textContent(),"2");
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px repair overflow");assert.deepEqual(failures,[]);await p.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
