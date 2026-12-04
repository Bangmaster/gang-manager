import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("WAR ROOM current and archived season role controls and mobile layout",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,360,393,430])for(const role of ["admin","member"]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/?role="+role);await page.getByRole("button",{name:/Podsumowanie sezonu/}).click();
  const war=page.locator(".family-war-room");await war.waitFor();
  assert.equal(await war.locator(".war-kpi").count(),4);assert.equal(await war.locator(".war-podium-card").count(),3);
  assert.match(await war.locator(".war-kpi").nth(1).innerText(),/1 \/ 1/);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px "+role+" overflow");
  await fit();await page.screenshot({path:"test-results/war-room-"+role+"-"+width+".png",fullPage:true});
  for(const name of ["Walki priorytetowe","Frekwencja na walkach","Wyróżnienia sezonu","Odznaki sezonu","Akta członków","Ranking sezonu"]){const summary=war.locator("summary").filter({hasText:name});if(await summary.count()){await summary.click();await fit();await summary.click();}}
  await war.locator("summary").filter({hasText:"Ranking sezonu"}).click();
  assert.equal(await war.getByRole("button",{name:/Zmień nick/}).count(),role==="admin"?19:0);
  assert.equal(await war.locator("summary").filter({hasText:"Raport wywiadu AI"}).count(),role==="admin"?1:0);
  await page.getByRole("button",{name:/Poprzednie sezony/}).click();await war.waitFor();
  await war.locator("summary").filter({hasText:"Ranking sezonu"}).click();
  assert.equal(await war.getByRole("button",{name:/Zmień nick/}).count(),0);
  assert.equal(await war.locator("summary").filter({hasText:"Raport wywiadu AI"}).count(),0);await fit();
  await page.goto(base+"/?role="+role+"&empty=1");await page.getByRole("button",{name:/Podsumowanie sezonu/}).click();await war.waitFor();assert.equal(await war.locator(".war-kpi").count(),4);assert.equal(await war.locator(".war-podium-card").count(),0);assert.match(await war.locator(".war-empty").innerText(),/Brak zapisanych walk/);await fit();assert.deepEqual(errors,[]);await page.close();console.log("WAR ROOM "+role+" "+width+"px PASS");
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
