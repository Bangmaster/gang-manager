import test from "node:test";import assert from "node:assert/strict";import {createServer} from "node:http";import {readFile,mkdir} from "node:fs/promises";import {resolve,extname} from "node:path";import {chromium} from "playwright";
test("Command Center mobile, role routing, evidence links and local refresh",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,360,393,430,900]){
  const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base+"/?view=command");
  const panel=page.getByRole("region",{name:"FAMILY COMMAND CENTER"});await panel.waitFor();
  assert.match(await panel.innerText(),/1\/2/);assert.match(await panel.innerText(),/Ważna walka do kontroli/);
  assert.equal(await panel.locator(".cc-alert").count(),3,"maximum 3 priority alerts initially");
  assert.equal(await panel.locator(".cc-info").count(),0,"info collapsed");
  assert.equal(await panel.locator(".ba-panel,.ba-player,.ba-award,.cc-legacy-stats,.cc-collection").count(),0,"details collapsed");
  assert.match(await panel.getByRole("region",{name:"Priorytet sezonu",exact:true}).innerText(),/Nieustalona/);
  assert.equal(await panel.locator(".cc-results").innerText(),"W");
  assert.equal(await panel.getByRole("button",{name:"Przygotuj rozpiskę V4"}).count(),0,"secondary actions collapsed");
  const expandAlerts=panel.getByRole("button",{name:/Pokaż wszystkie alerty/});
  await expandAlerts.click();assert.equal(await panel.locator(".cc-alert").count(),5);assert.equal(await panel.locator(".cc-info").count(),2);
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),width+" all alerts overflow");
  await panel.getByRole("button",{name:"Zwiń alerty"}).click();assert.equal(await panel.locator(".cc-alert").count(),3);
  assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+1}),width+" panel overflow");
  await page.screenshot({path:"test-results/command-center-"+width+".png",fullPage:true});
  await panel.getByRole("button",{name:/Ważna walka do kontroli/}).click();assert.equal(await page.getByTestId("command-route").innerText(),"walki|history|w1");await page.locator(".family-battle-details-toggle[aria-expanded=true]").waitFor();
  await page.getByRole("button",{name:"Wróć do centrum"}).click();
  await panel.getByRole("button",{name:"Intelligence",exact:true}).click();await page.getByRole("region",{name:"FAMILY INTELLIGENCE",exact:true}).waitFor();
  await page.getByRole("button",{name:"Wróć do centrum"}).click();
  await panel.getByRole("button",{name:"Pozostałe akcje"}).click();
  for(const name of ["Przygotuj rozpiskę V4","Gangi","Członkowie","Przygotuj ogłoszenie","Zaplanuj wydarzenie"])assert.equal(await panel.getByRole("button",{name,exact:true}).count(),1,name);
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1),width+" expanded actions overflow");
  await panel.getByRole("textbox",{name:"Znajdź kartotekę gracza"}).fill("ALFA");await panel.getByRole("button",{name:/Kartoteka ALFA/}).click();await page.getByRole("dialog",{name:"Kartoteka gracza ALFA"}).waitFor();await page.getByRole("button",{name:"Zamknij profil"}).click();
  await panel.getByRole("button",{name:/Statystyki szczegółowe/}).click();await panel.getByText("📊 Dashboard admina",{exact:false}).waitFor();assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.getByRole("button",{name:"Zmień gotowość danych"}).click();assert.match(await panel.innerText(),/Dane gangu niepotwierdzone/);assert.equal(await panel.getByRole("button",{name:/Ważna walka do kontroli/}).count(),0);assert.match(await panel.locator(".cc-kpi").first().innerText(),/Synchronizacja/);assert.doesNotMatch(await panel.locator(".cc-kpis").innerText(),/1\/2/);
  await page.getByRole("button",{name:"Zmień gotowość danych"}).click();await panel.getByRole("button",{name:"Przelicz lokalnie"}).click();
  await panel.getByRole("button",{name:/Statystyki szczegółowe/}).click();
  await panel.getByRole("button",{name:"Zwiń pozostałe akcje"}).click();
  // Same real UI with synthetic seven-member DMG/LVL evidence.
  await page.getByRole("combobox",{name:"Strategia demo"}).selectOption("DMG");
  const ranking=panel.getByRole("region",{name:"Priorytet sezonu",exact:true});
  await ranking.getByRole("heading",{name:"TOP 5 · DMG"}).waitFor();
  assert.equal(await ranking.locator(".cc-rank-row").count(),5);
  assert.match(await ranking.locator(".cc-rank-row").nth(0).innerText(),/1\.\s*ALFA/);
  assert.match(await ranking.locator(".cc-rank-row").nth(1).innerText(),/1\.\s*BRAVO/);
  assert.deepEqual(await panel.locator(".cc-results span").allTextContents(),["W","P","?"]);
  const fit=async()=>assert.ok(await panel.evaluate(e=>{const r=e.getBoundingClientRect();return e.scrollWidth<=e.clientWidth+1&&r.left>=0&&r.right<=innerWidth+1}),width+" priority overflow");
  const toggle=ranking.getByRole("button",{name:"Pokaż pełny ranking priorytetu"});
  await toggle.click();assert.equal(await ranking.locator(".cc-rank-row").count(),7);
  assert.match(await ranking.locator(".cc-rank-row").last().innerText(),/FOXTROT.*0 DMG/s);
  assert.match(await ranking.locator(".cc-rank-row").first().innerText(),/6[\s\u00a0]?000 DMG/);
  await fit();
  await ranking.getByRole("button",{name:/Zwiń ranking priorytetu/}).click();
  await page.getByRole("combobox",{name:"Strategia demo"}).selectOption("LVL");
  await ranking.getByRole("heading",{name:"TOP 5 · LVL"}).waitFor();
  assert.match(await ranking.locator(".cc-rank-row").first().innerText(),/CHARLIE.*\+40 LVL/s);
  assert.match(await ranking.locator(".cc-rank-row").nth(1).innerText(),/BardzoDługiNick.*\+24 LVL\*/s);
  assert.match(await ranking.innerText(),/wstępny — bez wyróżnienia/);
  assert.equal(await ranking.locator(".cc-rank-leaders").count(),0);
  await fit();
  await page.screenshot({path:"test-results/command-priority-lvl-"+width+".png",fullPage:true});
  await ranking.getByRole("button",{name:"Pokaż pełny ranking priorytetu"}).click();
  assert.equal(await ranking.locator(".cc-rank-row").count(),7);await fit();
  await ranking.getByRole("button",{name:/CHARLIE/}).click();
  await page.getByRole("dialog",{name:"Kartoteka gracza CHARLIE"}).waitFor();
  await page.getByRole("button",{name:"Zamknij profil"}).click();
  await ranking.getByRole("button",{name:"Zwiń ranking priorytetu"}).click();
  await page.getByRole("combobox",{name:"Strategia demo"}).selectOption("");
  await ranking.getByText(/Nieustalona/).waitFor();
  assert.equal(await ranking.locator(".cc-rank-row").count(),0);
  const config=panel.getByRole("region",{name:"Serwer i priorytet sezonu"});
  await config.getByRole("button",{name:"Azja"}).click();await config.getByRole("button",{name:"LVL",exact:true}).click();
  assert.equal(await config.getByRole("checkbox",{name:"Od początku bieżącego sezonu"}).isChecked(),true);await fit();
  await page.getByRole("button",{name:"Symuluj błąd zapisu ustawień"}).click();await config.getByRole("button",{name:"Zapisz ustawienia"}).click();
  await config.getByText("Testowy błąd zapisu ustawień.").waitFor();await fit();
  await page.getByRole("button",{name:"Symuluj błąd zapisu ustawień"}).click();await config.getByRole("button",{name:"Zapisz ustawienia"}).click();
  await ranking.getByRole("heading",{name:"TOP 5 · LVL"}).waitFor();
  assert.equal(await config.getByRole("button",{name:"Azja"}).getAttribute("aria-pressed"),"true");
  await config.getByRole("button",{name:"Europa"}).click();await config.getByRole("button",{name:"Zapisz ustawienia"}).click();
  await config.getByText("Zapis potwierdzony.").waitFor();assert.equal(await config.getByRole("button",{name:"LVL",exact:true}).getAttribute("aria-pressed"),"true");
  await panel.getByRole("button",{name:"Intelligence",exact:true}).click();await page.getByText(/Serwer: Europa · Priorytet: LVL/).waitFor();
  await page.getByRole("button",{name:"Wróć do centrum"}).click();await fit();
  await page.getByRole("combobox",{name:"Rola demo"}).selectOption("zastepca");assert.equal(await config.getByRole("button",{name:"Europa"}).isEnabled(),false);await panel.waitFor();await page.getByRole("combobox",{name:"Rola demo"}).selectOption("czlonek");assert.equal(await panel.count(),0);assert.equal(await page.getByTestId("command-route").innerText(),"aktywna");
  assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firestore|firebase|googleapis\.com\/.*generative/i.test(u)),"No live backend requests");await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
test("Command cards mirror the active navigation tab in all seven themes",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port,tones=new Set();await mkdir("test-results",{recursive:true});
 for(const theme of ["gold","gangster","cyberpunk","purple","military","minimal","vice","casino"])for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},isMobile:true,hasTouch:true,serviceWorkers:"block"}),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
  await page.goto(base+"/?view=command&theme="+theme);
  const panel=page.getByRole("region",{name:"FAMILY COMMAND CENTER"});await panel.waitFor();
  await page.getByRole("combobox",{name:"Strategia demo"}).selectOption("LVL");
  await panel.getByRole("heading",{name:"TOP 5 · LVL"}).waitFor();
  const seen=await page.evaluate(()=>{
   const css=(e,...k)=>k.map(x=>getComputedStyle(e)[x]),nav=document.querySelector(".family-nav"),tab=nav.querySelector("[aria-current=page]"),shell=document.querySelector(".cc-shell");
   const lum=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>c.startsWith("color(")?x:x/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];};
   const on=shell.querySelector(".cc-segments [aria-pressed=true]"),[bg,ink]=css(on,"backgroundColor","color"),a=lum(bg),b=lum(ink);
   return {nav:css(nav,"backgroundColor","borderTopColor"),tab:css(tab,"backgroundColor","color"),tone:css(tab,"color")[0],
    cards:[...shell.querySelectorAll(".cc-block")].map(e=>css(e,"backgroundColor","borderTopColor")),
    heads:[...shell.querySelectorAll(".cc-section-head")].map(e=>css(e,"backgroundColor","color")),
    icons:[...shell.querySelectorAll(".cc-card-icon")].map(e=>css(e,"color")[0]),
    selected:bg,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),
    results:[...shell.querySelectorAll(".cc-results span")].map(e=>css(e,"color")[0])};
  });
  assert.equal(seen.cards.length,7,theme+" frames");assert.equal(seen.heads.length,7);
  if(theme==="gold"){
   for(const c of seen.cards)assert.deepEqual(c,seen.nav,theme+" card matches bar");
   for(const h of seen.heads)assert.deepEqual(h,seen.tab,theme+" title matches active tab");
   for(const i of seen.icons)assert.equal(i,seen.tone,theme+" icon");
   assert.equal(seen.selected,seen.tone,theme+" season choice follows theme");
  }else{
   // Districts draw patterns instead of flat colors: one skin for all frames, one for all titles.
   const skin=await page.evaluate(()=>{const root=getComputedStyle(document.documentElement),probe=document.createElement("i");document.body.append(probe);
    const read=(name,prop)=>{probe.style.cssText="";probe.style[prop]="var("+name+")";const c=getComputedStyle(probe);return prop==="color"?c.color:c.backgroundImage+c.backgroundColor;};
    const look=e=>{const c=getComputedStyle(e);return c.backgroundImage+c.backgroundColor;},all=q=>[...document.querySelectorAll(".cc-shell "+q)];
    const out={id:document.documentElement.getAttribute("data-family-theme"),frame:read("--fx-frame","background"),head:read("--fx-head","background"),bar:read("--fx-nav","background"),title:read("--fx-title","color"),accent:read("--accent","color"),
     frames:all(".cc-block").map(look),heads:all(".cc-block>.cc-section-head:first-child").map(e=>[look(e),getComputedStyle(e).color]),nav:look(document.querySelector(".family-nav")),display:root.getPropertyValue("--fx-display").trim()};probe.remove();return out;});
   assert.equal(skin.id,theme);assert.ok(skin.display);assert.equal(skin.nav,skin.bar,theme+" bar skin");
   for(const f of skin.frames)assert.equal(f,skin.frame,theme+" frame skin");
   assert.equal(skin.heads.length,7);for(const [look,color] of skin.heads){assert.equal(look,skin.head,theme+" title skin");assert.equal(color,skin.title,theme+" title color");}
   for(const i of seen.icons)assert.equal(i,skin.title,theme+" icon");
   assert.equal(seen.selected,skin.accent,theme+" season choice follows theme");
  }
  assert.ok(seen.contrast>=4.5,theme+" contrast "+seen.contrast);
  assert.deepEqual(seen.results,["rgb(165, 224, 184)","rgb(245, 170, 170)","rgb(204, 204, 204)"],"result colors stay semantic");
  tones.add(seen.tone);
  for(const name of [/Pokaż wszystkie alerty/,"Pokaż pełny ranking priorytetu","Pozostałe akcje",/Rozwój LVL i wyróżnienia/,/Statystyki szczegółowe/])await panel.getByRole("button",{name}).click();
  assert.ok(await page.evaluate(()=>{const s=document.querySelector(".cc-shell"),r=s.getBoundingClientRect();return s.scrollWidth<=s.clientWidth+1&&r.right<=innerWidth+1&&[...s.querySelectorAll(".cc-block")].every(e=>e.scrollWidth<=e.clientWidth+1);}),theme+" "+width+" expanded overflow");
  if(width===393)await page.screenshot({path:"test-results/command-theme-"+theme+".png",fullPage:true});
  assert.deepEqual(errors,[]);await page.close();
 }
 assert.equal(tones.size,8,"every theme has its own tone");
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
