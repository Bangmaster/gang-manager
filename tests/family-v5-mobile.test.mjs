import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("ACHIEVEMENTS tab: own badges, public tiers, private progress, trophies, weekly issues and readiness",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=leadership");const panel=page.getByRole("region",{name:"Osiągnięcia",exact:true});
   const open=name=>panel.getByRole("button",{name,exact:true}).click();
   const fits=async label=>assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1&&[...e.querySelectorAll("*")].every(x=>x.closest("svg")||x.getBoundingClientRect().right<=innerWidth+1)),label+" overflow at "+width);
   const shot=name=>page.screenshot({path:"test-results/achievements-"+name+"-"+width+".png",fullPage:true});
   // A member starts on the own page; every badge row opens its thresholds.
   assert.equal(await panel.getByRole("button",{name:"Moje",exact:true}).getAttribute("aria-pressed"),"true");
   assert.equal(await panel.locator(".fa-badge").count(),10);
   assert.match(await panel.locator(".fa-score").innerText(),/BRAVO/);
   await panel.getByRole("button",{name:/Wojownik/}).click();
   assert.equal(await panel.locator(".fa-targets span").count(),4);
   assert.ok(await panel.locator("button").evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));
   await fits("moje");await shot("moje");
   // Other players show tiers only, never the exact Feniks progress.
   await open("Gracze");
   assert.equal(await panel.locator(".fa-player").count(),2);
   await panel.getByRole("button",{name:/ALFA/}).click();
   assert.equal(await panel.locator(".fa-mini>div").count(),10);
   assert.doesNotMatch(await panel.innerText(),/%/);
   await fits("gracze");await shot("gracze");
   await open("Otwórz kartotekę");const dialog=page.getByRole("dialog",{name:"Kartoteka gracza ALFA"});
   await dialog.getByRole("button",{name:/FAMILY LEGACY/}).click();
   assert.equal(await dialog.locator(".fv5-award").count(),40);
   await dialog.getByRole("button",{name:/Feniks Brązowa/}).click();
   await dialog.getByText("Dokładny progres jest widoczny",{exact:false}).waitFor();
   await dialog.getByRole("button",{name:"Zamknij szczegóły"}).click();
   await dialog.getByRole("button",{name:"Zdobyte",exact:true}).click();
   assert.ok(await dialog.locator(".fv5-award").count()<40);
   await dialog.getByRole("button",{name:"Zamknij profil"}).click();
   await open("Rekordy");
   assert.equal(await panel.locator(".fa-record").count(),15);
   assert.match(await panel.getByRole("article",{name:"Suma DMG"}).innerText(),/ALFA[\s\S]*BRAVO/);
   await fits("rekordy");await shot("rekordy");
   await open("Gang");assert.equal(await panel.locator(".fa-record").count(),7);
   const battles=panel.getByRole("article",{name:"Najmocniejsze walki"});
   assert.equal(await battles.locator("li").count(),3);
   await battles.getByRole("button",{name:/Pokaż TOP 10/}).click();assert.equal(await battles.locator("li").count(),10);
   await panel.getByText("Jak to liczymy").click();
   await panel.getByText(/brak wyniku przerywają serię/).waitFor();
   await fits("gang");await shot("gang");
   await open("Sezony");assert.equal(await panel.locator(".fa-season").count(),1);
   await fits("sezony");await shot("sezony");
   await open("Tygodnik");
   const select=panel.getByLabel("Wybierz tydzień");assert.ok(await select.locator("option").count()>=2);
   const first=await select.inputValue();
   assert.ok(await panel.getByRole("button",{name:"Nowszy tydzień"}).isDisabled());
   await panel.getByRole("button",{name:"Starszy tydzień"}).click();
   assert.notEqual(await select.inputValue(),first);
   await panel.getByRole("button",{name:"Nowszy tydzień"}).click();
   assert.equal(await select.inputValue(),first);
   await panel.getByText(/^Walki bez zapisanego wyniku: \d+\.$/).waitFor();
   await fits("tygodnik");await shot("tygodnik");
   // Leadership: exact progress in a dossier; a login without a player card starts on the list.
   await page.getByLabel("Rola Leadership").selectOption("admin");
   await page.getByRole("button",{name:"Profil ALFA"}).click();
   await dialog.getByRole("button",{name:/FAMILY LEGACY/}).click();
   await dialog.getByRole("button",{name:/Feniks Brązowa/}).click();
   await dialog.getByText("Warunek spełniony.",{exact:true}).waitFor();
   await dialog.getByRole("button",{name:"Zamknij profil"}).click();
   await page.getByLabel("Rola Leadership").selectOption("zastepca");
   await open("Moje");await panel.getByText(/nie ma swojej kartoteki/).waitFor();
   // Partial data: a confirmed minimum is shown and flagged, never a silent zero.
   await page.getByLabel("Rola Leadership").selectOption("czlonek");
   await page.getByRole("button",{name:"Dane mieszane V5"}).click();
   await open("Moje");
   assert.match(await panel.getByRole("button",{name:/Niszczyciel/}).innerText(),/Brak potwierdzonych danych/);
   assert.match(await panel.getByRole("button",{name:/Wojownik/}).innerText(),/10 z 18 do srebra/);
   await open("Tygodnik");
   await panel.getByText(/Niepełny zapis — suma obejmuje tylko zapisane DMG/).waitFor();
   assert.notEqual(await panel.locator(".fa-week-damage").innerText(),"—");
   await fits("mixed");
   await page.getByRole("button",{name:"Zmień gotowość Leadership"}).click();
   await panel.getByText("Osiągnięcia oczekują na potwierdzone dane.").waitFor();
   assert.equal(await panel.locator(".fa-card").count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
