import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("Classic GANGI shows clean nicks, joins players by hand and asks who is who before saving, on phones",async()=>{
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
   let prompt="";
   const reply={gang:{nazwa:"✨✨XYLO✨✨",dywizja:1,moc:18560,czlonkow:5,max:20},gracze:[["✨XY✨ Filar","Filar",5330],["✨XY✨ ₱łØⱤɄ₦ ✨","PIORUN",4230],["✨XY✨ Hejooo","Hejooo",3930],["✨XY✨ Lutek","Lutek",2740],["✨XY✨ Ala✨CPT","Ala",2330]].map(([nazwa,nick,poziom],i)=>({miejsce:i+1,nazwa,nick,poziom}))};
   await page.unroute("**/*");
   await page.route("**/*",r=>{const u=r.request().url();if(!u.startsWith(base+"/"))return r.abort();if(u!==base+"/api/gemini")return r.continue();prompt=r.request().postDataJSON().prompt;return r.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify(reply)}]}}]}});});
   const fits=async what=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),what+" overflows at "+width);
   await page.goto(base+"/?view=gangi&dual=1&nicki=1");
   const upload=page.locator('input[type="file"][accept="image/*"]');await upload.waitFor();
   await page.locator("tr").filter({hasText:"XYLO"}).first().click();
   const table=page.locator("table").filter({hasText:"Było"});
   assert.match(await table.innerText(),/PIORUN\s+3852\s+4200\s+\+348/);assert.match(await table.innerText(),/Ala\s+2000\s+2300\s+\+300/);
   assert.equal(await page.getByText(/➕ Nowi/).innerText(),"➕ Nowi: Hej1tu3byłem (3900), Lutek (2700)");
   assert.equal(await page.getByText(/➖ Odeszli/).innerText(),"➖ Odeszli: Hejka (3608), VERO (3100)");
   // the table always lists the whole current roster
   assert.equal(await table.locator("tbody tr").count(),5);assert.match(await table.innerText(),/Lutek 🆕\s+—\s+2700\s+nowy/);
   await page.getByText(/🆕 nowy gracz: „Było” to poziom z pierwszego zdjęcia po dołączeniu/).waitFor();
   await page.getByText("✏️ Popraw graczy").click();
   await page.getByLabel("Nowy gracz").selectOption("Hej1tu3byłem");await page.getByLabel("To tak naprawdę").selectOption("Hejka");await fits("join");
   await page.screenshot({path:"test-results/gangi-nicki-lacz-"+width+".png"});
   await page.getByRole("button",{name:"🔗 Połącz"}).click();
   await page.getByText(/połączono ręcznie/).waitFor();assert.match(await table.innerText(),/3608\s+3900\s+\+292/);
   await page.getByRole("button",{name:"Cofnij"}).click();await page.getByText(/połączono ręcznie/).waitFor({state:"detached"});
   assert.doesNotMatch(await table.innerText(),/3608/);
   await page.getByLabel("Gracz do poprawy").selectOption("Hej1tu3byłem");await page.getByLabel("Poprawny nick").fill("Hejka II");await fits("rename");
   await page.getByRole("button",{name:"💾 Zapisz nick"}).click();await page.locator("tbody tr").filter({hasText:"Hejka II"}).waitFor();
   await page.getByLabel("Gracz do poprawy").selectOption("Hejka II");await page.getByLabel("Poprawny nick").fill("Hej1tu3byłem");await page.getByRole("button",{name:"💾 Zapisz nick"}).click();
   await page.locator("tbody tr").filter({hasText:"Hej1tu3byłem"}).waitFor();
   await upload.setInputFiles({name:"fixture.png",mimeType:"image/png",buffer:await page.screenshot()});
   await page.getByRole("button",{name:/Odczytaj 1 screen/}).click();
   await page.getByText(/Sprawdź odczyt przed zapisem/).waitFor();assert.match(prompt,/nick: ta sama nazwa zapisana zwykłymi literami/);
   await page.getByLabel("Data screena").fill("2026-12-22");
   assert.deepEqual(await Promise.all([1,2,3,4,5].map(i=>page.getByLabel("Nick, miejsce "+i).inputValue())),["Filar","PIORUN","Hejooo","Lutek","Ala"]);
   const status=page.getByRole("status").filter({hasText:"Rozpoznani gracze"});
   assert.match(await status.innerText(),/4 z 5\. Do sprawdzenia: 1/);
   await page.getByRole("button",{name:/Tak, to Hej1tu3byłem \(3900\)/}).scrollIntoViewIfNeeded();await fits("question");
   await page.screenshot({path:"test-results/gangi-nicki-kto-"+width+".png"});
   await page.getByRole("button",{name:/Tak, to Hej1tu3byłem/}).click();assert.match(await status.innerText(),/5 z 5\. Nic do sprawdzenia/);
   await page.getByLabel("Kto to, miejsce 3").selectOption("nowy");assert.match(await status.innerText(),/4 z 5/);
   await page.getByLabel("Kto to, miejsce 3").selectOption({label:"Hej1tu3byłem (3900)"});assert.match(await status.innerText(),/5 z 5/);
   await page.getByRole("button",{name:/Zapisz zdjęcie stanu/}).click();await page.getByText(/Sprawdź odczyt przed zapisem/).waitFor({state:"detached"});
   await page.getByRole("button",{name:"ostatni krok"}).click();
   assert.match(await table.innerText(),/3900\s+3930\s+\+30/);assert.match(await table.innerText(),/PIORUN\s+4200\s+4230\s+\+30/);
   assert.equal(await page.getByText(/➕ Nowi|➖ Odeszli/).count(),0);
   // an uncertain pair is settled with one tap, either way
   for(const [answer,check] of [["Tak, Marcelka to Marianna",/Mar\S+\s+3000\s+3040\s+\+40/],["Nie, Marcelka to ktoś inny",/Marcelka 🆕\s+—\s+3040\s+nowy/]]){
    await page.goto(base+"/?view=gangi&dual=1&niepewni=1");
    await page.locator("tr").filter({hasText:"NIEPEWNI"}).first().click();
    await page.getByText("✏️ Popraw graczy (do potwierdzenia: 1)").waitFor();assert.match(await table.innerText(),/Marcelka \?/);
    const button=page.getByRole("button",{name:answer});await button.scrollIntoViewIfNeeded();await fits("confirm");
    if(answer.startsWith("Tak"))await page.screenshot({path:"test-results/gangi-nicki-pewnosc-"+width+".png"});
    await button.click();await page.getByText("✏️ Popraw graczy",{exact:true}).waitFor();
    assert.match(await table.innerText(),check);assert.doesNotMatch(await table.innerText(),/\?/);
   }
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
