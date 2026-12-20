import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
test("V6 offline file uses actual components, matching SHA, no external resources and strict demo roles",async()=>{
 const p=resolve("build-family-v6-offline/FAMILY-V6-OFFLINE-TESTER.html"),html=await readFile(p,"utf8");
 const sha=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
 assert.ok(html.includes(sha));assert.ok(html.includes("connect-src 'none'"));assert.doesNotMatch(html,/<script[^>]+src=|firebaseapp\.com|firestore\.googleapis\.com|firebaseio\.com/);
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:393,height:800},serviceWorkers:"block"}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  await page.goto(pathToFileURL(p).href);
  await page.getByRole("button",{name:/FAMILY INTELLIGENCE/}).click();const dlg=page.getByRole("dialog",{name:"FAMILY INTELLIGENCE"});
  await dlg.getByRole("button",{name:/Kalkulator obrażeń/}).click();
  await dlg.getByLabel("Zwykły atak",{exact:true}).fill("100");await dlg.getByLabel("Krytyk",{exact:true}).fill("200");
  assert.equal((await dlg.getByTestId("f6-critical").innerText()).replace(/[^0-9]/g,""),"20000");
  await dlg.getByRole("button",{name:"Powrót do Intelligence"}).click();await dlg.getByRole("button",{name:/Kalkulator eventu/}).click();
  await dlg.getByLabel("Masz punktów").fill("100");await dlg.getByLabel("Potrzebujesz").fill("500");assert.equal(await dlg.getByTestId("f6-missing").innerText(),"400");
  await dlg.getByRole("button",{name:"Powrót do Intelligence"}).click();await dlg.getByRole("button",{name:"Zamknij Intelligence"}).click();
  await page.getByLabel("Rola demonstracyjna").selectOption("zastepca");assert.equal(await page.getByRole("button",{name:"Laboratorium badań"}).count(),0);
  await page.getByLabel("Rola demonstracyjna").selectOption("admin");await page.getByRole("button",{name:"Laboratorium badań"}).click();const lab=page.getByRole("region",{name:"RESEARCH LAB",exact:true});
  await lab.getByRole("button",{name:"Rozpocznij próbę"}).click();await lab.getByRole("button",{name:"Zapisz losowanie"}).click();
  assert.equal(await lab.getByTestId("research-count").innerText(),"1");await lab.getByRole("button",{name:"Zakończ próbę"}).click();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }finally{await browser.close();}
});
