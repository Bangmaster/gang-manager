import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("GANGI mobile: active season, read-only archive and simulated reset at 320/360/393/430px",async()=>{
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
  for(const width of [320,360,393,430])for(const cssMode of ["normal","blocked"]){
   const context=width+"px CSS "+cssMode;
   let blockedStyles=0;
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await page.route("**/*",route=>{
    if(!route.request().url().startsWith(base+"/"))return route.abort();
    if(cssMode==="blocked"&&route.request().resourceType()==="stylesheet"){blockedStyles++;return route.abort();}
    return route.continue();
   });
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base+"/?view=gangi");
   const active=page.getByRole("button",{name:/Aktualny sezon/}),history=page.getByRole("button",{name:/Historia sezonów/});
   const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px document overflow");
   await page.getByText(/Nowe zdjęcie stanu gangu/).waitFor();
   assert.equal(await active.getAttribute("aria-pressed"),"true");
   assert.equal(await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).count(),1);
   assert.equal(await page.getByRole("button",{name:"☰ Lista"}).getAttribute("aria-pressed"),"true");
   const quick=page.locator(".gs-quick");
   assert.equal(await page.locator("style[data-family-gangi-styles]").count(),1);
   if(cssMode==="blocked")assert.ok(blockedStyles>0,context+" expected blocked stylesheet request");
   const styled=async(mode)=>{
    const actual=await page.locator(".family-gangi-view").evaluate(el=>{
     const q=s=>el.querySelector(s),display=e=>getComputedStyle(e).display;
     const metrics=q(".gs-summary .gs-metrics"),cells=[...metrics.children],a=cells[0].getBoundingClientRect(),b=cells[1].getBoundingClientRect();
     const row=q(".gs-quick-row"),card=q(".gs-gang"),switcher=q(".gs-view-switch"),sw=switcher.querySelector("button");
     const rowCells=row?[...row.children].map(c=>{const r=c.getBoundingClientRect();return {x:r.x,w:r.width}}):[];
     return {metrics:display(metrics),twoColumns:b.x>a.x&&Math.abs(a.y-b.y)<2,summaryBorder:parseFloat(getComputedStyle(q(".gs-summary")).borderTopWidth),switcher:display(switcher),switchHeight:sw.getBoundingClientRect().height,buttonBackground:getComputedStyle(sw).backgroundColor,row:row?display(row):null,rowBackground:row?getComputedStyle(row).backgroundColor:null,rowCells,values:row?display(row.querySelector(".gs-quick-values")):null,card:card?display(card.querySelector(".gs-metrics")):null};
    });
    assert.equal(actual.metrics,"grid",context);assert.equal(actual.twoColumns,true,context);assert.ok(actual.summaryBorder>=1,context);
    assert.equal(actual.switcher,"flex",context);assert.ok(actual.switchHeight>=44,context);assert.notEqual(actual.buttonBackground,"rgb(239, 239, 239)",context);
    if(mode==="list"){assert.equal(actual.row,"grid",context);assert.equal(actual.values,"flex",context);assert.equal(actual.rowBackground,"rgba(0, 0, 0, 0)",context);assert.equal(actual.rowCells.length,4,context);for(let i=1;i<4;i++){assert.ok(actual.rowCells[i].x>=actual.rowCells[i-1].x+actual.rowCells[i-1].w-1,context);}}
    else assert.equal(actual.card,"grid",context);
   };
   await styled("list");
   assert.equal(await quick.locator(".gs-quick-row").count(),8);
   assert.equal(await quick.locator(".gs-quick-own").count(),1);
   assert.equal(await quick.locator(".gs-quick-values").count(),24);
   const compactHeight=await quick.locator(".gs-quick-row").evaluateAll(rows=>rows.reduce((s,r)=>s+r.getBoundingClientRect().height,0));
   await fit();
   await page.screenshot({path:"test-results/gangi-quick-"+width+"-"+cssMode+".png",fullPage:true});
   await page.getByRole("button",{name:"▦ Karty"}).click();
   assert.equal(await page.getByText("Mediana lvl",{exact:true}).count(),8);
   await styled("cards");await fit();
   const cardHeight=await page.locator(".gs-gang").evaluateAll(rows=>rows.reduce((s,r)=>s+r.getBoundingClientRect().height,0));
   assert.ok(compactHeight<cardHeight*0.6,"Quick list must substantially reduce height");
   await page.getByRole("button",{name:"☰ Lista"}).click();
   assert.equal(await quick.locator(".gs-quick-row").count(),8);
   await page.getByRole("button",{name:"Moc i dystans",exact:true}).click();
   assert.equal(await quick.locator("[aria-label=\"Rzeczywista zmiana mocy\"]").count(),8);
   await page.getByLabel("Sortuj gangi").selectOption("zmianaMocy");
   await page.getByRole("button",{name:"Szczegóły gangu RIVAL",exact:true}).click();
   await page.getByRole("region",{name:"Dystans FAMILY do rywala"}).waitFor();
   await fit();
   await page.getByRole("button",{name:"Szczegóły gangu RIVAL",exact:true}).click();
   await page.getByRole("button",{name:"Rozwój",exact:true}).click();
   await page.getByLabel("Sortuj gangi").selectOption("mediana");
   await page.getByLabel("Porównaj nasz gang 1:1").selectOption("other");
   await page.getByText("Miejsce #1",{exact:true}).waitFor();
   await fit();
   await history.click();
   await page.getByText(/Zakończony sezon · tylko odczyt/).waitFor();
   assert.equal(await history.getAttribute("aria-pressed"),"true");
   await styled("list");
   assert.equal(await page.getByText(/Nowe zdjęcie stanu gangu/).count(),0);
   assert.equal(await page.getByRole("button",{name:"☰ Lista"}).getAttribute("aria-pressed"),"true");
   await page.getByRole("button",{name:"Szczegóły gangu OLD RIVAL",exact:true}).click();
   await page.getByText("Historia zdjęć stanu:",{exact:true}).waitFor();
   page.on("dialog",d=>d.accept());
   await page.getByText(/Zmiany składu:/).click();
   const quickReview=page.locator("[aria-label=\"Szybkie dopasowania z rotacji\"]");
   assert.equal(await quickReview.getByRole("button",{name:"Potwierdź parę",exact:true}).count(),2);
   assert.equal(await quickReview.locator(".gs-review-actions").first().evaluate(e=>getComputedStyle(e).display),"grid",context);
   await quickReview.getByRole("button",{name:"Odrzuć parę",exact:true}).first().click();
   await page.getByText(/Niepewne dopasowania \(0\).*decyzje: 1/).waitFor();
   await page.getByText(/Zmiany składu:/).click();
   await page.getByText(/Niepewne dopasowania \(0\).*decyzje: 1/).click();
   await page.getByRole("button",{name:"Cofnij decyzję",exact:true}).click();
   await page.getByText(/Niepewne dopasowania \(2\)/).waitFor();
   await page.getByText(/Zmiany składu:/).click();
   await quickReview.getByRole("button",{name:"Potwierdź parę",exact:true}).first().click();
   await page.getByText(/Niepewne dopasowania \(0\).*decyzje: 1/).waitFor();
   await page.getByText("+70 lvl",{exact:true}).waitFor();
   await fit();
   await page.screenshot({path:"test-results/gangi-review-"+width+"-"+cssMode+".png",fullPage:true});
   const newcomer=page.getByRole("row",{name:/Newbie.*Dołączył/});await newcomer.waitFor();assert.match(await newcomer.innerText(),/\+20/);
   assert.equal(await page.getByRole("row",{name:/Departed/}).count(),0);
   assert.equal(await page.getByText("+60 lvl",{exact:true}).count(),1);
   const captain=page.getByRole("row",{name:/Suker.*Aktywny/});await captain.waitFor();assert.match(await captain.innerText(),/\+40/);
   assert.equal(await page.getByText("+70 lvl",{exact:true}).count(),1);
   assert.equal(await page.getByRole("button",{name:/Usuń gang|To nasz gang/}).count(),0);
   assert.equal(await page.getByRole("button",{name:"🗑",exact:true}).count(),0);
   await fit();
   await page.screenshot({path:"test-results/gangi-history-"+width+"-"+cssMode+".png",fullPage:true});
   await active.click();
   await page.getByText(/Nowe zdjęcie stanu gangu/).waitFor();
   await page.getByRole("button",{name:"Symuluj reset (fixture)"}).click();
   await page.getByText(/Brak danych nowego sezonu/).waitFor();
   assert.equal(await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).count(),0);
   await fit();
   await history.click();
   await page.getByRole("button",{name:"Szczegóły gangu FAMILY",exact:true}).waitFor();
   const select=page.getByLabel("Wybierz zakończony sezon");
   assert.equal(await select.locator("option").count(),3);
   await select.selectOption("archive");
   await page.getByRole("button",{name:"Szczegóły gangu OLD RIVAL",exact:true}).waitFor();
   await fit();assert.deepEqual(errors,[]);
   const member=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await member.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   await member.goto(base+"/?view=gangi&role=member");
   await member.getByRole("button",{name:/Historia sezonów/}).click();
   await member.getByRole("button",{name:"Szczegóły gangu OLD RIVAL",exact:true}).click();
   await member.getByText(/Niepewne dopasowania \(2\)/).click();
   await member.getByText(/Zmiany składu:/).click();
   assert.equal(await member.getByRole("button",{name:/Ta sama osoba|Różni gracze|Cofnij decyzję|Potwierdź parę|Odrzuć parę/}).count(),0);
   await member.close();
   const first=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   await first.route("**/*",route=>!route.request().url().startsWith(base+"/")||(cssMode==="blocked"&&route.request().resourceType()==="stylesheet")?route.abort():route.continue());
   await first.goto(base+"/?view=gangi&single=1");
   const checkRoster=async()=>{
    await first.getByRole("button",{name:"Szczegóły gangu FIRST ROSTER",exact:true}).click();
    const roster=first.getByRole("table",{name:"Skład z ostatniego pomiaru"});await roster.waitFor();
    assert.equal(await roster.locator("tbody tr").count(),2);assert.match(await roster.innerText(),/Rafix/);assert.match(await roster.innerText(),/4\s?268/);assert.equal(await roster.getByText("Mob",{exact:true}).count(),0);
    assert.equal(await roster.getByText("Przyrost",{exact:true}).count(),0);
    assert.ok(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),context+" first roster overflow");
    await first.getByRole("button",{name:"ostatni krok",exact:true}).click();assert.equal(await roster.locator("tbody tr").count(),2);
   };
   await checkRoster();
   await first.getByRole("button",{name:"▦ Karty"}).click();
   const open=first.getByRole("button",{name:"Szczegóły gangu FIRST ROSTER",exact:true});if(await open.getAttribute("aria-expanded")==="true")await open.click();
   await checkRoster();
   await first.getByRole("button",{name:/Historia sezonów/}).click();await first.getByText(/Zakończony sezon · tylko odczyt/).waitFor();
   await checkRoster();await first.close();
   console.log("GANGI first roster active/cards/archive PASS: "+context);
   console.log("GANGI active/history/review mobile PASS: "+context);
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});

test("GANGI OCR: failed screen retried alone, blank nick and invalid level block save even with matching power",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=","base64");
  for(const width of [320,360,393,430]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),calls=[],errors=[];
   const header={nazwa:"OCR TEST",dywizja:1,moc:75653,czlonkow:2,max:20};
   const data=players=>JSON.stringify({gang:header,gracze:players});
   const first=data([{miejsce:1,nazwa:"Gracz A",poziom:71817}]),second=data([{miejsce:2,nazwa:null,poziom:3836}]);
   page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",async route=>{
    const url=route.request().url();
    if(!url.startsWith(base+"/"))return route.abort();
    if(url===base+"/api/gemini"){
     const body=route.request().postDataJSON();calls.push(body.tryb);
     if(calls.length===2)return route.fulfill({status:400,contentType:"application/json",body:JSON.stringify({error:"synthetic invalid request"})});
     const raw=calls.length===1?first:second;
     return route.fulfill({contentType:"application/json",body:JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{thought:true,text:"ignored"},{text:raw.slice(0,57)},{text:raw.slice(57)}]}}]})});
    }
    return route.continue();
   });
   await page.goto(base+"/?view=gangi");
   await page.getByText(/Nowe zdjęcie stanu gangu/).waitFor();
   await page.locator('input[type=file][accept="image/*"]').setInputFiles([{name:"first.png",mimeType:"image/png",buffer:png},{name:"second.png",mimeType:"image/png",buffer:png}]);
   await page.getByRole("button",{name:/Odczytaj 2 screeny/}).click();
   await page.getByText(/Zachowano 1 z 2 odczytów/).waitFor();
   assert.equal(await page.getByText(/Sprawdź odczyt przed zapisem/).count(),0);
   await page.getByRole("button",{name:/Ponów nieudane odczyty/}).click();
   await page.getByText(/Sprawdź odczyt przed zapisem/).waitFor();
   assert.deepEqual(calls,["gangi-ocr","gangi-ocr","gangi-ocr"]);
   const save=page.getByRole("button",{name:/Zapisz zdjęcie stanu/}),nick=page.getByRole("textbox",{name:"Nick gracza 2"}),lvl=page.getByRole("spinbutton",{name:"Poziom gracza 2"});
   assert.equal(await nick.inputValue(),"");assert.equal(await nick.getAttribute("aria-invalid"),"true");
   assert.equal(await save.isDisabled(),true);assert.equal(await page.getByText(/Brak nicku na miejscu 2/).count(),1);
   await page.getByText(/zgadza się/).waitFor();
   assert.equal(await page.getByText(/Zapisz mimo błędów/).count(),0);
   await nick.fill("Zweryfikowany nick");assert.equal(await save.isEnabled(),true);
   await lvl.fill("0");assert.equal(await save.isDisabled(),true);await lvl.fill("3836.5");assert.equal(await save.isDisabled(),true);
   await lvl.fill("3836");assert.equal(await save.isEnabled(),true);
   // Deliberately never click save: this browser test is local and does not write Firebase.
   assert.deepEqual(errors,[]);await page.close();console.log("GANGI OCR partial batch and validation PASS: "+width+"px");
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
