import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {inspectBackup3Text} from "../src/backup3PanelLogic.mjs";

test("CLEAN INTERFACE: production wiring removes only CHAT and OCR TALII, opens existing admin backup",async()=>{
 const src=await readFile("src/App.js","utf8");
 const tabs=src.slice(src.indexOf("  const tabs = ["),src.indexOf("  const handleZablokuj"));
 assert.doesNotMatch(tabs,/id:"(?:chat|ocr)"/);
 for(const id of ["dane","duplikaty","aktywna","walki","wynik","wynikV3","wynikV4","gangi","raport","edycja","edycja_event","czlonkowie","testy"])assert.ok(tabs.includes('id:"'+id+'"'),id);
 assert.doesNotMatch(src,/zakładka==="(?:chat|ocr)"/);
 assert.ok(src.includes('if(!isAdmin) return;\n    setTestMode("backup");\n    setZakładka("testy");'));
 assert.ok(src.includes('tryb={testMode} setTryb={setTestMode}'));
 assert.ok(src.includes('zakładka==="testy"&&isAdmin&&<TestyView'));
 assert.ok(src.includes('tryb==="backup"&&<><BackupDanych'));
 assert.ok(src.includes('<FamilySessionActions isAdmin={isAdmin} onBackup={openBackup}'));
});

test("CLEAN INTERFACE: real header buttons and existing backup view, isolated browser, all roles",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,"http://localhost").pathname;
  const file=resolve(root,"."+(path==="/"?"/index.html":path));
  if(!file.startsWith(root+"/"))throw Error("path");
  res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});
  res.end(await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  for(const role of ["admin","zastepca","czlonek"]){
   for(const width of [320,393,430,900]){
    const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:"block"});
    await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base+"/?view=clean&role="+role);
    const logout=page.getByRole("button",{name:"Wyloguj",exact:true});
    const shortcut=page.getByRole("button",{name:"Otwórz Backup",exact:true});
    await logout.waitFor();
    if(role==="czlonek"){
     assert.equal(await shortcut.count(),0);
     assert.equal(await page.getByText("Backup danych gangu").count(),0);
     assert.equal(await page.getByRole("region",{name:"FAMILY BACKUP 3.0"}).count(),0);
    }else{
     await shortcut.waitFor();
     const a=await shortcut.boundingBox(),b=await logout.boundingBox();
     assert.ok(Math.abs(a.y-b.y)<3&&a.x+a.width<=b.x+1&&b.x+b.width<=width,width+" adjacent controls");
     await shortcut.click();
     await page.getByRole("button",{name:"📥 Pobierz pełny backup (JSON)",exact:true}).waitFor();
     assert.equal(await page.getByText("Auto-backupy Firebase",{exact:false}).count()>=1,true);
     assert.ok(await page.getByText("Backup danych gangu",{exact:false}).count());
     assert.equal(await page.getByRole("region",{name:"FAMILY BACKUP 3.0"}).count(),1);
     await page.getByRole("button",{name:"⚡ Szybkie",exact:true}).click();
     assert.equal(await page.getByRole("button",{name:"📥 Pobierz pełny backup (JSON)",exact:true}).count(),0);
     await shortcut.click();
     await page.getByRole("button",{name:"📥 Pobierz pełny backup (JSON)",exact:true}).waitFor();
    }
    await logout.click();
    assert.equal(await page.getByTestId("tab").textContent(),"logged-out");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" horizontal overflow");
    assert.deepEqual(errors,[]);await page.close();
   }
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});

test("BACKUP 3.0: isolated mobile download, correct/wrong password, legacy and no external network",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{
  const path=new URL(req.url,"http://localhost").pathname;
  const file=resolve(root,"."+(path==="/" ? "/index.html":path));
  if(!file.startsWith(root+"/"))throw Error("path");
  res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});
  res.end(await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  const pass="synthetic long passphrase";
  for(const width of [320,393]){
   const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true,serviceWorkers:"block"});
   const external=[],errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=backup3");
   const region=page.getByRole("region",{name:"FAMILY BACKUP 3.0"});
   const submit=region.getByRole("button",{name:"Pobierz zaszyfrowaną kopię 3.0"});
   await submit.click();await region.getByRole("alert").waitFor();
   await region.getByLabel("Hasło kopii",{exact:true}).fill(pass);
   await region.getByLabel("Powtórz hasło").fill(pass);
   await region.getByRole("checkbox").check();
   const pending=page.waitForEvent("download");
   await submit.click();const download=await pending;await region.getByRole("status").waitFor();
   const text=await readFile(await download.path(),"utf8");
   assert.equal((await inspectBackup3Text(text,pass)).present,1);
   assert.ok(download.suggestedFilename().startsWith("FAMILY-backup-3.0-"));
   assert.equal(await region.getByLabel("Hasło kopii",{exact:true}).inputValue(),"");
   await region.getByRole("button",{name:"Sprawdź plik",exact:true}).click();
   const choose=region.getByLabel("Plik backupu");
   const verify=region.getByRole("button",{name:"Zweryfikuj plik kopii"});
   await choose.setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(text)});
   await region.getByLabel("Hasło kopii",{exact:true}).fill("incorrect password");
   await verify.click();await region.getByRole("alert").waitFor();
   await choose.setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(text)});
   await region.getByLabel("Hasło kopii",{exact:true}).fill(pass);
   await verify.click();await region.getByRole("status").waitFor();
   assert.match(await region.getByRole("status").textContent(),/Integralność pliku potwierdzona/);
   assert.ok(await region.getByText("Dokumenty: 1", {exact:false}).count());
   await choose.setInputFiles({name:"old.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({main:{czlonkowie:[{id:1,nazwa:"Synthetic"}],talie:[],posiadane:{},duplikaty:{}}}))});
   await verify.click();await region.getByText("Starsza kopia v2 — nie obejmuje GANGI.",{exact:true}).waitFor();
   assert.equal(await region.getByRole("button",{name:/^Przywróć/}).count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});

test("BACKUP 3.0 recovery: mobile explicit replacement, encrypted pre-copy and verified result, synthetic adapter only",async()=>{
 const {FIXED,buildBusinessBackup}=await import("../src/backup3Data.mjs");
 const {encryptBackupText}=await import("../src/backup3Envelope.mjs");
 const pass="synthetic recovery password";
 const rows=FIXED.map(path=>({path,data:path==="gang/main"?{czlonkowie:[{id:1,nazwa:"Recovered"}],talie:[],posiadane:{},duplikaty:{}}:null}));
 const text=await encryptBackupText(buildBusinessBackup(rows),pass);
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;const file=resolve(root,"."+(path==="/" ? "/index.html":path));if(!file.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});res.end(await readFile(file));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;
 for(const width of [320,393]){
  const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true,serviceWorkers:"block"});const external=[],errors=[];page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base+"/?view=recovery3");const region=page.getByRole("region",{name:"Odzyskiwanie 3.0"});
  await region.getByLabel("Plik do odzyskania").setInputFiles({name:"source.json",mimeType:"application/json",buffer:Buffer.from(text)});
  const password=region.getByLabel("Hasło odzyskiwanej kopii");
  await password.fill(pass);await region.getByRole("button",{name:"Porównaj z bazą"}).click();
  await region.getByText("Stan celu: częściowy lub domyślny").waitFor();
  await region.getByLabel("gang/main",{exact:true}).check();await password.fill(pass);
  await region.getByRole("button",{name:"Przygotuj podgląd naprawy"}).click();await region.getByText("Zapisy: 1 · Usunięcia: 0").waitFor();
  const go=region.getByRole("button",{name:"Wykonaj odzyskiwanie"});
  assert.equal(await go.isEnabled(),false);
  const prePass=region.getByLabel("Hasło kopii przed operacją");await prePass.fill(pass);const pending=page.waitForEvent("download");
  await region.getByRole("button",{name:"Pobierz kopię przed operacją"}).click();const dl=await pending;await region.getByText("Zlecono pobranie kopii.",{exact:false}).waitFor();
  await region.getByLabel("Zapisana kopia przed operacją").setInputFiles(await dl.path());await prePass.fill(pass);
  await region.getByLabel("Wstrzymano wszystkie inne zapisy",{exact:false}).check();await region.getByLabel("Wpisz PRZYWRÓĆ").fill("PRZYWRÓĆ");await go.click();
  await region.getByText("Odzyskiwanie potwierdzone odczytem.").waitFor();assert.equal(await go.count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
