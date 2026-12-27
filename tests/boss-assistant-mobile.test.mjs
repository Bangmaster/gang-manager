import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("Boss Assistant real Command component, ranking periods and mobile interactions",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=boss-assistant");
   await page.getByRole("region",{name:"FAMILY COMMAND CENTER"}).waitFor();
   const panel=page.getByRole("region",{name:"FAMILY BOSS ASSISTANT"});
   assert.equal(await panel.count(),0,"informational assistant collapsed initially");
   await page.getByRole("button",{name:"Rozwój LVL i wyróżnienia"}).click();await panel.waitFor();
   const fit=async()=>assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return e.scrollWidth<=e.clientWidth+1&&r.left>=0&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1}),width+" overflow");
   assert.match(await panel.locator(".ba-winner").innerText(),/ALFA.*\+10 LVL/s);assert.match(await panel.locator(".ba-winner").innerText(),/BRAVO.*\+10 LVL/s);
   assert.match(await panel.locator(".ba-summary").innerText(),/\+20/);assert.match(await panel.locator(".ba-summary").innerText(),/3\/4/);await fit();
   assert.equal(await panel.locator(".ba-player").count(),0,"ranking hidden initially");
   assert.equal(await panel.locator(".ba-award").count(),0,"awards hidden initially");
   await panel.getByRole("button",{name:/^Wyróżnienia \(\d+\)$/}).click();assert.ok(await panel.locator(".ba-award").count()>0);await fit();
   await panel.getByRole("button",{name:"Zwiń wyróżnienia"}).click();assert.equal(await panel.locator(".ba-award").count(),0);
   await panel.getByRole("button",{name:"Pokaż pełny ranking"}).click();
   assert.match(await panel.locator(".ba-player").last().innerText(),/BardzoDługiNickBezSpacjiDoTestuBossa/);
   assert.match(await panel.locator(".ba-player").last().innerText(),/Za mało pomiarów/);await fit();
   await panel.getByRole("button",{name:"Sezon",exact:true}).click();
   assert.match(await panel.locator(".ba-winner").innerText(),/BRAVO.*\+40 LVL/s);assert.match(await panel.locator(".ba-summary").innerText(),/\+60/);await fit();
   await panel.locator(".ba-winner button").click();
   assert.equal(await page.getByTestId("boss-profile").innerText(),"BRAVO");
   await page.screenshot({path:"test-results/boss-assistant-"+width+".png",fullPage:true});
   await panel.getByRole("button",{name:"Zwiń ranking"}).click();await fit();
   assert.equal(await panel.locator(".ba-player").count(),0);
   await page.getByRole("button",{name:"Odczyt bez flagi"}).click();
   assert.equal(await panel.locator(".ba-winner").count(),0,"provisional leader must not receive crown");
   assert.match(await panel.locator(".ba-provisional").innerText(),/BRAVO.*\+40 LVL\*/s);
   assert.match(await panel.innerText(),/Wynik wstępny/);await fit();
   await panel.getByRole("button",{name:"Pokaż pełny ranking"}).click();
   assert.match(await panel.locator(".ba-player").first().innerText(),/bez flagi.*\+40 LVL\*/s);await fit();
   await panel.getByRole("button",{name:"Zwiń ranking"}).click();
   await page.getByRole("button",{name:"Odczyt bez flagi"}).click();
   await page.getByRole("button",{name:"Gotowość składu"}).click();
   assert.match(await panel.innerText(),/Dane gangu niepotwierdzone/);assert.equal(await panel.locator(".ba-player").count(),0);await fit();
   await page.getByRole("button",{name:"Gotowość składu"}).click();
   await page.getByRole("button",{name:"Puste walki"}).click();
   await panel.getByRole("button",{name:"Pokaż pełny ranking"}).click();
   assert.match(await panel.innerText(),/Za mało pomiarów/);assert.equal(await panel.locator(".ba-winner").count(),0);await fit();
   await page.getByRole("combobox",{name:"Rola Bossa"}).selectOption("zastepca");await panel.waitFor();
   await page.getByRole("combobox",{name:"Rola Bossa"}).selectOption("czlonek");assert.equal(await panel.count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
