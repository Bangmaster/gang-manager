import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";

test("REPORT visual uses existing results and controls on compact screens without live services",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.addInitScript(()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.__reportCopied=text}}});});
   await page.goto(base+"/?view=report-visual");
   const report=page.locator(".family-report"), ranks=report.locator(".fr-rank-row");
   const checkWidth=async label=>{assert.ok(await report.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1}),width+" "+label+" report overflow");assert.ok(await report.locator(".fr-panel,.fr-pod,.fr-rank-row,.fr-profile").evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+1)),width+" "+label+" child overflow");};
   await report.getByRole("button",{name:"cały sezon",exact:true}).click();
   await report.getByRole("checkbox",{name:"Opisy z humorem"}).uncheck();
   assert.equal(await ranks.count(),20);
   assert.equal(await report.locator(".fr-pod").count(),3);
   assert.match(await ranks.first().innerText(),/BardzoDługiNickTestowyBezSpacjiDoWeryfikacji/);
   assert.equal(await ranks.first().locator(".fr-value").innerText(),"+300");
   assert.equal(await report.locator(".fr-stats strong").first().innerText(),"+130");
   assert.equal(await ranks.last().locator(".fr-value").innerText(),"—");
   assert.equal(await ranks.last().locator(".fr-percent").innerText(),"—");
   assert.equal(await report.locator(".fr-comments").count(),0);
   await checkWidth("asia");
   await page.screenshot({path:"test-results/report-visual-asia-"+width+".png",fullPage:true});
   const copy=report.getByRole("button",{name:/Kopiuj raport \(tekst do czatu\)/});
   await copy.click();let copied=await page.evaluate(()=>window.__reportCopied);assert.match(copied,/RAPORT GANGU/);assert.match(copied,/Mediana gangu: \+130 lvl/);
   await report.getByRole("button",{name:/AZJA/}).click();
   await report.getByRole("button",{name:"7 dni",exact:true}).click();
   assert.equal(await ranks.first().locator(".fr-value").innerText(),"+150");
   await report.getByRole("button",{name:/Zwiększ liczbę Card Heistów/}).click();
   assert.equal(await report.locator(".fr-stepper output").innerText(),"1");
   await report.getByRole("button",{name:/EUROPA/}).click();
   assert.equal(await ranks.count(),20);
   assert.match(await ranks.first().locator(".fr-detail").innerText(),/walk/);
   await checkWidth("europa");
   await page.screenshot({path:"test-results/report-visual-europa-"+width+".png",fullPage:true});
   await page.reload();assert.equal(await report.getByRole("button",{name:/EUROPA/}).getAttribute("aria-pressed"),"true");assert.equal(await report.getByRole("button",{name:"7 dni",exact:true}).getAttribute("aria-pressed"),"true");assert.equal(await report.locator(".fr-stepper output").innerText(),"1");assert.equal(await report.getByRole("checkbox",{name:"Opisy z humorem"}).isChecked(),false);
   await report.getByRole("button",{name:/Zmniejsz liczbę Card Heistów/}).click();assert.equal(await report.locator(".fr-stepper output").innerText(),"0");
   await report.getByRole("checkbox",{name:"Opisy z humorem"}).check();
   await report.getByRole("combobox",{name:"Wybierz gracza"}).selectOption("TEST 02");assert.equal(await report.locator(".fr-profile").count(),1);
   await report.locator(".fr-profile").getByRole("button",{name:/Kopiuj/}).click();assert.match(await page.evaluate(()=>window.__reportCopied),/TEST 02/);
   await report.getByRole("combobox",{name:"Wybierz gracza"}).selectOption("__wszyscy");assert.equal(await report.locator(".fr-profile").count(),20);
   await report.getByRole("button",{name:/Kopiuj wszystkie raporty/}).click();assert.match(await page.evaluate(()=>window.__reportCopied),/NOWY TEST/);
   await checkWidth("profiles");
   await report.getByRole("combobox",{name:"Wybierz gracza"}).selectOption("");
   await report.getByRole("button",{name:/AZJA/}).click();
   await page.getByRole("combobox",{name:"Scenariusz demo"}).selectOption("flat");assert.equal(await report.locator(".fr-pod").count(),0);
   await page.getByRole("combobox",{name:"Scenariusz demo"}).selectOption("empty");assert.match(await report.locator(".fr-empty").innerText(),/Brak zapisanych walk/);assert.equal(await report.locator(".fr-stats").count(),0);assert.equal(await report.getByRole("combobox",{name:"Wybierz gracza"}).count(),1);
   assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
