import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("V5 real mobile fixture, public medals, private progress, trophies, weekly issues and readiness",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=leadership");const panel=page.getByRole("region",{name:"FAMILY V5",exact:true});
   await panel.getByRole("button",{name:/FAMILY V5 · LEGACY EDITION/}).click();
   await panel.getByLabel("Profil gracza").selectOption("a");
   assert.equal(await panel.locator(".fv5-award").count(),40);
   await panel.getByRole("button",{name:/Feniks Brązowa/}).click();
   await panel.getByText("Dokładny progres jest widoczny", {exact:false}).waitFor();
   await panel.getByRole("button",{name:"Zamknij szczegóły"}).click();
   await panel.getByRole("button",{name:"Zdobyte",exact:true}).click();
   assert.ok(await panel.locator(".fv5-award").count()<40);
   await panel.getByRole("button",{name:"Wszystkie",exact:true}).click();
   await panel.getByRole("button",{name:"TROPHY ROOM"}).click();
   assert.equal(await panel.locator(".fv5-trophy").count(),6);
   await panel.getByRole("button",{name:/Rekord obrażeń/}).click();
   await panel.getByRole("region",{name:"Szczegóły trofeum"}).waitFor();
   await page.screenshot({path:"test-results/family-v5-trophy-"+width+".png",fullPage:true});
   await panel.getByRole("button",{name:"FAMILY TIMES"}).click();
   await panel.locator(".fv5-paper").waitFor();
   const select=panel.getByLabel("Wybierz tydzień");assert.ok(await select.locator("option").count()>=2);
   await select.selectOption({index:1});
   await page.screenshot({path:"test-results/family-v5-times-"+width+".png",fullPage:true});
   assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1));
   await panel.getByRole("button",{name:"LEGACY",exact:true}).click();
   await page.getByLabel("Rola Leadership").selectOption("admin");
   await panel.getByRole("button",{name:/Feniks Brązowa/}).click();
   await panel.getByText("Warunek spełniony.",{exact:true}).waitFor();
   await page.getByRole("button",{name:"Profil ALFA"}).click();const dialog=page.getByRole("dialog",{name:"Kartoteka gracza ALFA"});
   await dialog.getByRole("button",{name:/FAMILY LEGACY/}).click();
   assert.equal(await dialog.locator(".fv5-award").count(),40);
   await dialog.getByRole("button",{name:"Zamknij profil"}).click();
   await page.getByRole("button",{name:"Zmień gotowość Leadership"}).click();
   await panel.getByText("V5 oczekuje na potwierdzone dane.").waitFor();
   assert.equal(await panel.locator(".fv5-award").count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
