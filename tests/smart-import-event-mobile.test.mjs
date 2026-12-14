import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
test("SMART EVENT mobile import preview, explicit losses, active round guard and isolated save",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}
  catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;
  for(const width of [320,360,393,430]){
   const fixture=eventImportFixture(),page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
   await page.addInitScript(f=>{window.__testEventImport=f;},{main:fixture.main,event:fixture.event});
   await page.goto(base+"/?view=smart-event-import");
   const input=page.getByLabel("Wczytaj wynik eventowy",{exact:true});
   const load=scan=>input.setInputFiles({name:"wynik_skanu_event.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(scan))});
   await load({...fixture.scan,program:"family-event-auto"});await page.getByRole("alert").waitFor();
   await load(fixture.scan);await page.getByRole("button",{name:"Zapisz 7 zmian eventowych (2 osób)"}).waitFor();
   await page.getByText("Krąg eventowy K1 → K2",{exact:false}).waitFor();await page.getByText(/^Utraty do potwierdzenia/).first().click();await page.getByLabel("Potwierdzam utratę karty: Deck 0 / Card 0",{exact:true}).check();
   await page.getByRole("button",{name:"Zapisz 9 zmian eventowych (2 osób)"}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   await page.getByRole("button",{name:"Zapisz 9 zmian eventowych (2 osób)"}).click();
   await page.getByText("Zapisano 9 zmian eventowych.").waitFor();await page.getByText("IMPORT ZWERYFIKOWANY",{exact:true}).waitFor();assert.equal(await page.getByTestId("event-save-calls").textContent(),"1");
   await page.getByRole("button",{name:"Sprawdź ponownie (bez zapisu)"}).click();await page.getByText("STAN DANYCH ZGODNY",{exact:true}).waitFor();assert.equal(await page.getByTestId("event-save-calls").textContent(),"1");
   await page.getByRole("button",{name:"Start testowej wymiany"}).click();await page.getByText("Najpierw zakończ aktywną wymianę eventową.").waitFor();assert.equal(await input.isDisabled(),true);
   assert.deepEqual(errors,[]);await page.close();
   const f2=eventImportFixture(),p=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await p.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const failures=[];p.on("pageerror",e=>failures.push(e.message));p.on("dialog",d=>d.accept());
   await p.addInitScript(f=>{window.__testEventImport=f;},{main:f2.main,event:f2.event,missing:["1_e0_Card 2"]});
   await p.goto(base+"/?view=smart-event-import");
   await p.getByLabel("Wczytaj wynik eventowy",{exact:true}).setInputFiles({name:"wynik_skanu_event.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(f2.scan))});
   await p.getByRole("button",{name:"Zapisz 7 zmian eventowych (2 osób)"}).click();
   await p.getByText("ROZBIEŻNOŚĆ PO ZAPISIE",{exact:true}).waitFor();
   await p.getByLabel("Napraw: Card 2",{exact:true}).check();await p.getByLabel(/Sprawdziłem w grze/).check();
   await p.getByRole("button",{name:"NAPRAW ZAZNACZONE (1)",exact:true}).click();
   await p.getByText("IMPORT ZWERYFIKOWANY PO NAPRAWIE",{exact:true}).waitFor();
   assert.equal(await p.getByTestId("event-save-calls").textContent(),"1");assert.equal(await p.getByTestId("event-repair-calls").textContent(),"1");
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px repair overflow");assert.deepEqual(failures,[]);await p.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
