import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("FAMILY SECURITY mobile history, honest status, manual block and failure handling",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=security");
   const panel=page.getByRole("region",{name:"FAMILY SECURITY"});await panel.waitFor();
   const counts=()=>panel.locator(".fs-stat strong").allTextContents();
   const action=panel.getByRole("button",{name:"Zablokuj urządzenie",exact:true});
   const all=panel.getByRole("button",{name:"Wszystkie",exact:true}),alerts=panel.getByRole("button",{name:/^Nowe urządzenia/}),blocks=panel.getByRole("button",{name:/^Blokady/});
   const search=panel.getByRole("textbox",{name:"Szukaj nicku"});
   assert.deepEqual(await counts(),["2","—","1"]);assert.match(await panel.innerText(),/Brak rejestracji/);assert.match(await panel.innerText(),/nie są weryfikowane przez serwer/);
   assert.equal(await panel.locator("article").count(),4);assert.match(await panel.innerText(),/Wejście do aplikacji/);
   assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1;}),width+" panel overflow");
   for(const button of [all,alerts,blocks,action]){const r=await button.boundingBox();assert.ok(r&&r.height>=44,width+" tap target");}
   await page.screenshot({path:"test-results/family-security-"+width+".png",fullPage:true});
   await search.fill("Fixture Admin");assert.equal(await panel.locator("article").count(),2);await search.fill("");await alerts.click();assert.equal(await panel.locator("article").count(),1);assert.match(await panel.innerText(),/nie licznik nieprzeczytanych/);
   const mode=page.getByRole("combobox",{name:"Wynik testowy"});
   await mode.selectOption("fail");await action.click();await panel.getByRole("status").filter({hasText:"Nie zapisano zmiany"}).waitFor();assert.deepEqual(await counts(),["2","—","1"]);
   await mode.selectOption("cancel");await action.click();assert.equal(await panel.getByRole("status").count(),0);
   await mode.selectOption("throw");await action.click();await panel.getByRole("status").filter({hasText:"Nie zapisano zmiany"}).waitFor();
   await mode.selectOption("ok");await action.click();await panel.getByRole("status").filter({hasText:"Zapisano blokadę urządzenia"}).waitFor();assert.deepEqual(await counts(),["2","—","2"]);assert.equal(await action.count(),0);
   await blocks.click();assert.equal(await panel.locator("article").count(),2);await page.screenshot({path:"test-results/family-security-blocks-"+width+".png",fullPage:true});
   const row=panel.locator("article").filter({hasText:"Fixture Old"});await row.getByRole("button",{name:"Odblokuj urządzenie"}).click();await panel.getByRole("status").filter({hasText:"Zapisano odblokowanie urządzenia"}).waitFor();assert.deepEqual(await counts(),["2","—","1"]);
   await page.getByRole("button",{name:"Zmień gotowość historii"}).click();assert.deepEqual(await counts(),["—","—","—"]);assert.match(await panel.innerText(),/Oczekiwanie na listę blokad/);
   await page.getByRole("button",{name:"Zmień gotowość historii"}).click();
   await page.getByRole("combobox",{name:"Rola testowa"}).selectOption("zastepca");assert.equal(await blocks.count(),0);assert.deepEqual(await counts(),["2","—","—"]);
   await page.getByRole("combobox",{name:"Rola testowa"}).selectOption("czlonek");assert.equal(await action.count(),0);assert.equal(await panel.getByRole("button",{name:"Odblokuj urządzenie"}).count(),0);
   assert.equal(await page.getByTestId("security-calls").innerText(),"5");assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
