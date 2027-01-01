import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("TALIE mobile: existing slots, rewards, duplicate and occupied number protection at 320/360/393/430px",async()=>{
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
   await page.goto(base+"/?view=talie");
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px document overflow");
   const row=name=>page.getByRole("button",{name,exact:true});
   // Manual deck: occupied and repeated numbers stay blocked, an empty slot keeps its rewards.
   await row("Dodaj ręcznie").click();
   await page.getByLabel("Nazwa talii",{exact:true}).fill("Manual test");
   const select=page.getByLabel("Wybierz istniejącą talię"),save=page.getByRole("button",{name:/Zapisz talię nr|Wybierz numer talii/});
   await select.selectOption("4");
   await page.getByRole("alert").waitFor();
   assert.equal(await save.isEnabled(),false);
   await select.selectOption("3");
   await page.getByText("Nr 3 zajmuje „Zajęta”.",{exact:true}).waitFor();
   assert.equal(await save.isEnabled(),false);
   await select.selectOption("2");
   await page.getByText("Miejsce nr 2 jest puste.",{exact:true}).waitFor();
   assert.equal(await page.getByLabel("Nagroda K5",{exact:true}).count(),0);
   assert.equal(await page.getByText("Nagrody zostają bez zmian:",{exact:false}).count(),1);
   await fit();
   await page.screenshot({path:"test-results/talie-manual-"+width+".png",fullPage:true});
   await row("Zapisz talię nr 2").click();
   await row("2. Manual test, 0 kart").waitFor();
   // A saved manual deck opens ready for its cards.
   await page.getByLabel("Nazwa nowej karty",{exact:true}).fill("Ręczna karta");
   await row("Dodaj").click();
   await row("2. Manual test, 1 karta").waitFor();
   await page.getByLabel("Nazwa nowej karty",{exact:true}).fill("Ręczna karta");
   await row("Dodaj").click();
   await page.getByText("Karta o tej nazwie już jest w talii.",{exact:true}).waitFor();
   await row("Gotowe").click();
   // Screenshot into an empty slot.
   await row("Dodaj ze screena").click();
   await page.locator('input[type=file]').setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:Buffer.from([1,2,3])});
   await page.getByText("OCR test",{exact:true}).waitFor();
   await select.selectOption("3");await save.click();
   await page.getByText("Ten numer zajmuje inna talia. Wybierz właściwy numer.",{exact:true}).waitFor();
   await select.selectOption("1");
   await page.getByText("Miejsce nr 1 jest puste.",{exact:true}).waitFor();
   assert.equal(await page.getByLabel("Nagroda K1",{exact:true}).count(),0);
   await row("Druga karta: Diamentowa, zmień typ").click();await row("Druga karta: Złota, zmień typ").click();
   await fit();
   await page.screenshot({path:"test-results/talie-ocr-"+width+".png",fullPage:true});
   await row("Zapisz talię nr 1").click();
   await row("1. OCR test, 2 karty").waitFor();
   assert.equal(await page.getByText("5 talii, 5 kart",{exact:true}).count(),1);
   // Editing is off until asked for; removing and renaming a card need a clear yes.
   assert.equal(await page.getByRole("button",{name:/^Usuń/}).count(),0);
   await row("Edytuj talię").click();
   await fit();
   await page.screenshot({path:"test-results/talie-edycja-"+width+".png",fullPage:true});
   await row("Usuń kartę Druga karta").click();
   await page.getByRole("alertdialog").waitFor();
   assert.equal(await row("Gotowe").isEnabled(),false);
   await row("Zostaw").click();
   await row("1. OCR test, 2 karty").waitFor();
   const name=page.getByLabel("Nazwa karty Druga karta",{exact:true});
   await name.fill("Poprawiona");await row("Gotowe").click({force:true});
   await page.getByRole("alertdialog",{name:"Zmienić na „Poprawiona”?"}).waitFor();
   await fit();await page.screenshot({path:"test-results/talie-zmiana-nazwy-"+width+".png",fullPage:true});
   await row("Zostaw").click();
   assert.equal(await name.inputValue(),"Druga karta");
   await name.fill("Nowa karta");await name.press("Enter");
   await page.getByText("Karta „Nowa karta” już jest w tej talii.",{exact:true}).waitFor();
   assert.equal(await name.inputValue(),"Druga karta");
   await name.fill("Poprawiona");await name.press("Enter");
   await row("Zmień nazwę").click();
   await page.getByLabel("Nazwa karty Poprawiona",{exact:true}).waitFor();
   await row("Usuń kartę Nowa karta").click();await page.getByRole("alertdialog").getByRole("button",{name:"Usuń kartę",exact:true}).click();
   await row("1. OCR test, 1 karta").waitFor();
   // Rewards: a cleared circle is unknown, zero is a real value, an invalid number restores the old one.
   const k2=page.getByLabel("Nagroda K2",{exact:true}),nr=page.getByLabel("Numer talii",{exact:true});
   await k2.fill("");await k2.blur();await page.getByLabel("Nagroda K4",{exact:true}).fill("0");await page.getByLabel("Nagroda K4",{exact:true}).blur();
   await nr.fill("");await nr.blur();assert.equal(await nr.inputValue(),"1");
   await row("Gotowe").click();
   assert.deepEqual(await page.locator(".tl-kafel").allTextContents(),["K1100","K2—","K30","K40","K5500"]);
   const small=await page.evaluate(()=>[...document.querySelectorAll(".tl-view button,.tl-view input:not([type=file]),.tl-view select")].filter(e=>e.getBoundingClientRect().height<43.5).map(e=>e.outerHTML.slice(0,90)));
   assert.deepEqual(small,[]);
   await fit();assert.deepEqual(errors,[]);
   console.log("TALIE OCR/manual mobile PASS: "+width+"px");
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
