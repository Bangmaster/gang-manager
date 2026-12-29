import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("LEADERSHIP public awards, private analysis, readiness, briefing and responsive layout",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
  for(const width of [320,393,430,900]){
   const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
   page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
   await page.goto(base+"/?view=leadership");
   const tab=page.getByRole("region",{name:"Osiągnięcia",exact:true});
   await tab.getByRole("button",{name:"Rekordy",exact:true}).click();
   await tab.getByText("Don Family",{exact:true}).waitFor();
   assert.match(await tab.locator(".fa-don").innerText(),/ALFA, BRAVO/);
   assert.equal(await page.getByRole("region",{name:"FAMILY COMMAND CENTER"}).count(),0);
   assert.ok(await tab.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1));
   await page.screenshot({path:"test-results/leadership-"+width+".png",fullPage:true});
   await page.getByRole("button",{name:"Profil ALFA"}).click();
   const dialog=page.getByRole("dialog",{name:"Kartoteka gracza ALFA"});await dialog.waitFor();
   await dialog.getByRole("button",{name:/Gablota osiągnięć/}).click();
   assert.equal(await dialog.getByText("Forma bojowa").count(),0);
   await dialog.getByRole("button",{name:"Zamknij profil"}).click();
   await page.getByLabel("Rola Leadership").selectOption("admin");
   const command=page.getByRole("region",{name:"FAMILY COMMAND CENTER"});await command.waitFor();
   assert.equal(await command.getByText("Szansa na zamknięcie talii").count(),0,"informational alert collapsed initially");
   await command.getByRole("button",{name:/Pokaż wszystkie alerty/}).click();
   assert.match(await command.innerText(),/Szansa na zamknięcie talii/);assert.match(await command.innerText(),/Don Family: ALFA, BRAVO/);
   assert.ok(await command.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"expanded Leadership alerts fit");
   await page.getByRole("button",{name:"Profil ALFA"}).click();await dialog.waitFor();
   await dialog.getByRole("button",{name:/INTELLIGENCE 2.0/}).click();
   await dialog.getByText("Forma bojowa").waitFor();
   assert.match(await dialog.innerText(),/\+100\.0%/);
   assert.ok(await dialog.locator(".fl-panel").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   await dialog.getByRole("button",{name:"Zamknij profil"}).click();
   await page.getByRole("button",{name:"Zmień gotowość Leadership"}).click();
   await tab.getByText("Osiągnięcia oczekują na potwierdzone dane.").waitFor();
   assert.equal(await command.getByText("Szansa na zamknięcie talii").count(),0);
   assert.match(await command.innerText(),/Dane gangu niepotwierdzone/);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
