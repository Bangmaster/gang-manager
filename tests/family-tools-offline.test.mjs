import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
test("V6.1 tools offline: role-filtered menu, all routes, four favorites, persistence, no requests",async()=>{
 const p=resolve("build-family-tools-offline/FAMILY-V6-1-TOOLS-TESTER.html"),html=await readFile(p,"utf8");
 const sha=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
 assert.ok(html.includes(sha));assert.ok(html.includes("connect-src 'none'"));assert.doesNotMatch(html,/<script[^>]+src=|firebaseapp\.com|firestore\.googleapis\.com|firebaseio\.com/);
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430,900]){
  const page=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  await page.goto(pathToFileURL(p).href);
  const menu=page.getByRole("region",{name:"Narzędzia FAMILY"}),nav=page.getByRole("navigation",{name:"Nawigacja demo"}),role=page.getByLabel("Rola demonstracyjna");
  assert.equal(await menu.locator("[data-tool]").count(),13);
  assert.equal(await menu.locator(".ft-favorites [data-tool]").count(),4);
  const ids=await menu.locator("[data-tool]").evaluateAll(es=>es.map(e=>e.dataset.tool));
  for(const id of ids){await menu.locator('[data-tool="'+id+'"]').click();await page.getByRole("button",{name:"‹ Narzędzia",exact:true}).click();}
  await menu.getByRole("button",{name:"Edytuj"}).click();
  assert.equal(await menu.getByRole("button",{name:"Backup",exact:true}).isDisabled(),true);
  await menu.getByRole("button",{name:"Dashboard",exact:true}).click();
  await menu.getByRole("button",{name:"Backup",exact:true}).click();
  await menu.getByRole("button",{name:"Gotowe"}).click();
  assert.equal(await menu.locator('.ft-favorites [data-tool="backup"]').count(),1);
  await page.reload();assert.equal(await menu.locator('.ft-favorites [data-tool="backup"]').count(),1);
  await role.selectOption("zastepca");await nav.getByRole("button",{name:"Narzędzia",exact:true}).click();
  assert.equal(await menu.locator("[data-tool]").count(),12);assert.equal(await menu.locator('[data-tool="research_v6"]').count(),0);
  assert.equal(await menu.locator(".ft-favorites [data-tool]").count(),4);
  assert.ok(await menu.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1));
  await page.screenshot({path:"test-results/family-tools-"+width+".png",fullPage:true});
  assert.equal(await menu.locator("[data-tool] .ft-icon svg path[d]").count(),12);
  for(const theme of ["gold","gangster","cyberpunk","purple","military","minimal","vice"]){
   await page.getByLabel("Motyw").selectOption(theme);
   assert.deepEqual(await menu.locator("[data-tool] strong").evaluateAll(es=>es.filter(e=>{const r=document.createRange();r.selectNodeContents(e);const lines=new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size;return lines>e.textContent.split(" ").length;}).map(e=>e.textContent)),[],"word broken "+width+" "+theme);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"overflow "+width+" "+theme);
   if(width===393)await page.screenshot({path:"test-results/family-tools-theme-"+theme+".png",fullPage:true});
  }
  await page.getByLabel("Motyw").selectOption("gold");
  await role.selectOption("czlonek");assert.equal(await nav.getByRole("button",{name:"Narzędzia",exact:true}).count(),0);
  await role.selectOption("guest");assert.equal(await menu.count(),0);assert.equal(await nav.getByRole("button",{name:"Narzędzia",exact:true}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }}finally{await browser.close();}
});
