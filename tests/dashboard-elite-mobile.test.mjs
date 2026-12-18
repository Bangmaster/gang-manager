import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";

test("Dashboard Elite: both entrypoints, accessible details, preserved metrics and mobile overflow",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/" ? "/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),external=[],errors=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=dashboard-elite");
   const dashboard=page.getByRole("region",{name:"Dashboard admina",exact:true});
   const fit=async()=>assert.ok(await dashboard.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1;}),width+" dashboard overflow");
   const inspect=async()=>{
    await dashboard.waitFor();await fit();
    const tiles=dashboard.locator(".fd-grid").first();
    assert.match(await tiles.innerText(),/Członkowie\s+3/);
    assert.match(await tiles.innerText(),/Online w aplikacji\s+1/);
    assert.match(await tiles.innerText(),/Aktywna wymiana\s+1\/2/);
    assert.match(await tiles.innerText(),/Kolekcja główna\s+50%/);
    assert.equal(await dashboard.locator(".fd-podium-card").count(),3);
    assert.match(await dashboard.locator(".fd-rank-1").innerText(),/ALFA\s+100%/);
    assert.equal(await dashboard.locator("details[open]").count(),0);
    for(const title of ["Pełny ranking kolekcji","Statystyki wymian","Ranking wojowników","Najmocniejsze i najsłabsze talie","Szacowana amunicja","Aktywność członków"]){
     const summary=dashboard.locator("summary").filter({hasText:title});await summary.focus();await page.keyboard.press("Enter");
     assert.ok(await summary.evaluate(e=>e.parentElement.open),title+" did not open");
    }
    await fit();assert.match(await dashboard.innerText(),/BardzoDługiNickBezSpacjiDoTestuDashboardu/);
    assert.match(await dashboard.innerText(),/Zapisane wpisy legacy, nie potwierdzona obecność/);
    assert.match(await dashboard.innerText(),/Nie potwierdzili ostatnich wymian \(1 osób\)/);
    assert.match(await dashboard.innerText(),/Śr\. liczba potwierdzeń/);
    assert.match(await dashboard.innerText(),/Bardzo długa nazwa talii do testu zawijania/);
    assert.match(await dashboard.innerText(),/To nie jest aktualny stan amunicji/);
   };
   await inspect();await page.screenshot({path:"test-results/dashboard-elite-testy-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"COMMAND Dashboard"}).click();
   await page.getByRole("button",{name:/Statystyki szczegółowe/}).click();await inspect();
   await page.screenshot({path:"test-results/dashboard-elite-command-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"TESTY Dashboard"}).click();
   await page.getByRole("button",{name:"Zmień dane demo"}).click();await dashboard.waitFor();await fit();
   assert.equal(await dashboard.locator(".fd-podium-card").count(),0);
   assert.match(await dashboard.innerText(),/Brak aktywnej wymiany/);
   assert.match(await dashboard.innerText(),/Brak członków do wyświetlenia/);
   assert.ok(!/NaN|Infinity/.test(await dashboard.innerText()));
   await page.getByRole("combobox",{name:"Rola Dashboard"}).selectOption("zastepca");await dashboard.waitFor();
   await page.getByRole("combobox",{name:"Rola Dashboard"}).selectOption("czlonek");assert.equal(await dashboard.count(),0);
   assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
