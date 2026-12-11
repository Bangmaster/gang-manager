import test from "node:test";import assert from "node:assert/strict";import {createServer} from "node:http";import {readFile,mkdir} from "node:fs/promises";import {resolve,extname} from "node:path";import {chromium} from "playwright";
test("Command Center mobile, role routing, evidence links and local refresh",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,393,430,900]){
  const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base+"/?view=command");
  const panel=page.getByRole("region",{name:"FAMILY COMMAND CENTER"});await panel.waitFor();
  assert.match(await panel.innerText(),/1\/2/);assert.match(await panel.innerText(),/Ważna walka do kontroli/);
  assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1}),width+" panel overflow");
  await page.screenshot({path:"test-results/command-center-"+width+".png",fullPage:true});
  await panel.getByRole("button",{name:/Ważna walka do kontroli/}).click();assert.equal(await page.getByTestId("command-route").innerText(),"walki|history|w1");await page.locator(".family-battle-details-toggle[aria-expanded=true]").waitFor();
  await page.getByRole("button",{name:"Wróć do centrum"}).click();
  await panel.getByRole("button",{name:"Intelligence",exact:true}).click();await page.getByRole("region",{name:"FAMILY INTELLIGENCE",exact:true}).waitFor();
  await page.getByRole("button",{name:"Wróć do centrum"}).click();await panel.getByRole("textbox",{name:"Znajdź kartotekę gracza"}).fill("ALFA");await panel.getByRole("button",{name:/Kartoteka ALFA/}).click();await page.getByRole("dialog",{name:"Kartoteka gracza ALFA"}).waitFor();await page.getByRole("button",{name:"Zamknij profil"}).click();
  await panel.getByRole("button",{name:/Statystyki szczegółowe/}).click();await panel.getByText("📊 Dashboard admina",{exact:false}).waitFor();assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.getByRole("button",{name:"Zmień gotowość danych"}).click();assert.match(await panel.innerText(),/Dane gangu niepotwierdzone/);assert.equal(await panel.getByRole("button",{name:/Ważna walka do kontroli/}).count(),0);
  await page.getByRole("button",{name:"Zmień gotowość danych"}).click();await panel.getByRole("button",{name:"Przelicz lokalnie"}).click();
  await page.getByRole("combobox",{name:"Rola demo"}).selectOption("zastepca");await panel.waitFor();await page.getByRole("combobox",{name:"Rola demo"}).selectOption("czlonek");assert.equal(await panel.count(),0);assert.equal(await page.getByTestId("command-route").innerText(),"aktywna");
  assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
