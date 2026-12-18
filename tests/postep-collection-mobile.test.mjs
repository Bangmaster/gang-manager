import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";

test("Postęp collection: true TESTY mount, circles, mobile layout and no live backend",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/" ? "/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),external=[],errors=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=postep-collection");
   const region=page.getByRole("region",{name:"Postęp sezonu gangu",exact:true});
   const fit=async()=>assert.ok(await region.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1;}),width+" progress overflow");
   const scenario=page.getByRole("combobox",{name:"Scenariusz Postęp"});
   await region.waitFor();await fit();
   assert.match(await region.locator(".fp-ring").innerText(),/33%/);
   assert.match(await region.locator(".fd-rank-1").innerText(),/BardzoDługiNickBezSpacjiDoTestuPostępu/);
   assert.match(await region.locator(".fd-rank-1").innerText(),/26\s+kart łącznie/);
   assert.match(await region.locator(".fp-rank-row").first().innerText(),/Krąg 6/);
   assert.match(await region.locator(".fp-rank-row").first().innerText(),/20%/);
   assert.equal(await region.locator(".fp-near-row").count(),3);
   assert.match(await region.locator(".fp-near").innerText(),/AMMO nieznane/);
   assert.equal(await region.locator(".fd-deck").count(),2);
   await page.screenshot({path:"test-results/postep-collection-"+width+".png",fullPage:true});
   for(const [state,podium] of [["loading",0],["empty",0],["no-decks",0],["single",1],["two",2],["complete",3]]){
    await scenario.selectOption(state);await fit();assert.equal(await region.locator(".fd-podium-card").count(),podium,state);
    assert.ok(!/NaN|Infinity/.test(await region.innerText()));
    if(state==="loading")assert.match(await region.innerText(),/Oczekiwanie na aktualne dane/);
    if(state==="complete"){assert.equal(await region.locator(".fp-near-row").count(),0);assert.match(await region.locator(".fp-ring").innerText(),/100%/);}
   }
   await page.getByRole("combobox",{name:"Rola Postęp"}).selectOption("czlonek");assert.equal(await region.count(),0);
   assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
