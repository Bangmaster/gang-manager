import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {GANG_COLORS} from "../src/gangiColors.js";
test("GANGI colors: both mobile editions, highlight, local customization and isolation",async()=>{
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
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const url=base+"/?view=gangi&dual=1&colors=1";await page.goto(url);
   const getLine=id=>page.locator('[data-gang-series="'+id+'"] polyline');
   const getAll=()=>page.locator("[data-gang-series]").evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.getAttribute("data-gang-series"),n.querySelector("polyline").getAttribute("stroke")])));
   const geometry=()=>page.locator("[data-gang-series]").evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.getAttribute("data-gang-series"),n.querySelector("polyline").getAttribute("points")])));
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px document overflow");
   const select=page.getByRole("button",{name:"Podświetl gang RIVAL",exact:true});
   const edit=page.getByRole("button",{name:"Zmień kolor gangu RIVAL",exact:true});
   const modern=page.getByRole("button",{name:/Nowa wersja/}),classic=page.getByRole("button",{name:/Stara wersja/});
   let classicChosen;
   for(const edition of ["classic","new"]){
    if(edition==="new")await modern.click();
    await select.waitFor();const before=await getAll();
    assert.equal(Object.keys(before).length,11);assert.equal(new Set(Object.values(before)).size,11);
    assert.equal(before.fam,"#ffd700");assert.equal(await page.getByRole("button",{name:"Zmień kolor gangu FAMILY",exact:true}).count(),0);
    const points=await geometry();
    await select.click();assert.equal(await select.getAttribute("aria-pressed"),"true");
    assert.equal(await getLine("other").getAttribute("stroke-width"),"5");
    assert.equal(await page.locator('[data-gang-series="fam"]').getAttribute("opacity"),"0.24");
    assert.equal(await page.locator("[data-gang-series]").last().getAttribute("data-gang-series"),"other");
    assert.deepEqual(await geometry(),points);
    await page.getByRole("button",{name:"moc",exact:true}).click();
    assert.equal(await getLine("other").getAttribute("stroke-width"),"5");
    await select.click();assert.equal(await select.getAttribute("aria-pressed"),"false");
    assert.equal(await page.locator('[data-gang-series="fam"]').getAttribute("opacity"),"1");
    const free=GANG_COLORS.filter(c=>!Object.values(before).includes(c));
    const choice=edition==="classic"?free[0]:free.find(c=>c!==classicChosen);
    if(edition==="classic")classicChosen=choice;
    await edit.click();
    assert.equal(await page.getByRole("button",{name:"Kolor "+before.r0,exact:true}).isDisabled(),true);
    await page.getByRole("button",{name:"Kolor "+choice,exact:true}).click();
    assert.deepEqual(await getAll(),{...before,other:choice});
    const dot=edition==="classic"?page.getByRole("cell",{name:"RIVAL",exact:true}).locator("span").first():page.getByRole("button",{name:"Szczegóły gangu RIVAL",exact:true}).locator(".gs-dot");
    const rgb="rgb("+[1,3,5].map(i=>parseInt(choice.slice(i,i+2),16)).join(", ")+")";
    assert.equal(await dot.evaluate(el=>getComputedStyle(el).backgroundColor),rgb);
    await fit();await page.screenshot({path:"test-results/gangi-colors-"+edition+"-"+width+".png",fullPage:true});
    await page.reload();await select.waitFor();assert.equal(await getLine("other").getAttribute("stroke"),choice);
   }
   await page.getByRole("button",{name:/Historia sezonów/}).click();
   const archived=page.getByRole("button",{name:"Podświetl gang OLD RIVAL",exact:true});await archived.waitFor();
   assert.equal(await page.getByRole("button",{name:"Zmień kolor gangu OLD RIVAL",exact:true}).count(),0);
   await archived.click();assert.equal(await archived.getAttribute("aria-pressed"),"true");
   await page.getByRole("button",{name:/Aktualny sezon/}).click();await select.waitFor();
   assert.equal(await select.getAttribute("aria-pressed"),"false");
   await classic.click();await select.waitFor();assert.equal(await getLine("other").getAttribute("stroke"),classicChosen);
   await page.goto(url+"&role=member");await select.waitFor();
   assert.equal(await edit.count(),0);await select.click();assert.equal(await select.getAttribute("aria-pressed"),"true");
   await fit();assert.deepEqual(errors,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
