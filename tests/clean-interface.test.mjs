import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";

test("CLEAN INTERFACE: production wiring removes only CHAT and OCR TALII, opens existing admin backup",async()=>{
 const src=await readFile("src/App.js","utf8");
 const tabs=src.slice(src.indexOf("  const tabs = ["),src.indexOf("  const handleZablokuj"));
 assert.doesNotMatch(tabs,/id:"(?:chat|ocr|wynik|wynikV3|wynikV4)"/);
 for(const id of ["wynik","wynikV3","wynikV4"])assert.ok(src.includes(`zakładka==="${id}"&&isAdmin`),id);
 for(const id of ["dane","duplikaty","aktywna","walki","generatory","gangi","raport","edycja","edycja_event","czlonkowie","testy"])assert.ok(tabs.includes('id:"'+id+'"'),id);
 assert.doesNotMatch(src,/zakładka==="(?:chat|ocr)"/);
 assert.ok(src.includes('if(!isAdmin) return;\n    setTestMode("backup");\n    setZakładka("testy");'));
 assert.ok(src.includes('tryb={testMode} setTryb={setTestMode}'));
 assert.ok(src.includes('zakładka==="testy"&&isAdmin&&<TestyView'));
 assert.ok(src.includes('tryb==="backup"&&<BackupDanych dane={dane}>'));
 const backup=src.slice(src.indexOf('tryb==="backup"&&<BackupDanych'),src.indexOf('tryb==="push"'));
 assert.match(backup,/<ImportSkanu dane=\{dane\} daneEvent=\{daneEvent\}/);
 assert.match(backup,/<SmartImportEventPanel main=\{dane\} event=\{daneEvent\}/);
 assert.match(backup,/<\/BackupDanych>/);
 assert.ok(src.includes('<FamilySessionActions isAdmin={isAdmin} onBackup={openBackup}'));
 assert.equal((src.match(/<FamilyHeader compact=\{zakładka==="testy"&&isAdmin\} metadata=\{/g)||[]).length,1,"one common production header");
 const header=src.slice(src.indexOf("<FamilyHeader compact="),src.indexOf("{isAdmin&&<AttendanceStatus"));
 assert.ok(header.includes("actions={<>"));
 assert.doesNotMatch(header,/zakładka==="dane"/,"no DANE-only artwork gate");
 const shell=await readFile("src/FamilyHeader.jsx","utf8");
 assert.match(shell,/header-family-friend\.webp/);
 assert.match(shell,/position:"sticky"/);
 assert.match(shell,/GANG MANAGER/);
 const navigation=await readFile("src/FamilyAppearance.jsx","utf8");
 assert.match(navigation,/id==="command"\?<FamilyCrown size=\{22\}\/>/);
 assert.equal((src.match(/<FamilyNavigation tabs=\{tabs\}/g)||[]).length,2,"both positions use shared navigation");
 assert.match(src,/onSelect=\{selectTab\}/);
 assert.match(shell,/className="gm-family-crown"/);
 assert.doesNotMatch(shell,/zakładka|activeTab/);
});

test("CLEAN INTERFACE: real header buttons and existing backup view, isolated browser, all roles",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".svg":"image/svg+xml"};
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
   for(const width of [320,393,430,799,800,900,1440]){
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
     const compact=await h.locator(".gm-brand-word").isVisible()&&await h.evaluate(e=>e.classList.contains("gm-header-compact"));
     if(compact){assert.equal(layout.image,"none");assert.ok(await logout.isVisible());assert.equal(layout.overflow,false);assert.equal(await h.locator(".gm-user-badge").count(),1);assert.ok(await h.locator(".gm-action").evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));return;}
     assert.match(layout.image,/header-family-friend\.webp/);
     assert.equal(layout.pointer,"none");assert.equal(layout.position,"sticky");assert.equal(layout.top,"0px");assert.equal(layout.overflow,false);
     assert.ok(await logout.isVisible());
     assert.equal(await h.locator(".gm-brand-word").textContent(),"FAMILY");
     assert.equal(await h.locator(".gm-brand-subtitle").textContent(),"GANG MANAGER");
     assert.equal(await h.locator(".gm-family-crown").evaluate(e=>getComputedStyle(e).color),"rgb(232, 188, 92)");
     assert.equal(await h.evaluate(e=>getComputedStyle(e).borderBottomWidth),"1px");
     assert.equal(await h.locator(".gm-user-badge").count(),1);
     assert.ok(await h.locator(".gm-action").evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44)));
     if(role!=="czlonek") assert.equal(await page.getByTestId("header-tab-command").locator("svg").evaluate(e=>getComputedStyle(e).color),"rgb(232, 188, 92)");
     const geometry=await h.evaluate(e=>{
      const s=getComputedStyle(e),art=getComputedStyle(e,"::before"),rect=e.getBoundingClientRect();
      const copy=e.querySelector(".gm-header-copy"),actions=e.querySelector(".gm-header-actions");
      const cols=s.gridTemplateColumns.split(" ").map(parseFloat),gap=parseFloat(s.columnGap);
      const left=rect.left+parseFloat(s.paddingLeft)+cols[0]+gap;
      const right=left+cols[1];
      return {display:s.display,cols:cols.length,start:art.gridColumnStart,end:art.gridColumnEnd,artWidth:parseFloat(art.width),artHeight:parseFloat(art.height),headerHeight:e.clientHeight,trackWidth:cols[1],copyRight:copy.getBoundingClientRect().right,actionsLeft:actions.getBoundingClientRect().left,buttonsLeft:[...actions.querySelectorAll("button")].map(b=>b.getBoundingClientRect().left),left,right,actionsOverflow:actions.scrollWidth>actions.clientWidth+1};
     });
     if(width>=800){
      assert.equal(geometry.display,"grid");assert.equal(geometry.cols,3);
      assert.equal(geometry.start,"2");assert.equal(geometry.end,"3");
      assert.ok(Math.abs(geometry.artWidth-geometry.trackWidth)<=1,width+"px reserved artwork width");
      assert.ok(Math.abs(geometry.artHeight-geometry.headerHeight)<=1,width+"px full-height artwork");
      assert.ok(geometry.copyRight<=geometry.left+1,width+"px title/portrait overlap");
      assert.ok(geometry.actionsLeft>=geometry.right-1&&geometry.buttonsLeft.every(x=>x>=geometry.right-1),width+"px "+role+" artwork/button overlap");
      assert.equal(geometry.actionsOverflow,false);
     }else assert.equal(geometry.display,"flex","unchanged mobile layout");
    };
    await checkHeader();
    const tabIds=["dane","duplikaty","aktywna","walki","wyglad",...(role==="czlonek"?[]:["command","generatory","gangi","raport","edycja","edycja_event","czlonkowie"])];
    for(const id of tabIds){await page.getByTestId("header-tab-"+id).click();assert.equal(await page.getByTestId("tab").textContent(),id);await checkHeader();}
    if(role==="czlonek"){
     assert.equal(await shortcut.count(),0);
     assert.equal(await page.getByRole("heading",{name:"FAMILY SAFEHOUSE",exact:true}).count(),0);
    }else{
     await shortcut.waitFor();
     const a=await shortcut.boundingBox(),b=await logout.boundingBox();
     assert.ok(Math.abs(a.y-b.y)<3&&a.x+a.width<=b.x+1&&b.x+b.width<=width,width+" adjacent controls");
     await shortcut.click();
     await checkHeader();
     await page.getByRole("button",{name:"↓ Pobierz katalog",exact:true}).waitFor();
     assert.equal(await page.getByRole("button",{name:"IMPORT KART",exact:true}).getAttribute("aria-pressed"),"true");
     assert.equal(await page.getByRole("button",{name:"↓ Pobierz backup",exact:true}).count(),0);
     await page.getByRole("button",{name:"BACKUP",exact:true}).click();
     await page.getByRole("button",{name:"↓ Pobierz backup",exact:true}).waitFor();
     assert.equal(await page.getByText("Auto-backupy Firebase",{exact:false}).count()>=1,true);
     assert.ok(await page.getByRole("heading",{name:"FAMILY SAFEHOUSE",exact:true}).count());
     await page.getByRole("button",{name:"‹ Narzędzia",exact:true}).click();
     assert.equal(await page.locator("[data-tool]").count(),role==="admin"?13:12);
     assert.equal(await page.getByRole("button",{name:/Szybkie/}).count(),0);
     assert.equal(await page.getByRole("button",{name:"↓ Pobierz backup",exact:true}).count(),0);
     await shortcut.click();
     await checkHeader();
     await page.getByRole("button",{name:"↓ Pobierz katalog",exact:true}).waitFor();
     assert.equal(await page.getByRole("button",{name:"IMPORT KART",exact:true}).getAttribute("aria-pressed"),"true");
     await page.getByRole("button",{name:"BACKUP",exact:true}).click();
     await page.getByRole("button",{name:"↓ Pobierz backup",exact:true}).waitFor();
    }
    await logout.click();
    assert.equal(await page.getByTestId("tab").textContent(),"logged-out");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" horizontal overflow");
    assert.deepEqual(errors,[]);await page.close();
   }
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
