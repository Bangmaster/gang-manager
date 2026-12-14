import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {mainGuardFixture} from "./smart-import-main-fixture.mjs";
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
import {mainImportManifest} from "../src/smartImport.mjs";
import {eventImportManifest} from "../src/smartImportEvent.mjs";
function scenario(kind,advance){
 const ev=kind==="event", f=ev?eventImportFixture():mainGuardFixture(Date.now(),20);
 const main=ev?f.main:f.current,collection=ev?f.event:main,base=f.scan.katalog_przed;
 main.czlonkowie=Array.from({length:20},(_,i)=>({id:i+1,nazwa:"Test "+(i+1),krag:1,kragEvent:1}));
 base.czlonkowie=structuredClone(main.czlonkowie);
 const p=ev?"posiadaneEvent":"posiadane",d=ev?"duplikatyEvent":"duplikaty";
 collection[p]={};collection[d]={};base[p]={};base[d]={};
 const decks=ev?collection.talieEvent:collection.talie, ids=main.czlonkowie.map(x=>String(x.id));
 f.scan.cel_id=ids; f.scan.pelny_gang=true;
 const missing=[];let gains=0;
 const people=main.czlonkowie.map((member,i)=>{
  const reset=advance&&i<2,run=reset?2:1;
  const person=structuredClone(ev?f.scan.gracze[0]:f.scan.osoby["1"]);person.id=member.id;person.nazwa=member.nazwa;
  const talie=decks.map(deck=>{
   const karty=deck.karty.map((card,j)=>{
    const key=member.id+"_"+deck.id+"_"+card.nazwa,has=reset?j===0:gains<99;
    if(reset){collection[p][key]=base[p][key]=true;collection[d][key]=base[d][key]=true;}
    else if(has){gains++;if(missing.length<2)missing.push(key);}
    return ev?{nazwa:card.nazwa,status:has?"POSIADA":"BRAK"}:{nazwa:card.nazwa,status:has?"posiada":"brak",dup:false};
   });
   const vals=karty.map(k=>k.status),frame={tozsamosc:{ok:true},glowny:vals,glowny_surowy:vals,kontrolny:vals,statusy:vals,korekty:[]};
   return {typ:ev?"event":"zwykla",talia_id:deck.id,numer:deck.numer,nazwa:deck.nazwa,karty,precision:{klatki:[frame,frame]}};
  });
  const count=talie.flatMap(x=>x.karty).filter(k=>ev?k.status!=="BRAK":k.status==="posiada").length;
  if(ev){const album={tryb:"auto",klatki:[1,2].map(klatka=>({klatka,y:700,shell:true,odczyt:[run,count]}))};return {...person,runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,album_przed:album,album_po:album,talie};}
  return {...person,run,licznik_kart:count,talie:Object.fromEntries(talie.map(t=>[t.talia_id,t]))};
 });
 if(ev)f.scan.gracze=people;else f.scan.osoby=Object.fromEntries(people.map(x=>[String(x.id),x]));
 const selection={ids,confirmedLosses:[]},manifest=ev?eventImportManifest(f.scan,selection):mainImportManifest(f.scan,selection);
 return {main,event:ev?collection:null,scan:f.scan,missing,manifest};
}
test("SMART REPORT 1.1: 20 members, two advances, 99/97, repair and read-only recheck on four mobile widths",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;
  for(const width of [320,360,393,430])for(const kind of ["main","event"])for(const advance of [true,false]){
   const f=scenario(kind,advance),page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),ev=kind==="event";
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const errors=[],dialogs=[];page.on("pageerror",err=>errors.push(err.message));page.on("dialog",dialog=>{dialogs.push(dialog.message());dialog.accept();});
   await page.addInitScript(({kind,main,event,missing})=>{window[kind==="event"?"__testEventImport":"__testMainImport"]={main,event,missing};},{kind,main:f.main,event:f.event,missing:advance?null:f.missing});
   await page.goto(base+"/?view=smart-"+kind+"-import");
   await page.getByLabel(ev?"Wczytaj wynik eventowy":"Wczytaj wynik skanu",{exact:true}).setInputFiles({name:"synthetic.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(f.scan))});
   const preview=page.getByTestId("smart-preview-summary");
   await preview.waitFor();assert.match(await preview.textContent(),/Wybrano 20\/20 graczy/);assert.match(await preview.textContent(),new RegExp("Awanse kręgów: "+(advance?2:0)));
   assert.equal(await page.getByText(/^Utraty do potwierdzenia/).count(),0);
   await page.getByRole("button",{name:ev?/Zapisz \d+ zmian eventowych/:/Zapisz \d+ zmian \(/}).click();
   await page.getByText(advance?"IMPORT ZWERYFIKOWANY":"ROZBIEŻNOŚĆ PO ZAPISIE",{exact:true}).waitFor();
   const metric=label=>page.getByTestId("guard-metric-"+label).locator("strong").textContent();
   assert.equal(await metric("Zgodne zmiany planu"),advance?f.manifest.total+"/"+f.manifest.total:"97/99");
   assert.equal(await metric("Rozbieżności"),advance?"0":"2");
   assert.equal(await metric("Miejsca kart zgodne"),(f.manifest.slots.length-(advance?0:2))+"/"+f.manifest.slots.length);
   const report=page.getByRole("region",{name:"Raport GUARD "+kind.toUpperCase()});
   assert.equal(await report.getByTestId("guard-discrepancy").count(),advance?0:2);
   if(advance){const adv=report.getByTestId("guard-advances");assert.match(await adv.textContent(),/Awanse kręgów \(2\)/);assert.match(await adv.textContent(),/Test 1 · K1 → K2 · zgodny/);assert.match(await adv.textContent(),/Test 2 · K1 → K2 · zgodny/);assert.match(dialogs[0],/Awanse kręgów: 2/);assert.doesNotMatch(dialogs[0],/potwierdzonych utrat/);}
   else{assert.equal(f.manifest.total,99);const checks=report.getByRole("checkbox",{name:/^Napraw:/});assert.equal(await checks.count(),2);await checks.nth(0).check();await checks.nth(1).check();await report.getByLabel(/Sprawdziłem w grze/).check();await report.getByRole("button",{name:"NAPRAW ZAZNACZONE (2)",exact:true}).click();await page.getByText("IMPORT ZWERYFIKOWANY PO NAPRAWIE",{exact:true}).waitFor();assert.equal(await metric("Rozbieżności"),"0");assert.equal(await metric("Zgodne zmiany planu"),"99/99");assert.equal(await page.getByTestId(kind+"-repair-calls").textContent(),"1");}
   await report.getByRole("button",{name:"Sprawdź ponownie (bez zapisu)"}).click();
   await page.getByText(advance?"STAN DANYCH ZGODNY":"IMPORT ZWERYFIKOWANY PO NAPRAWIE",{exact:true}).waitFor();
   assert.equal(await page.getByTestId(kind+"-save-calls").textContent(),"1");assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px "+kind+" overflow");
   assert.deepEqual(errors,[]);await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
