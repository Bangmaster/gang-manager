import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("PLAYER PROFILE real DANE and WALKI entry points, mobile fit and circle permissions",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,393,430,900]){
  const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"});const errors=[],external=[];page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base+"/?view=profile");const open=page.getByRole("button",{name:"Profil VITO",exact:true});await open.click();
  const dialog=page.getByRole("dialog",{name:"Kartoteka gracza VITO"});await dialog.waitFor();
  assert.match(await dialog.innerText(),/112\/135 kart/);assert.match(await dialog.innerText(),/Krąg K3/);assert.match(await dialog.innerText(),/100%/);assert.match(await dialog.innerText(),/4\/5/);
  const checkFit=async d=>assert.ok(await d.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&e.scrollWidth<=e.clientWidth+1}),width+" profile overflow");
  await checkFit(dialog);
  for(const selector of [".pp-hero",".pp-avatar"]){
   assert.match(await dialog.locator(selector).evaluate(e=>getComputedStyle(e).backgroundImage),/header-family-friend\.webp/);
  }
  assert.equal(await page.getByTestId("profile-writes").textContent(),"0");
  await page.screenshot({path:"test-results/player-profile-"+width+".png"});
  await dialog.getByRole("button",{name:"Opcje administracyjne profilu"}).click();
  await dialog.getByRole("combobox",{name:"Krąg profilu VITO"}).selectOption("4");
  assert.match(await dialog.innerText(),/Krąg K4/);assert.equal(await page.getByTestId("profile-writes").textContent(),"1");
  await dialog.getByRole("button",{name:"Zamknij profil"}).click();await page.getByRole("button",{name:"GŁÓWNE",exact:true}).click();
  await open.click();assert.match(await dialog.innerText(),/Krąg K2/);await dialog.getByRole("button",{name:"Opcje administracyjne profilu"}).click();await dialog.getByRole("combobox",{name:"Krąg profilu VITO"}).selectOption("6");assert.match(await dialog.innerText(),/Krąg K6/);await dialog.getByRole("button",{name:"Zamknij profil"}).click();
  await page.getByRole("button",{name:"WALKI",exact:true}).click();await page.getByRole("button",{name:/^Sezon, podsumowanie/}).click();
  await page.locator(".war-summary-damage").getByRole("button",{name:"Profil VITO",exact:true}).click();assert.match(await dialog.innerText(),/Krąg K4/);await dialog.getByRole("button",{name:"Zamknij profil"}).click();
  await page.locator(".war-summary-attendance").getByRole("button",{name:"Profil VITO",exact:true}).click();await dialog.getByRole("button",{name:"Zamknij profil"}).click();
  await page.getByRole("combobox",{name:"Rola demo"}).selectOption("czlonek");await page.locator(".war-summary-attendance").getByRole("button",{name:"Profil LUNA",exact:true}).click();
  const luna=page.getByRole("dialog",{name:"Kartoteka gracza LUNA"});assert.equal(await luna.getByRole("button",{name:"Opcje administracyjne profilu"}).count(),0);assert.equal(await luna.getByText("Potwierdzone sesje",{exact:true}).count(),0);await luna.getByRole("button",{name:"Zamknij profil"}).click();
  await page.getByRole("button",{name:"DANE",exact:true}).click();await page.locator(".gm-members button").filter({hasText:"VITO"}).dblclick();await dialog.waitFor();await page.keyboard.press("Escape");await dialog.waitFor({state:"detached"});
  await page.locator(".gm-members button").filter({hasText:"BardzoDługiNickTestowyBezSpacji"}).click();await page.getByRole("button",{name:"Profil BardzoDługiNickTestowyBezSpacji",exact:true}).click();const empty=page.getByRole("dialog",{name:"Kartoteka gracza BardzoDługiNickTestowyBezSpacji"});await checkFit(empty);assert.match(await empty.innerText(),/Brak zapisanych wyników/);await empty.getByRole("button",{name:"Zamknij profil"}).click();
  assert.equal(await page.getByTestId("profile-writes").textContent(),"2");assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
