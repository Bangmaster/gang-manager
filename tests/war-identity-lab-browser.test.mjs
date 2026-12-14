import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
const file={name:"fixture.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGP8//8/AymAiSTVoxpGNQwpDQBVbQMdPVIhQwAAAABJRU5ErkJggg==","base64")};
async function isolated(run){
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(bytes);}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();await run(browser,"http://127.0.0.1:"+server.address().port);}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function open(browser,base,width,role="admin",query=""){
 const p=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),external=[],errors=[];
 p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>d.accept());
 const full=new URLSearchParams(query).has("full");
 const rows=Array.from({length:full?20:3},(_,i)=>({miejsce:i+1,nazwa:"Testowy "+String(i+1).padStart(2,"0")+(i===19?" BardzoDługiNickBezSpacjiDoTestuResponsywności":""),poziom:100+i,obrazenia:8450000-i*(full?300000:1000000),tarcze:i}));
 if(new URLSearchParams(query).has("uncertain"))rows[2].nazwa="Testowy X3";
 await p.route("**/*",route=>{const url=route.request().url();if(!url.startsWith(base+"/")){external.push(url);return route.abort();}if(url===base+"/api/gemini")return route.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify({gracze:rows})}]}}]}});return route.continue();});
 await p.goto(base+"/?view=identity-lab&role="+role+query);return {p,external,errors};
}
const box=p=>p.locator(".war-identity-review");
const confirm=p=>p.getByRole("checkbox",{name:"Potwierdzam tożsamość wybranych graczy"});
const saved=async p=>JSON.parse(await p.getByTestId("lab-saved").textContent());
const proofs=async p=>JSON.parse(await p.getByTestId("lab-proofs").textContent());
async function draft(p,review=true){await p.getByPlaceholder(/Nazwa\/data walki/).fill("LAB - Walka 30");await p.getByRole("button",{name:/Wygrana/}).click();await p.locator('input[type="file"]').first().setInputFiles(file);await p.getByRole("button",{name:/Analizuj screen/}).click();await p.getByRole("button",{name:/Zapisz walkę/}).waitFor();if(review)await p.getByTestId("identity-draft-status").waitFor();}
async function save(p){await p.getByRole("button",{name:/Zapisz walkę/}).click();}
async function awaitSaved(p){await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="lab-saved"]').textContent).length===1);}
function clean(x){assert.deepEqual(x.errors,[]);assert.ok(!x.external.some(u=>/firestore|firebase|googleapis\.com|\/api\//i.test(u)));}
test("IDENTITIES 1.0.2: mobile draft automatically confirms credible OCR, no approval panel",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const [width,role] of [[320,"admin"],[360,"admin"],[393,"admin"],[430,"admin"]]){const x=await open(browser,base,width,role),p=x.p;try{
  await draft(p);assert.equal(await confirm(p).count(),0);assert.match(await p.getByTestId("identity-draft-status").innerText(),/3\/3/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.getByTestId("identity-draft-status").scrollIntoViewIfNeeded();await p.screenshot({path:"test-results/family-identities-lab-"+width+".png"});
  await save(p);await awaitSaved(p);assert.equal((await proofs(p)).entries[0].rows.length,3);assert.equal((await saved(p))[0].gracze.length,3);
  await p.getByRole("button",{name:/Historia \(1\)/}).click();await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();await p.locator(".war-identity-mvp").waitFor();assert.equal(await p.locator(".family-battle-ranking-row .war-identity-emblem").count(),0);assert.equal(await p.locator(".family-battle-podium .war-identity-emblem img").count(),3);clean(x);
 }catch(e){await p.screenshot({path:"test-results/family-identities-lab-failure-"+width+".png"}).catch(()=>{});throw e;}finally{await p.close();}}
}));
test("IDENTITIES 1.0.2: new member ID invalidates old OCR roster; ordinary save remains available",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.p;try{await draft(p);await p.getByPlaceholder(/Nazwa\/data walki/).fill("LAB - Walka 31");await p.getByRole("button",{name:"Zmień ID testowego gracza"}).click();assert.match(await p.getByTestId("identity-draft-status").innerText(),/Brak aktualnego składu/);const emptyRegistry={version:1,restoreRevision:null,entries:[]};assert.deepEqual(await proofs(p),emptyRegistry);await save(p);await awaitSaved(p);assert.deepEqual(await proofs(p),emptyRegistry);const battles=await saved(p);assert.equal(battles[0].nazwa,"LAB - Walka 31");assert.deepEqual(battles[0].gracze.map(g=>[g.nazwa,g.obrazenia,g.tarcze]),[["Testowy 01",8450000,0],["Testowy 02",7450000,1],["Testowy 03",6450000,2]]);assert.ok(battles[0].gracze.every(g=>!Object.hasOwn(g,"identityManualMemberId")&&!Object.hasOwn(g,"identityOverlapMemberId")));clean(x);}finally{await p.close();}
}));
test("IDENTITIES 1.0.2: uncertain OCR manual roster selection in original result, occupied options disabled",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,360,"admin","&uncertain=1"),p=x.p;
 try{
  await draft(p);assert.match(await p.getByTestId("identity-draft-status").innerText(),/2\/3/);
  const select=p.getByRole("combobox",{name:"Wybierz gracza dla Testowy X3"});await select.waitFor();
  assert.equal(await select.locator('option[value="820001"]').evaluate(e=>e.disabled),true);
  assert.equal(await select.locator('option[value="820002"]').evaluate(e=>e.disabled),true);
  await select.selectOption("820003");await select.waitFor({state:"detached"});
  assert.match(await p.getByTestId("identity-draft-status").innerText(),/3\/3/);
  assert.equal(await confirm(p).count(),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await save(p);await awaitSaved(p);const n=await saved(p);assert.equal(n[0].gracze[2].identityManualMemberId,"820003");assert.equal(n[0].gracze[2].nazwaOCR,"Testowy X3");assert.equal(n[0].gracze[2].obrazenia,6450000);
  assert.equal((await proofs(p)).entries[0].rows.length,3);clean(x);
 }finally{await p.close();}
}));
test("MVP IDENTITY LAB: failed save retains draft and member cannot review",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.p;try{await draft(p);await p.getByRole("button",{name:"Symuluj awarię zapisu LAB"}).click();await save(p);await p.getByRole("button",{name:/Zapisz walkę/}).waitFor();assert.equal((await saved(p)).length,0);assert.match(await p.getByTestId("identity-draft-status").innerText(),/3\/3/);await p.getByRole("button",{name:"Symuluj awarię zapisu LAB"}).click();await save(p);await awaitSaved(p);clean(x);}finally{await p.close();}
 const y=await open(browser,base,360,"member");try{await y.p.getByRole("button",{name:/Historia \(0\)/}).waitFor();assert.equal(await box(y.p).count(),0);assert.equal(await y.p.getByRole("button",{name:/Zapisz walkę/}).count(),0);clean(y);}finally{await y.p.close();}
}));

test("MVP IDENTITY LAB: historical review explicit opt-in, cancel, failure and replacement",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393,"admin","&history=1"),p=x.p;try{
  const before=await saved(p);assert.equal(await proofs(p),null);
  await p.getByRole("button",{name:/Historia \(1\)/}).click();await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
  const openReview=()=>p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).click();
  const choose=async name=>{await p.getByRole("checkbox",{name:"Przypisanie "+name}).check();await confirm(p).check();};
  await openReview();assert.match(await box(p).innerText(),/0\/3 wybrane/);assert.equal(await confirm(p).isDisabled(),true);
  await choose("Testowy 01");await p.getByRole("button",{name:"Anuluj weryfikację"}).click();assert.equal(await proofs(p),null);
  await openReview();await choose("Testowy 01");await p.getByRole("button",{name:"Symuluj awarię zapisu LAB"}).click();
  await p.getByRole("button",{name:"Zapisz potwierdzenia",exact:true}).click();
  await p.getByRole("alert").filter({hasText:"Nie zapisano potwierdzeń"}).waitFor();assert.equal(await proofs(p),null);
  await p.getByRole("button",{name:"Symuluj awarię zapisu LAB"}).click();await openReview();await choose("Testowy 01");
  await p.getByRole("button",{name:"Zapisz potwierdzenia",exact:true}).click();await p.locator(".war-identity-mvp").waitFor();
  assert.deepEqual(await saved(p),before);assert.equal((await proofs(p)).entries[0].rows.length,1);
  await openReview();assert.match(await box(p).innerText(),/0\/3 wybrane/);await choose("Testowy 02");
  await p.getByRole("button",{name:"Zastąp potwierdzenia",exact:true}).click();
  await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="lab-proofs"]').textContent).entries[0].rows[0].memberId==="820002");
  await p.locator(".war-identity-mvp").waitFor({state:"detached"});
  assert.deepEqual(await saved(p),before);clean(x);
 }finally{await p.close();}
}));

test("MVP IDENTITY LAB: historical authorization visibility and reset on readiness or rejoin",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393,"admin","&history=1"),p=x.p;
 try{
  await p.getByRole("button",{name:/Historia \(1\)/}).click();
  await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
  const openReview=()=>p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).click();
  const choose=async()=>{await p.getByRole("checkbox",{name:"Przypisanie Testowy 01"}).check();await confirm(p).check();};
  await openReview();await choose();
  await p.getByRole("button",{name:"Zmień gotowość LAB"}).click();await box(p).waitFor({state:"detached"});
  await p.getByRole("button",{name:"Zmień gotowość LAB"}).click();await openReview();
  assert.match(await box(p).innerText(),/0\/3 wybrane/);assert.equal(await confirm(p).isChecked(),false);
  await choose();await p.getByRole("button",{name:"Zmień ID testowego gracza"}).click();await box(p).waitFor({state:"detached"});
  await openReview();assert.equal(await confirm(p).isChecked(),false);assert.equal(await proofs(p).then(v=>v?.entries?.length||0),0);
  clean(x);
 }finally{await p.close();}
 const y=await open(browser,base,360,"member","&history=1");
 try{
  await y.p.getByRole("button",{name:/Historia \(1\)/}).click();await y.p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
  assert.equal(await y.p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).count(),0);
  assert.equal(await box(y.p).count(),0);assert.equal(await proofs(y.p),null);clean(y);
 }finally{await y.p.close();}
}));

async function checkMobileReview(p,width){
 const geometry=await box(p).evaluate(el=>{
  const r=el.getBoundingClientRect();
  const labels=[...el.querySelectorAll(".war-identity-review-row")];
  const rows=labels.map(l=>{const b=l.getBoundingClientRect(),input=l.querySelector("input").getBoundingClientRect();return {height:b.height,inside:b.left>=r.left-1&&b.right<=r.right+1&&input.left>=b.left-1&&input.right<=b.right+1,overflow:l.scrollWidth>l.clientWidth+1};});
  return {width:innerWidth,body:document.documentElement.scrollWidth,inside:r.left>=-1&&r.right<=innerWidth+1,overflow:el.scrollWidth>el.clientWidth+1,rows};
 });
 assert.equal(geometry.width,width);
 assert.ok(geometry.body<=width+1,"horizontal page overflow "+JSON.stringify(geometry));
 assert.ok(geometry.inside&&!geometry.overflow,"fieldset overflow");
 assert.equal(geometry.rows.length,21);
 assert.ok(geometry.rows.every(r=>r.height>=43&&r.inside&&!r.overflow),"row touch target or overflow "+JSON.stringify(geometry.rows));
}
for(const [width,role] of [[320,"admin"],[360,"admin"],[393,"admin"],[430,"admin"]]){
 test("LAB mobile full roster 20/20: new and historical review "+width+"px "+role,async()=>isolated(async(browser,base)=>{
  await mkdir("test-results",{recursive:true});
  const x=await open(browser,base,width,role,"&full=1"),p=x.p;
  const prefix="test-results/family-identities-lab-full-"+width;
  try{
   await draft(p);
   assert.match(await p.getByTestId("identity-draft-status").innerText(),/20\/20/);
   assert.equal(await box(p).count(),0);assert.equal(await confirm(p).count(),0);
   await p.getByTestId("identity-draft-status").screenshot({path:prefix+"-new.png"});
   await p.getByTestId("identity-draft-status").scrollIntoViewIfNeeded();
   await p.screenshot({path:prefix+"-new-viewport.png"});
   await save(p);await awaitSaved(p);
   const before=await saved(p);
   assert.equal(before[0].gracze.length,20);
   assert.equal((await proofs(p)).entries[0].rows.length,20);
   await p.getByRole("button",{name:/Historia \(1\)/}).click();
   await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
   await p.locator(".war-identity-mvp").waitFor();
   assert.equal(await p.locator(".family-battle-ranking-row .war-identity-emblem").count(),0);assert.equal(await p.locator(".family-battle-podium .war-identity-emblem img").count(),3);
   await p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).click();
   assert.match(await box(p).innerText(),/0\/20 wybrane/);
   assert.equal(await confirm(p).isDisabled(),true);
   await checkMobileReview(p,width);
   await p.getByRole("checkbox",{name:"Przypisanie Testowy 01",exact:true}).check();
   await p.getByRole("checkbox",{name:/Przypisanie Testowy 20/}).check();
   await confirm(p).check();
   await p.locator(".war-identity-history").screenshot({path:prefix+"-history.png"});
   await p.getByRole("button",{name:"Zastąp potwierdzenia",exact:true}).scrollIntoViewIfNeeded();
   await p.screenshot({path:prefix+"-history-viewport.png"});
   await p.getByRole("button",{name:"Zastąp potwierdzenia",exact:true}).click();
   await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="lab-proofs"]').textContent).entries[0].rows.length===2);
   await p.waitForFunction(()=>document.querySelectorAll(".family-battle-podium .war-identity-emblem img").length===1);assert.equal(await p.locator(".family-battle-ranking-row .war-identity-emblem").count(),0);
   assert.deepEqual(await saved(p),before);clean(x);
   console.log("LAB_MOBILE_FULL "+JSON.stringify({width,role,players:20,newProofs:20,newRankingEmblems:0,historyProofs:2,historyPodiumEmblems:1,touchRows:21,overflow:false}));
  }catch(e){await p.screenshot({path:prefix+"-failure.png"}).catch(()=>{});throw e;}finally{await p.close();}
 }));
}

test("ADMIN ONLY: deputy can save ordinary battle but cannot confirm new or historical identities",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,360,"zastepca"),p=x.p;
 try{
  await draft(p,false);assert.equal(await box(p).count(),0);assert.equal(await confirm(p).count(),0);
  await save(p);await awaitSaved(p);assert.equal((await saved(p))[0].gracze.length,3);assert.equal(await proofs(p),null);
  await p.getByRole("button",{name:/Historia \(1\)/}).click();await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
  assert.equal(await p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).count(),0);
  assert.equal(await box(p).count(),0);clean(x);
 }finally{await p.close();}
}));
test("ADMIN ONLY: confirmed visuals stay visible for deputy and member without management controls",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.p;
 try{
  await draft(p);await save(p);await awaitSaved(p);
  const before=await saved(p),confirmed=await proofs(p);assert.equal(confirmed.entries[0].rows.length,3);
  for(const role of ["zastepca","member"]){
   await p.getByLabel("Rola testowa IDENTITIES").selectOption(role);
   await p.getByRole("button",{name:/Historia \(1\)/}).click();await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
   await p.locator(".war-identity-mvp").waitFor();
   assert.equal(await p.locator(".family-battle-ranking-row .war-identity-emblem").count(),0);assert.equal(await p.locator(".family-battle-podium .war-identity-emblem img").count(),3);
   assert.equal(await p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).count(),0);
   assert.equal(await box(p).count(),0);assert.deepEqual(await saved(p),before);assert.deepEqual(await proofs(p),confirmed);
  }
  clean(x);
 }finally{await p.close();}
}));

test("IDENTITIES 1.0.2: identical screen overlap needs no manual correction; old screen opt-out keeps ordinary save",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.p;
 try{
  await p.getByPlaceholder(/Nazwa\/data walki/).fill("LAB overlap");
  await p.getByRole("button",{name:/Wygrana/}).click();
  await p.locator('input[type="file"]').first().setInputFiles([file,{...file,name:"overlap.png"}]);
  await p.getByRole("button",{name:/Analizuj 2 screeny/}).click();
  await p.getByTestId("identity-draft-status").waitFor();
  assert.match(await p.getByTestId("identity-draft-status").innerText(),/3\/3/);
  assert.equal(await p.getByRole("combobox",{name:/Wybierz gracza dla/}).count(),0);
  await p.getByRole("button",{name:/Wyłącz personalizację tej walki/}).click();
  assert.match(await p.getByTestId("identity-draft-status").innerText(),/bez personalizacji/);
  await p.getByRole("button",{name:"Włącz personalizację",exact:true}).click();
  assert.match(await p.getByTestId("identity-draft-status").innerText(),/3\/3/);
  await p.getByRole("button",{name:/Wyłącz personalizację tej walki/}).click();
  await save(p);await awaitSaved(p);assert.equal(await proofs(p),null);
  const w=(await saved(p))[0];assert.equal(w.gracze.length,3);assert.ok(w.gracze.every(g=>g.duplikatOdczytu&&g.identityOverlapMemberId));clean(x);
 }finally{await p.close();}
}));

test("IDENTITIES 1.0.2: initial roster synchronization gates personalized OCR, explicit ordinary fallback remains available",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.p;
 try{
  await p.getByRole("button",{name:"Zmień gotowość LAB"}).click();
  await p.getByPlaceholder(/Nazwa\/data walki/).fill("LAB sync");
  await p.locator('input[type="file"]').first().setInputFiles(file);
  const analyze=p.getByRole("button",{name:/Analizuj screen/});
  await p.getByTestId("identity-roster-wait").waitFor();
  assert.equal(await analyze.isDisabled(),true);
  assert.equal(await p.getByRole("button",{name:"Kontynuuj bez personalizacji"}).isEnabled(),true);
  await p.getByRole("button",{name:"Zmień gotowość LAB"}).click();
  await p.getByTestId("identity-roster-wait").waitFor({state:"detached"});
  assert.equal(await analyze.isEnabled(),true);
  await analyze.click();await p.getByTestId("identity-draft-status").waitFor();
  assert.match(await p.getByTestId("identity-draft-status").innerText(),/3\/3/);
  await save(p);await awaitSaved(p);assert.equal((await proofs(p)).entries[0].rows.length,3);clean(x);
 }finally{await p.close();}
 const y=await open(browser,base,360),q=y.p;
 try{
  await q.getByRole("button",{name:"Zmień gotowość LAB"}).click();
  await q.getByPlaceholder(/Nazwa\/data walki/).fill("LAB ordinary");
  await q.locator('input[type="file"]').first().setInputFiles(file);
  await q.getByRole("button",{name:"Kontynuuj bez personalizacji"}).click();
  await q.getByTestId("identity-draft-status").waitFor();
  await q.getByRole("button",{name:"Zmień gotowość LAB"}).click();
  assert.match(await q.getByTestId("identity-draft-status").innerText(),/Brak aktualnego składu/);
  await save(q);await awaitSaved(q);assert.equal(await proofs(q),null);assert.equal((await saved(q))[0].gracze.length,3);clean(y);
 }finally{await q.close();}
}));
