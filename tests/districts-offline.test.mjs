import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright";
test("districts offline tester: eight themes, roles, bar positions, exchange labels, real screens, no network",async()=>{
 const p=resolve("build-districts-offline/FAMILY-MOTYWY-TESTER.html"),html=await readFile(p,"utf8");
 assert.ok(html.includes("connect-src 'none'"));assert.doesNotMatch(html,/<script[^>]+src=/);
 const browser=await chromium.launch(),ids=["gold","gangster","cyberpunk","purple","military","minimal","vice","casino"];
 try{for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:820},isMobile:true,hasTouch:true}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  await page.goto(pathToFileURL(p).href);await page.locator(".cc-shell").waitFor();
  const fits=async label=>{
   const r=await page.evaluate(()=>{const h=document.querySelector(".gm-header"),b=[...h.querySelectorAll(".gm-action")].map(e=>({t:e.textContent,cut:e.scrollWidth>e.clientWidth+1,r:e.getBoundingClientRect()}));
    return {page:document.documentElement.scrollWidth-innerWidth,header:h.scrollWidth-h.clientWidth,cut:b.filter(x=>x.cut).map(x=>x.t),small:b.filter(x=>x.r.height<44||x.r.width<44).map(x=>x.t),out:b.filter(x=>x.r.right>innerWidth||x.r.left<0).map(x=>x.t),tip:document.querySelectorAll(".gm-header-tip").length,height:h.getBoundingClientRect().height};});
   assert.ok(r.page<=1&&r.header<=1,label+" overflow");assert.deepEqual([r.cut,r.small,r.out,r.tip],[[],[],[],0],label);assert.ok(r.height<=235,label+" height "+r.height);};
  for(const role of ["admin","zastepca","czlonek"]){
   await page.getByLabel("Rola",{exact:true}).selectOption(role);
   for(const id of ids){
    assert.equal(await page.evaluate(()=>document.documentElement.getAttribute("data-family-theme")),id==="gold"?null:id);
    for(let i=0;i<3;i++){await fits([width,role,id,i].join(" "));await page.locator(".gm-action-exchange").click();}
    for(const tab of ["dane","osiagniecia","aktywna","walki",...(role==="czlonek"?[]:["command","testy","generatory","gangi","raport","edycja","edycja_event","czlonkowie"])]){await page.locator('.family-nav [data-tab="'+tab+'"]').click();await fits([width,role,id,tab].join(" "));}
    await page.getByRole("button",{name:/^Motyw: /}).click();
   }
  }
  await page.locator(".gm-action-settings").click();
  for(const [name,pos] of [["Na górze","top"],["Na dole","bottom"]]){await page.getByRole("button",{name,exact:true}).click();assert.equal(await page.locator(".family-nav").getAttribute("data-position"),pos);await fits(name);}
  await page.getByRole("button",{name:"Kasyno",exact:true}).click();await page.locator(".appearance-size-grid button").filter({hasText:"duży"}).click();await fits("large");
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }}finally{await browser.close();}
});
