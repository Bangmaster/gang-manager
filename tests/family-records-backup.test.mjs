import test from "node:test";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright";
import {analyse,parseBackup} from "./family-records-backup.mjs";
const DAY=86400000,names=Array.from({length:20},(_,i)=>"TajnyNick"+i),end=Date.now();
const wars=(p,n,off)=>Array.from({length:n},(_,b)=>({id:p+b,nazwa:"TajnyGang",data:end-(off+n-b)*DAY,wygrana:b%4!==0,wazna:b%3===0,gracze:names.map((nazwa,i)=>({nazwa,obrazenia:Math.round(633e6*(1-i*.045)*(.7+(b%4)*.1)),tarcze:2,bylNaWalce:(b+i)%(i+3)!==0,duplikatOdczytu:true,konfliktOdczytu:b%2===0}))}));
const talie=Array.from({length:15},(_,t)=>({id:"t"+t,nazwa:"T"+t,karty:Array.from({length:9},(_,k)=>({nazwa:"K"+k}))}));
const roster=names.map((nazwa,i)=>({id:i+1,nazwa,krag:1+i%5}));
const posiadane=Object.fromEntries(roster.flatMap((m,i)=>talie.flatMap((t,j)=>t.karty.map(k=>[m.id+"_"+t.id+"_"+k.nazwa,j<i%14]))));
const backup={wersja:"2.0",data:new Date().toISOString(),main:{walki:wars("w",15,0),czlonkowie:roster,archiwumWalk:[{data:end-20*DAY,sezon:"S1",walki:wars("a",40,21)},{data:end-70*DAY,sezon:"S2",walki:wars("b",36,71)}],talie,posiadane},event:{}};
test("backup page: new thresholds counted, totals agree, summary is anonymous",()=>{
 const r=analyse(parseBackup(JSON.stringify(backup)));
 assert.equal(r.check.ok,true);assert.deepEqual([r.check.oldPlayers,r.check.newPlayers],[0,20]);
 assert.doesNotMatch(r.summary,/Tajny/);assert.equal(r.families.length,10);
 for(const f of r.families.filter(f=>f.next)){assert.ok(f.next.every((x,i,a)=>!i||x>a[i-1]),f.id+" ascending");}
 const rec=r.families.find(f=>f.id==="record");assert.deepEqual(rec.oldCount,[20,20,20,20]);assert.ok(rec.nextCount[3]<20);
 assert.throws(()=>parseBackup("{"),/JSON/);assert.throws(()=>parseBackup("{}"),/backup/);
});
test("backup page in Chromium: import, both tabs, bad file, no network",async()=>{
 const url=pathToFileURL(resolve("build-family-achievements-offline/FAMILY-PROGI-Z-BACKUPU.html")).href,browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:820},isMobile:true,hasTouch:true}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>m.type()==="error"&&errors.push(m.text()));page.on("request",r=>/^https?:/.test(r.url())&&external.push(r.url()));
  await page.goto(url);const file=page.getByLabel("Backup FAMILY");
  const fits=async l=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),l+width);
  await file.setInputFiles({name:"x.json",mimeType:"application/json",buffer:Buffer.from("nope")});await page.getByRole("alert").waitFor();
  await file.setInputFiles({name:"b.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  await page.getByText("zgadzają się z zapisami walk",{exact:false}).waitFor();await fits("progi");
  assert.match(await page.getByLabel("Podsumowanie").inputValue(),/FAMILY PROGI v3/);
  await page.getByRole("button",{name:"Kopiuj podsumowanie"}).click();await page.getByText(/Skopiowane|Zaznacz tekst/).waitFor();
  if(width===393)await page.screenshot({path:"test-results/progi.png"});
  await page.getByRole("button",{name:"Moje Rekordy"}).click();await page.getByRole("button",{name:"Rekordy",exact:true}).click();
  assert.equal(await page.locator(".fa-record").count(),15);await fits("rekordy");
  const don=(await page.locator(".fa-don strong").innerText()).trim();
  await page.getByRole("button",{name:"COMMAND",exact:true}).click();await page.getByText("Don Family: "+don,{exact:false}).waitFor();
  await page.getByRole("button",{name:"Sezon",exact:true}).click();await page.getByRole("button",{name:/^Wyróżnienia \(/}).click();
  const award=page.locator(".ba-award").filter({hasText:"DON FAMILY"});assert.equal((await award.locator("b").innerText()).trim(),don);await award.click();
  await page.getByRole("button",{name:/INTELLIGENCE 2.0/}).click();assert.match(await page.locator(".fl-awards").innerText(),/DON FAMILY/);await fits("command");
  if(width===393)await page.screenshot({path:"test-results/backup-command.png",fullPage:true});
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }}finally{await browser.close();}
});
