import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {MOTYWY,APPEARANCE_KEY} from "../src/familyAppearance.mjs";

test("appearance: actual shared controls in isolated Chromium, eight themes and both positions/behaviors, roles, persistence",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".svg":"image/svg+xml"};
 const server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,"http://localhost").pathname,file=resolve(root,"."+(path==="/"?"/index.html":path));
  if(!file.startsWith(root+"/"))throw Error("path");
  res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});
  res.end(await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  await mkdir("test-results",{recursive:true});
  for(const [role,width] of [["admin",320],["zastepca",393],["czlonek",430],["admin",1024]]){
   const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:"block"});
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base+"/?view=appearance&role="+role);
   const appearance=page.locator(".family-appearance"),nav=page.locator(".family-nav"),scroll=page.locator(".family-scroll");
   await appearance.waitFor();
   await page.getByRole("button",{name:"Zawsze widoczny",exact:false}).click();
   for(const [id,m] of Object.entries(MOTYWY)){
    await appearance.locator(".appearance-theme-grid").getByRole("button",{name:m.nazwa,exact:true}).click();
    assert.equal(await appearance.locator(".appearance-theme-grid").getByRole("button",{name:m.nazwa,exact:true}).getAttribute("aria-pressed"),"true");
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()),m.bg);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--family-tone").trim()),id==="gold"?"":m.accent);
    assert.equal(await page.evaluate(()=>document.documentElement.getAttribute("data-family-theme")),id==="gold"?null:id);
    const scene=await page.locator(".gm-header").evaluate(e=>getComputedStyle(e,"::before").backgroundImage);
    if(id==="gold")assert.match(scene,/header-family-friend\.webp/);else{assert.doesNotMatch(scene,/header-family-friend/);assert.match(scene,/gradient|data:image\/svg/);}
    assert.equal(await nav.locator("button").count(),role==="czlonek"?5:13);
    assert.deepEqual(await nav.locator("button").evaluateAll(es=>es.map(e=>e.dataset.tab)).then(ids=>ids.slice(ids.indexOf("dane"),ids.indexOf("dane")+2)),["dane","osiagniecia"]);
    if(role!=="czlonek")assert.deepEqual(await nav.locator("button").evaluateAll(es=>es.map(e=>e.dataset.tab)).then(ids=>ids.slice(ids.indexOf("walki"),ids.indexOf("walki")+2)),["walki","testy"]);
    else assert.equal(await nav.locator('[data-tab="testy"]').count(),0);
    assert.equal(await nav.locator('[data-tab="command"] .gm-family-crown').count(),role==="czlonek"?0:1);
    assert.ok(await nav.locator("button").evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));
    assert.equal(await nav.locator(".family-nav-notice").count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+" overflow");
    if(width===393)await page.screenshot({path:"test-results/appearance-"+id+".png"});
   }
   for(const [position,label] of [["top","Na górze"],["bottom","Na dole"]]){
    await appearance.getByRole("button",{name:label,exact:true}).click();
    assert.equal(await nav.getAttribute("data-position"),position);
    await scroll.evaluate(e=>{e.scrollTop=500;});await page.waitForTimeout(100);
    assert.ok(await nav.isVisible());
    await appearance.getByRole("button",{name:"Automatyczne ukrywanie",exact:false}).click();
    await scroll.evaluate(e=>{e.scrollTop=0;});await page.waitForTimeout(100);
    await scroll.evaluate(e=>{e.scrollTop=500;});await nav.waitFor({state:"hidden"});
    await scroll.evaluate(e=>{e.scrollTop=200;});await nav.waitFor({state:"visible"});
    await appearance.getByRole("button",{name:"Zawsze widoczny",exact:false}).click();
   }
   await appearance.locator(".appearance-size-grid button").filter({hasText:"duży"}).click();
   let stored=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),APPEARANCE_KEY);
   assert.deepEqual(stored,{motyw:"casino",uklad:"bottom",rozmiar:"duży",widocznosc:"always"});
   await page.reload();await appearance.waitFor();
   assert.equal(await nav.getAttribute("data-position"),"bottom");
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()),MOTYWY.casino.bg);
   assert.equal(await nav.locator('[data-tab="wynik"],[data-tab="wynikV3"],[data-tab="wynikV4"]').count(),0);
   if(role!=="czlonek"){
    await nav.locator('[data-tab="generatory"]').click();
    assert.equal(await page.locator("[data-generator]").count(),4);
    for(const [id,tab,type] of [["v1","wynik","diamentowe"],["v3","wynikV3","diamentowe"],["event-v4","wynikV4","event"],["v4","wynikV4","złote"]]){
     await page.locator('[data-generator="'+id+'"]').click();
     assert.equal(await page.getByTestId("appearance-tab").textContent(),tab);
     assert.equal(await page.getByTestId("generator-type").textContent(),type);
     assert.equal(await nav.locator('[data-tab="generatory"]').getAttribute("aria-current"),"page");
     await page.getByRole("button",{name:"‹ Generatory",exact:true}).click();
    }
   }else assert.equal(await nav.locator('[data-tab="generatory"]').count(),0);
   await nav.locator('[data-tab="aktywna"]').click();
   assert.equal(await page.getByTestId("appearance-tab").textContent(),"aktywna");
   assert.equal(await nav.locator('[data-tab="aktywna"]').getAttribute("aria-current"),"page");
   assert.equal(await page.locator(".cc-result-win").evaluate(e=>getComputedStyle(e).color),"rgb(165, 224, 184)");
   assert.equal(await page.locator(".gm-card.gm-gold").evaluate(e=>getComputedStyle(e).getPropertyValue("--gm-metal").trim()),"#edc55d");
   await page.getByRole("button",{name:"Ustawienia wyglądu"}).click();
   await appearance.getByRole("button",{name:"Przywróć domyślny wygląd (Gold & Black)"}).click();
   assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),APPEARANCE_KEY),{motyw:"gold",uklad:"top",rozmiar:"normalny",widocznosc:"auto"});
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
