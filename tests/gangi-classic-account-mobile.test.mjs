import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("Classic GANGI names an account switch instead of a negative gain on phones",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}
  catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
  const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block"});
   page.setDefaultTimeout(10000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",r=>r.request().url().startsWith(base+"/")?r.continue():r.abort());
   await page.goto(base+"/?view=gangi&dual=1&konto=1");
   await page.locator("tr").filter({hasText:"FAMILY KONTA"}).first().click();
   const note=page.getByText(/Prawdopodobnie zmiana konta/);await note.waitFor();
   assert.equal(await note.innerText(),"🔄 Prawdopodobnie zmiana konta: Martur (3102) → Martur2 (1960)");
   const table=page.locator("table").filter({hasText:"Było"});
   assert.doesNotMatch(await table.innerText(),/−|3102/);
   assert.match(await table.innerText(),/Martur2 🔄\s+1929\s+1960\s+\+31/);
   assert.match(await table.innerText(),/WariaciK 🆕\s+1700\s+1720\s+\+20/);assert.equal(await table.locator('tbody tr').count(),5);
   assert.match(await table.innerText(),/Krystian\s+1995\s+2416\s+\+421/);
   assert.match(await page.getByText(/➖ Odeszli/).innerText(),/^➖ Odeszli: Sonny \(2653\)$/);
   assert.match(await page.getByText(/➕ Nowi/).innerText(),/^➕ Nowi: WariaciK \(1720\)$/);
   const box=await note.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width,"note overflows at "+width);
   await note.scrollIntoViewIfNeeded();
   await page.screenshot({path:"test-results/gangi-classic-account-"+width+".png"});
   await page.getByRole("button",{name:"ostatni krok"}).click();
   assert.equal(await note.count(),0);
   assert.match(await table.innerText(),/Martur2\s+1929\s+1960\s+\+31/);
   await page.goto(base+"/?view=gangi&dual=1&konto=swieze");
   await page.locator("tr").filter({hasText:"FAMILY KONTA"}).first().click();
   assert.match(await table.innerText(),/Martur2 🔄\s+—\s+1929\s+nowe konto/);
   const last=await table.locator("tr").last().boundingBox();assert.ok(last.x>=0&&last.x+last.width<=width,"row overflows at "+width);
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
