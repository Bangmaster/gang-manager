import test from "node:test";
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright";
test("COMMAND frames offline tester: themes, bar positions, data states and roles without network",async()=>{
 const p=resolve("build-command-frames-offline/FAMILY-COMMAND-RAMKI-TESTER.html"),html=await readFile(p,"utf8");
 assert.ok(html.includes("connect-src 'none'"));assert.doesNotMatch(html,/<script[^>]+src=/);
 await mkdir("test-results",{recursive:true});
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:820},isMobile:true,hasTouch:true}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>m.type()==="error"&&errors.push(m.text()));page.on("request",r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  await page.goto(pathToFileURL(p).href);
  const pick=(name,value)=>page.getByLabel(name,{exact:true}).selectOption(value),panel=page.getByRole("region",{name:"FAMILY COMMAND CENTER"});
  const fits=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll(".cc-shell,.cc-block")].every(e=>e.scrollWidth<=e.clientWidth+1)),label+" overflow "+width);
  await panel.waitFor();assert.equal(await panel.locator(".cc-block").count(),7);
  assert.equal(await panel.locator(".cc-results span").count(),10);
  await panel.getByRole("heading",{name:"Ostatnie 10 walk"}).waitFor();await panel.getByRole("heading",{name:"TOP 5 · LVL"}).waitFor();
  for(const theme of ["gangster","cyberpunk","purple","military","minimal","vice","gold"])for(const position of ["top","bottom"]){await pick("Motyw",theme);await pick("Pasek",position);assert.equal(await page.locator(".family-nav").getAttribute("data-position"),position);await fits(theme+" "+position);}
  await pick("Rozmiar tekstu","duży");await fits("large text");await pick("Rozmiar tekstu","normalny");
  for(const name of [/Pokaż wszystkie alerty/,"Pokaż pełny ranking priorytetu","Pozostałe akcje",/Rozwój LVL i wyróżnienia/,/Statystyki szczegółowe/])await panel.getByRole("button",{name}).click();
  await fits("expanded");
  await pick("Dane","active");assert.match(await panel.getByRole("region",{name:"Rozpiska",exact:true}).innerText(),/3\/6/);await fits("active");
  await pick("Dane","empty");await panel.getByText("Brak zapisanych walk").waitFor();await fits("empty");
  await pick("Dane","wait");assert.match(await panel.getByRole("region",{name:"Rozpiska",exact:true}).innerText(),/Synchronizacja/);await fits("wait");
  await pick("Dane","full");
  const season=panel.getByRole("region",{name:"Serwer i priorytet sezonu"});
  await season.getByRole("button",{name:"DMG",exact:true}).click();await fits("unsaved choice");await season.getByRole("button",{name:"Zapisz ustawienia"}).click();
  await panel.getByRole("heading",{name:"TOP 5 · DMG"}).waitFor();
  await pick("Rola","zastepca");assert.equal(await season.getByRole("button",{name:"Europa"}).isEnabled(),false);await pick("Rola","admin");
  await panel.getByRole("button",{name:"Kalendarz",exact:true}).click();await page.getByText(/W aplikacji otworzy się/).waitFor();
  await pick("Dane","active");await pick("Dane","full");
  if(width===393){await page.locator(".tester-bar").evaluate(e=>{e.open=false;});await page.screenshot({path:"test-results/tester-command-frames.png"});}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }}finally{await browser.close();}
});
