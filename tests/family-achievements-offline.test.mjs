import test from "node:test";
import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright";
test("Achievements offline tester: every section, data state, role and theme without network",async()=>{
 const p=resolve("build-family-achievements-offline/FAMILY-REKORDY-TESTER.html"),html=await readFile(p,"utf8");
 assert.ok(html.includes("connect-src 'none'"));assert.doesNotMatch(html,/<script[^>]+src=/);
 await mkdir("test-results",{recursive:true});
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:820},isMobile:true,hasTouch:true}),errors=[],external=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>m.type()==="error"&&errors.push(m.text()));page.on("request",r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
  await page.goto(pathToFileURL(p).href);
  const root=page.getByRole("region",{name:"Osiągnięcia",exact:true}),open=name=>root.getByRole("button",{name,exact:true}).click();
  const fits=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll(".fa-root *")].every(e=>e.closest("svg")||(e.getBoundingClientRect().right<=innerWidth+1&&(e.scrollWidth<=e.clientWidth+2||getComputedStyle(e).display==="inline")))),label+" overflow "+width);
  assert.equal(await page.locator('.family-nav [aria-current="page"]').innerText(),"Osiągnięcia");
  await page.locator(".tester-bar summary").click();
  for(const kind of ["dup","full","partial","empty"]){
   await page.getByLabel("Dane",{exact:true}).selectOption(kind);
   for(const s of ["Moje","Gracze","Rekordy","Tygodnik"]){
    await open(s);
    if(s==="Moje")await root.locator(".fa-badge .fa-row").first().click();
    if(s==="Gracze")await root.locator(".fa-player .fa-row").first().click();
    if(s==="Rekordy"){const g=root.getByRole("group",{name:"Rodzaj rekordów"});
     if(kind==="dup"){assert.match(await root.locator(".fa-don").innerText(),/Kruk/);assert.equal(await root.getByRole("article",{name:"Egzekutor"}).locator("li").count(),3);}
     for(const n of ["Gang","Sezony","Gracze"]){await g.getByRole("button",{name:n,exact:true}).click();for(const b of await root.locator('.fa-more[aria-expanded=false]').all())await b.evaluate(e=>e.click());await fits(kind+" Rekordy "+n);if(width===393&&kind==="dup")await root.screenshot({path:"test-results/rec-"+n+".png"});}}
    await fits(kind+" "+s);
    if(width===393||width===320){await page.locator(".tester-bar").evaluate(e=>{e.open=false;});await root.screenshot({path:"test-results/tester-"+kind+"-"+s+"-"+width+".png"});await page.locator(".tester-bar").evaluate(e=>{e.open=true;});}
    if(s==="Moje")await root.locator(".fa-badge .fa-row").first().click();
    if(s==="Gracze")await root.locator(".fa-player .fa-row").first().click();
   }
  }
  await page.getByLabel("Dane",{exact:true}).selectOption("full");
  await open("Gracze");
  assert.equal(await root.locator(".fa-player").count(),10);
  assert.ok(await root.locator(".fa-crest img").count()>=5);
  await root.locator(".fa-player .fa-row").first().click();await open("Otwórz kartotekę");
  await page.getByRole("button",{name:/FAMILY LEGACY/}).click();assert.equal(await page.locator(".fv5-award").count(),40);
  await page.getByRole("button",{name:"‹ Wróć do osiągnięć"}).click();
  await page.getByLabel("Kto ogląda").selectOption("admin");
  assert.equal(await root.getByRole("button",{name:"Gracze",exact:true}).getAttribute("aria-pressed"),"true");
  await open("Rekordy");for(const theme of await page.getByLabel("Motyw").locator("option").evaluateAll(o=>o.map(x=>x.value))){await page.getByLabel("Motyw").selectOption(theme);await fits(theme);if(width===393)await root.screenshot({path:"test-results/tester-theme-"+theme+".png"});}
  await page.getByLabel("Dane",{exact:true}).selectOption("wait");await root.getByText("Osiągnięcia oczekują na potwierdzone dane.").waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }}finally{await browser.close();}
});
