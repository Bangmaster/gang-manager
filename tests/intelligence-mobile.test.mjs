import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("Intelligence inside real RaportView: mobile, evidence, profiles, roles and readiness",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,393,430,900]){
  const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base+"/?view=intelligence");
  assert.equal(await page.getByText("Raport: jak komu idzie",{exact:false}).count(),1);
  const launch=page.getByRole("button",{name:/FAMILY INTELLIGENCE 1.0/});await launch.click();
  const panel=page.getByRole("region",{name:"FAMILY INTELLIGENCE",exact:true});
  await panel.waitFor();
  assert.equal(await panel.locator(".fi-card").count(),4);
  const priority=panel.getByRole("article",{name:"Do rozmowy ALFA"});
  assert.match(await priority.innerText(),/Niepotwierdzone sesje\s*2\/3/);
  const support=panel.getByRole("article",{name:"Do wsparcia BRAVO"});assert.match(await support.innerText(),/-40%/);
  const loyalty=panel.getByRole("article",{name:"Wyróżnienia CHARLIE"});assert.match(await loyalty.innerText(),/3\/3/);
  assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1}),width+" panel overflow");
  assert.equal(await panel.locator(".fi-card").evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)),true);
  await page.screenshot({path:"test-results/intelligence-"+width+".png",fullPage:true});
  await priority.getByText("Sprawdź dowody i ograniczenia").click();assert.match(await priority.innerText(),/Walka 0/);
  await priority.getByRole("button",{name:/Kartoteka ALFA/}).click();const dialog=page.getByRole("dialog",{name:"Kartoteka gracza ALFA"});await dialog.waitFor();await dialog.getByRole("button",{name:"Zamknij profil"}).click();
  await panel.getByRole("button",{name:/Do wsparcia/}).click();assert.equal(await panel.locator(".fi-card").count(),1);
  await panel.getByRole("button",{name:/Do wsparcia/}).click();assert.equal(await panel.locator(".fi-card").count(),4);
  await page.getByRole("button",{name:"Zmień gotowość danych"}).click();assert.equal(await panel.locator(".fi-card").count(),0);assert.match(await panel.innerText(),/Rekomendacje wstrzymano/);
  await page.getByRole("button",{name:"Zmień gotowość danych"}).click();assert.equal(await panel.locator(".fi-card").count(),4);
  await page.getByRole("combobox",{name:"Rola demo"}).selectOption("zastepca");assert.equal(await panel.locator(".fi-card").count(),4);
  await page.getByRole("combobox",{name:"Rola demo"}).selectOption("czlonek");assert.equal(await launch.count(),0);
  assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");
  await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
