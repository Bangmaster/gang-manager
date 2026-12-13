import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";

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
 assert.equal((src.match(/<FamilyHeader metadata=\{/g)||[]).length,1,"one common production header");
 const header=src.slice(src.indexOf("<FamilyHeader metadata={"),src.indexOf("{isAdmin&&<AttendanceStatus"));
 assert.ok(header.includes("actions={<>"));
 assert.doesNotMatch(header,/zakładka==="dane"/,"no DANE-only artwork gate");
 const shell=await readFile("src/FamilyHeader.jsx","utf8");
 assert.match(shell,/header-family-friend\.webp/);
 assert.match(shell,/position:"sticky"/);
 assert.doesNotMatch(shell,/zakładka|activeTab/);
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
    const checkHeader=async()=>{
     const h=page.locator(".gm-header");
     assert.equal(await h.count(),1);
     const layout=await h.evaluate(e=>{const s=getComputedStyle(e),art=getComputedStyle(e,"::before");return {image:art.backgroundImage,pointer:art.pointerEvents,position:s.position,top:s.top,overflow:e.scrollWidth>e.clientWidth+1};});
     assert.match(layout.image,/header-family-friend\.webp/);
     assert.equal(layout.pointer,"none");assert.equal(layout.position,"sticky");assert.equal(layout.top,"0px");assert.equal(layout.overflow,false);
     assert.ok(await logout.isVisible());
    };
    await checkHeader();
    const tabIds=["dane","duplikaty","aktywna","walki","wyglad",...(role==="czlonek"?[]:["command","wynik","wynikV3","wynikV4","gangi","raport","edycja","edycja_event","czlonkowie"])];
    for(const id of tabIds){await page.getByTestId("header-tab-"+id).click();assert.equal(await page.getByTestId("tab").textContent(),id);await checkHeader();}
    if(role==="czlonek"){
     assert.equal(await shortcut.count(),0);
     assert.equal(await page.getByText("Backup danych gangu").count(),0);
    }else{
     await shortcut.waitFor();
     const a=await shortcut.boundingBox(),b=await logout.boundingBox();
     assert.ok(Math.abs(a.y-b.y)<3&&a.x+a.width<=b.x+1&&b.x+b.width<=width,width+" adjacent controls");
     await shortcut.click();
     await checkHeader();
     await page.getByRole("button",{name:"📥 Pobierz pełny backup (JSON)",exact:true}).waitFor();
     assert.equal(await page.getByText("Auto-backupy Firebase",{exact:false}).count()>=1,true);
     assert.ok(await page.getByText("Backup danych gangu",{exact:false}).count());
     await page.getByRole("button",{name:"⚡ Szybkie",exact:true}).click();
     assert.equal(await page.getByRole("button",{name:"📥 Pobierz pełny backup (JSON)",exact:true}).count(),0);
     await shortcut.click();
     await checkHeader();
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
