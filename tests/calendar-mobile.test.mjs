import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("Calendar mobile icons, stats, command form, backdate, edit/delete, failure and roles",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
   await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=calendar");
   const panel=page.getByRole("region",{name:"FAMILY CALENDAR"});await panel.waitFor();
   assert.match(await panel.getByRole("button",{name:/18\.12\.2026: Card Heist, Diamentowa wymiana/}).innerText(),/🎯.*💎/s);
   assert.match(await panel.getByRole("region",{name:"Analiza wydarzeń"}).innerText(),/26\.12\.2026/);
   assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1}),width+" overflow");
   await page.screenshot({path:"test-results/calendar-"+width+".png",fullPage:true});
   await panel.getByRole("button",{name:"Przejdź do rozpiski"}).click();await page.getByText("Rozpiska demo",{exact:true}).waitFor();
   await page.getByRole("button",{name:"COMMAND",exact:true}).click();
   await page.getByRole("button",{name:"Zaplanuj wydarzenie"}).click();
   const form=page.getByRole("form",{name:"Dodaj wydarzenie"});
   await form.getByLabel("Rodzaj wydarzenia").selectOption("inne");
   await form.getByLabel("Nazwa wydarzenia").fill("Bonus weekend");
   await form.getByLabel("Data rozpoczęcia").fill("2026-12-10");
   await form.getByLabel("Informacja dodatkowa").fill("Pierwszy start");
   await page.getByRole("button",{name:"Symuluj błąd zapisu"}).click();
   await form.getByRole("button",{name:"Dodaj do kalendarza"}).click();await form.getByRole("alert").waitFor();
   await page.getByRole("button",{name:"Symuluj błąd zapisu"}).click();
   await form.getByRole("button",{name:"Dodaj do kalendarza"}).click();await form.getByRole("status").waitFor();
   await page.getByRole("button",{name:"Kalendarz",exact:true}).click();await panel.waitFor();
   await panel.getByRole("button",{name:/10\.12\.2026: Bonus weekend/}).click();
   await panel.getByRole("button",{name:"Edytuj Bonus weekend"}).click();
   const edit=panel.getByRole("form",{name:"Edytuj wydarzenie"});
   await edit.getByLabel("Data rozpoczęcia").fill("2026-12-11");
   await edit.getByRole("button",{name:"Zapisz zmiany"}).click();
   await panel.getByRole("button",{name:"Usuń Bonus weekend"}).waitFor();
   await panel.getByRole("button",{name:"Usuń Bonus weekend"}).click();
   await panel.getByText("Brak zarejestrowanych wydarzeń.",{exact:true}).waitFor();
   await panel.getByRole("button",{name:"Następny miesiąc"}).click();await panel.getByText("Styczeń 2027",{exact:true}).waitFor();
   await panel.getByRole("button",{name:"Wróć do dzisiaj"}).click();
   await page.getByLabel("Rola demo").selectOption("czlonek");assert.equal(await panel.count(),0);
   await page.getByLabel("Rola demo").selectOption("zastepca");await panel.waitFor();
   assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
