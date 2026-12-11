import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("GANGI dual editions isolate data; historical OCR, empty classic, save, archive and mode switch",async()=>{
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
   let calls=0;const errors=[];
   page.on("pageerror",e=>{errors.push(e.message);console.error("DUAL browser error:",e.message);});
   await page.route("**/*",async route=>{
    if(!route.request().url().startsWith(base+"/"))return route.abort();
    if(route.request().url()===base+"/api/gemini"){
     calls++;const body=route.request().postDataJSON();assert.match(body.prompt,/Jeśli na screenie widać tylko fragment listy, zwróć tylko widocznych graczy\./);assert.equal(body.tryb,undefined);assert.ok(body.base64);
     return route.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify({gang:{nazwa:"FAMILY",dywizja:1,moc:120,czlonkow:1,max:20},gracze:[{miejsce:1,nazwa:"Tester",poziom:120}]})}]}}]}});
    }
    return route.continue();
   });
   await page.goto(base+"/?view=gangi&dual=1");
   page.setDefaultTimeout(10000);
   const modern=page.getByRole("button",{name:/Nowa wersja/}),classic=page.getByRole("button",{name:/Stara wersja/});
   const upload=page.locator('input[type="file"][accept="image/*"]');
   await page.getByText(/Nowe zdjęcie stanu gangu/).waitFor();
   assert.equal(await classic.getAttribute("aria-pressed"),"true");
   assert.equal(await modern.getAttribute("aria-pressed"),"false");
   const tabs=page.getByRole("group",{name:"Wersja modułu GANGI"}).getByRole("button");
   assert.match(await tabs.nth(0).innerText(),/Stara wersja/);
   assert.match(await tabs.nth(1).innerText(),/Nowa wersja/);
   await modern.click();
   assert.equal(await modern.getAttribute("aria-pressed"),"true");
   await classic.click();
   assert.equal(await classic.getAttribute("aria-pressed"),"true");
   await page.getByText(/Brak danych nowego sezonu/).waitFor();
   assert.equal(await page.locator(".family-gangi-view").count(),0);
   assert.equal(await upload.count(),1);
   await page.screenshot({path:"test-results/gangi-classic-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:/Historia sezonów/}).click();
   await page.getByText(/Brak zakończonych sezonów/).waitFor();
   assert.equal(await upload.count(),0);
   await page.getByRole("button",{name:/Aktualny sezon/}).click();
   await upload.waitFor();
   const png=await page.screenshot();
   await upload.setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:png});
   page.once("dialog",d=>d.dismiss());
   await modern.click();
   assert.equal(await classic.getAttribute("aria-pressed"),"true");
   await page.getByRole("button",{name:/Odczytaj 1 screen/}).click();
   await page.getByText(/Sprawdź odczyt przed zapisem/).waitFor();
   assert.equal(calls,1);
   await page.getByLabel("Data screena").fill("2026-12-03");
   await page.getByLabel(/To jest NASZ gang/).check();
   const save=page.getByRole("button",{name:/Zapisz zdjęcie stanu/});
   if(await save.isDisabled())await page.getByLabel(/Zapisz mimo błędów/).check();
   await save.click();
   await page.getByText(/Sprawdź odczyt przed zapisem/).waitFor({state:"detached"});
   await page.locator("th").filter({hasText:"Rotacja"}).first().waitFor({state:"attached"});
   assert.match(await page.locator("tr").filter({hasText:"FAMILY"}).first().innerText(),/120/);
   await modern.click();
   const row=page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true});
   await row.waitFor();assert.match(await row.innerText(),/110/);assert.doesNotMatch(await row.innerText(),/120/);
   assert.equal(await upload.count(),1);
   await classic.click();
   assert.match(await page.locator("tr").filter({hasText:"FAMILY"}).first().innerText(),/120/);
   await page.getByText("Kopia statystyk GANGI",{exact:false}).first().click();
   page.once("dialog",d=>d.accept());
   await page.getByRole("button",{name:"Zakończ sezon starej wersji"}).click();
   await page.getByText(/Brak danych nowego sezonu/).waitFor();
   await page.getByRole("button",{name:/Historia sezonów/}).click();
   await page.getByText(/Zakończony sezon · tylko odczyt/).waitFor();
   assert.match(await page.locator("tr").filter({hasText:"FAMILY"}).first().innerText(),/120/);
   await modern.click();
   assert.match(await row.innerText(),/110/);
   await classic.click();
   await page.reload();
   await page.getByText(/Brak danych nowego sezonu/).waitFor();
   assert.equal(await classic.getAttribute("aria-pressed"),"true");
   await modern.click();
   await page.reload();
   await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).waitFor();
   assert.equal(await modern.getAttribute("aria-pressed"),"true");
   await page.evaluate(()=>localStorage.setItem("family-gangi-edition","invalid"));
   await page.reload();
   await page.getByText(/Brak danych nowego sezonu/).waitFor();
   assert.equal(await classic.getAttribute("aria-pressed"),"true");
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
