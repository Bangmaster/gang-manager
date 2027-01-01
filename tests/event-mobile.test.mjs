import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("EVENT mobile: independent reset confirmation and reward-safe OCR/manual slots",async()=>{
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
   const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
   await page.goto(base+"/?view=event");
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px document overflow");
   await page.getByRole("button",{name:"Pomoc",exact:true}).click();await page.getByText("Wszystkie karty eventowe są diamentowe.",{exact:true}).waitFor();await fit();
   await page.getByRole("button",{name:"Edytuj talię",exact:true}).click();
   await page.getByText("Nagrody K4 i kolejne",{exact:true}).click();await page.getByLabel("Nagroda K4",{exact:true}).fill("444");await page.getByLabel("Nagroda K4",{exact:true}).blur();await page.getByLabel("Nagroda K5",{exact:true}).fill("0");await page.getByLabel("Nagroda K5",{exact:true}).blur();await page.getByLabel("Dodatkowy krąg nagrody",{exact:true}).fill("12");await page.getByLabel("Nagroda K12",{exact:true}).fill("1200");await page.getByLabel("Nagroda K12",{exact:true}).blur();await fit();
   await page.getByRole("button",{name:"Usuń kartę Old Event card 1",exact:true}).click();await page.getByRole("alertdialog").getByRole("button",{name:"Usuń kartę",exact:true}).click();
   await page.getByRole("button",{name:"1. Stary event 1, 8/9",exact:true}).waitFor();await page.getByLabel("Nazwa nowej karty",{exact:true}).fill("Dopisana");await page.getByRole("button",{name:"Dodaj",exact:true}).click();
   await page.getByRole("button",{name:"1. Stary event 1, 9/9",exact:true}).waitFor();assert.equal(await page.getByLabel("Nazwa nowej karty",{exact:true}).count(),0);
   await page.screenshot({path:"test-results/event-edycja-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"Gotowe",exact:true}).click();
   await page.getByRole("button",{name:/Zakończ event/}).click();
   const reset=page.getByRole("button",{name:"Wyczyść event",exact:true});
   assert.equal(await reset.isEnabled(),false);
   await page.getByLabel("Mam aktualną kopię zapasową").check();
   await fit();await reset.click();
   await page.getByText("Miejsca na nowy event są przygotowane.",{exact:false}).waitFor();
   assert.equal(await page.getByRole("button",{name:/Stary event/}).count(),0);
   assert.equal(await page.getByRole("button",{name:/Do uzupełnienia/}).count(),2);
   assert.equal(await page.getByRole("button",{name:/1\. Do uzupełnienia/}).count(),1);
   await page.getByRole("button",{name:"Dodaj ze screena",exact:true}).click();
   await page.locator("input[type=file]").setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:Buffer.from([1,2,3])});
   await page.getByText("OCR event",{exact:true}).waitFor();
   await page.getByLabel("Wybierz istniejącą talię").selectOption("1");
   await page.getByText("Miejsce nr 1 jest puste.",{exact:true}).waitFor();assert.equal(await page.getByText("K4: 444",{exact:true}).count(),1);assert.equal(await page.getByText("K5: 0",{exact:true}).count(),1);assert.equal(await page.getByText("K12: 1 200",{exact:false}).count()+await page.getByText("K12: 1200",{exact:false}).count(),1);
   assert.equal(await page.getByText("K2: 0",{exact:true}).count(),1);
   await fit();await page.screenshot({path:"test-results/event-ocr-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"Zapisz talię nr 1",exact:true}).click();
   await page.getByRole("button",{name:/1\. OCR event/}).waitFor();
   await page.getByRole("button",{name:"Dodaj ręcznie",exact:true}).click();
   await page.getByLabel("Nazwa talii",{exact:true}).fill("Ręczny event");
   await page.getByLabel("Wybierz istniejącą talię").selectOption("2");
   await page.getByRole("button",{name:"Zapisz talię nr 2",exact:true}).click();
   await page.getByRole("button",{name:/2\. Ręczny event/}).waitFor();
   assert.equal(await page.getByRole("button",{name:/Do uzupełnienia/}).count(),0);
   await fit();assert.deepEqual(errors,[]);
   console.log("EVENT reset OCR/manual mobile PASS: "+width+"px");
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
