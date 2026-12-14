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
   await page.getByRole("button",{name:"+ Ręcznie"}).click();
   await page.getByLabel("Nazwa talii",{exact:true}).fill("Manual test");
   const select=page.getByLabel("Wybierz istniejącą talię");
   await select.selectOption("4");
   await page.getByRole("alert").waitFor();
   assert.equal(await page.getByRole("button",{name:"Dodaj",exact:true}).isEnabled(),false);
   await select.selectOption("3");
   assert.equal(await page.getByRole("button",{name:"Dodaj",exact:true}).isEnabled(),false);
   await select.selectOption("2");
   await page.getByText("✓ Znaleziono pustą talię #2",{exact:true}).waitFor();
   assert.equal(await page.getByLabel("Nagroda K5",{exact:true}).count(),0);
   assert.equal(await page.getByText("🔒 Nagrody K1–K5 pozostają bez zmian",{exact:true}).count(),1);
   await fit();
   await page.screenshot({path:"test-results/talie-manual-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"Uzupełnij talię #2",exact:true}).click();
   await page.getByRole("button",{name:"#2 Manual test",exact:true}).waitFor();
   await page.getByRole("button",{name:/OCR nowej talii/}).click();
   await page.locator('input[type=file]').setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:Buffer.from([1,2,3])});
   await page.getByText("OCR test",{exact:true}).waitFor();
   await page.getByLabel("Wybierz istniejącą talię").selectOption("1");
   assert.equal(await page.getByText("✓ Znaleziono pustą talię #1",{exact:true}).count(),1);
   assert.equal(await page.getByText("Nagroda K1 (amunicja) dla nowej talii",{exact:true}).count(),0);
   await fit();
   await page.screenshot({path:"test-results/talie-ocr-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"✓ Uzupełnij talię #1",exact:true}).click();
   await page.getByRole("button",{name:"#1 OCR test",exact:true}).waitFor();
   assert.equal(await page.getByText("⚙️ Talie (5)",{exact:true}).count(),1);
   await fit();assert.deepEqual(errors,[]);
   console.log("TALIE OCR/manual mobile PASS: "+width+"px");
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
