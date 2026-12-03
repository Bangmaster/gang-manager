import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("GANGI mobile: active season, read-only archive and simulated reset at 320/360/393/430px",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}
  catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base+"/?view=gangi");
   const active=page.getByRole("button",{name:/Aktualny sezon/}),history=page.getByRole("button",{name:/Historia sezonów/});
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px document overflow");
   await page.getByText(/Nowe zdjęcie stanu gangu/).waitFor();
   assert.equal(await active.getAttribute("aria-pressed"),"true");
   assert.equal(await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).count(),1);
   assert.equal(await page.getByRole("button",{name:"☰ Lista"}).getAttribute("aria-pressed"),"true");
   const quick=page.locator(".gs-quick");
   assert.equal(await quick.locator(".gs-quick-row").count(),8);
   assert.equal(await quick.locator(".gs-quick-own").count(),1);
   assert.equal(await quick.locator(".gs-quick-values").count(),24);
   const compactHeight=await quick.locator(".gs-quick-row").evaluateAll(rows=>rows.reduce((s,r)=>s+r.getBoundingClientRect().height,0));
   await fit();
   await page.screenshot({path:"test-results/gangi-quick-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"▦ Karty"}).click();
   assert.equal(await page.getByText("Mediana lvl",{exact:true}).count(),8);
   const cardHeight=await page.locator(".gs-gang").evaluateAll(rows=>rows.reduce((s,r)=>s+r.getBoundingClientRect().height,0));
   assert.ok(compactHeight<cardHeight*0.6,"Quick list must substantially reduce height");
   await page.getByRole("button",{name:"☰ Lista"}).click();
   assert.equal(await quick.locator(".gs-quick-row").count(),8);
   await page.getByRole("button",{name:"Moc i dystans",exact:true}).click();
   assert.equal(await quick.locator("[aria-label=\"Rzeczywista zmiana mocy\"]").count(),8);
   await page.getByLabel("Sortuj gangi").selectOption("zmianaMocy");
   await page.getByRole("button",{name:"Szczegóły gangu RIVAL",exact:true}).click();
   await page.getByRole("region",{name:"Dystans FAMILY do rywala"}).waitFor();
   await fit();
   await page.getByRole("button",{name:"Szczegóły gangu RIVAL",exact:true}).click();
   await page.getByRole("button",{name:"Rozwój",exact:true}).click();
   await page.getByLabel("Sortuj gangi").selectOption("mediana");
   await page.getByLabel("Porównaj nasz gang 1:1").selectOption("other");
   await page.getByText("Miejsce #1",{exact:true}).waitFor();
   await fit();
   await history.click();
   await page.getByText(/Zakończony sezon · tylko odczyt/).waitFor();
   assert.equal(await history.getAttribute("aria-pressed"),"true");
   assert.equal(await page.getByText(/Nowe zdjęcie stanu gangu/).count(),0);
   assert.equal(await page.getByRole("button",{name:"☰ Lista"}).getAttribute("aria-pressed"),"true");
   await page.getByRole("button",{name:"Szczegóły gangu OLD RIVAL",exact:true}).click();
   await page.getByText("Historia zdjęć stanu:",{exact:true}).waitFor();
   const newcomer=page.getByRole("row",{name:/Newbie.*Dołączył/});await newcomer.waitFor();assert.match(await newcomer.innerText(),/\+20/);
   assert.equal(await page.getByRole("row",{name:/Departed/}).count(),0);
   assert.equal(await page.getByText("+60 lvl",{exact:true}).count(),1);
   const captain=page.getByRole("row",{name:/Suker.*Aktywny/});await captain.waitFor();assert.match(await captain.innerText(),/\+40/);
   assert.equal(await page.getByText("+70 lvl",{exact:true}).count(),1);
   assert.equal(await page.getByRole("button",{name:/Usuń gang|To nasz gang/}).count(),0);
   assert.equal(await page.getByRole("button",{name:"🗑",exact:true}).count(),0);
   await fit();
   await page.screenshot({path:"test-results/gangi-history-"+width+".png",fullPage:true});
   await active.click();
   await page.getByText(/Nowe zdjęcie stanu gangu/).waitFor();
   await page.getByRole("button",{name:"Symuluj reset (fixture)"}).click();
   await page.getByText(/Brak danych nowego sezonu/).waitFor();
   assert.equal(await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).count(),0);
   await fit();
   await history.click();
   await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).waitFor();
   const select=page.getByLabel("Wybierz zakończony sezon");
   assert.equal(await select.locator("option").count(),3);
   await select.selectOption("archive");
   await page.getByRole("button",{name:"Szczegóły gangu OLD RIVAL",exact:true}).waitFor();
   await fit();assert.deepEqual(errors,[]);
   console.log("GANGI active/history mobile PASS: "+width+"px");
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
