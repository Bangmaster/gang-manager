import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {ADDED_KEYS,ADDED_ROOT,ASSET_KEYS,ASSET_ROOT,EMBLEM_ROOT} from "../src/familyIdentities.mjs";
const src=key=>(ADDED_KEYS.includes(key)?ADDED_ROOT:EMBLEM_ROOT)+"/emblematy/"+key+".webp";
async function isolated(run){
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(bytes);}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();await run(browser,"http://127.0.0.1:"+server.address().port);}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function open(browser,base,width,role="admin",broken=false,added=""){
 const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,serviceWorkers:"block"});
 const errors=[],external=[],art=[];page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if([ASSET_ROOT,EMBLEM_ROOT].some(root=>r.url().includes(root+"/")))art.push(new URL(r.url()).pathname);});
 await page.route("**/*",route=>{const url=route.request().url();if(!url.startsWith(base+"/")){external.push(url);return route.abort();}if(broken&&new URL(url).pathname===src(ASSET_KEYS[0]))return route.fulfill({status:404,body:"missing"});return route.continue();});
 await page.goto(base+"/?view=identities-dane&role="+role+(added?"&added="+added:""));
 await page.locator(".gm-members button").first().waitFor();return {page,errors,external,art};
}
const list=p=>p.locator(".gm-members button");
const selected=p=>p.locator(".gm-person-name .gm-identity-art");
const writes=async p=>JSON.parse(await p.getByTestId("identity-writes").textContent());
async function verifyImage(locator,key){const img=locator.locator("img");assert.equal(await img.getAttribute("src"),src(key));assert.equal(await img.getAttribute("alt"),"");assert.equal(await img.getAttribute("loading"),"lazy");assert.equal(await img.getAttribute("decoding"),"async");assert.equal(await img.getAttribute("width"),"128");assert.equal(await img.getAttribute("height"),"128");await img.scrollIntoViewIfNeeded();await img.evaluate(e=>e.decode());assert.deepEqual(await img.evaluate(e=>[e.naturalWidth,e.naturalHeight]),[128,128]);assert.deepEqual(await img.evaluate(e=>{const c=document.createElement("canvas");c.width=c.height=128;const ctx=c.getContext("2d");ctx.drawImage(e,0,0);return [[0,0],[127,0],[0,127],[127,127],[64,64]].map(([x,y])=>ctx.getImageData(x,y,1,1).data[3]);}),[0,0,0,0,255],"All four corners transparent, center of shield opaque");assert.ok(await img.evaluate(e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return Math.abs(a.width-b.width)<=1&&Math.abs(a.height-b.height)<=1&&a.left>=b.left-1&&a.top>=b.top-1;}),"Emblem fits fixed slot without cropping");}
async function fit(p,width){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px document overflow");const sizes=await list(p).evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect(),a=b.querySelector(".gm-identity-art").getBoundingClientRect();return {w:r.width,h:r.height,left:r.left,right:r.right,art:a.width,inside:a.left>=r.left&&a.right<=r.right};}));assert.equal(sizes.length,20);for(const b of sizes){assert.ok(b.w>=44&&b.h>=44&&b.left>=0&&b.right<=width+1&&b.inside&&b.art===26,JSON.stringify(b));}}
function noBackend(x){assert.deepEqual(x.errors,[]);assert.ok(!x.external.some(u=>/firestore|firebase|googleapis\.com|\/api\//i.test(u)),x.external.join("\n"));assert.ok(x.art.length>0);assert.ok(x.art.every(p=>p.startsWith(EMBLEM_ROOT+"/emblematy/")),"No portraits or MVP requested");}

test("DANE IDENTITIES: 19 emblems, mobile fit, keyboard, MAIN/EVENT and role regression",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const [width,role] of [[320,"admin"],[360,"czlonek"],[393,"zastepca"],[430,"admin"]]){
  const x=await open(browser,base,width,role),p=x.page;
  try{
   assert.equal(await list(p).count(),20);assert.equal(await p.locator(".gm-members img").count(),19);
   for(let i=0;i<19;i++){const btn=list(p).nth(i);await verifyImage(btn,ASSET_KEYS[i]);assert.equal(await btn.locator(".gm-identity-art").getAttribute("aria-hidden"),"true");}
   assert.equal(await list(p).last().locator(".gm-family-mark").textContent(),"F");await fit(p,width);
   await list(p).nth(1).focus();await p.keyboard.press("Enter");assert.equal(await list(p).nth(1).getAttribute("aria-pressed"),"true");await verifyImage(selected(p),ASSET_KEYS[1]);
   await p.getByRole("button",{name:"Profil Fixture 02",exact:true}).click();assert.equal(await p.getByTestId("identity-profile").textContent(),"100002:złote");assert.deepEqual(await writes(p),[]);
   const first=p.locator(".gm-deck").first().getByRole("button",{name:"Karta Karta 1",exact:true});
   if(role==="czlonek"){assert.equal(await first.getAttribute("aria-disabled"),"true");await first.dispatchEvent("click");assert.deepEqual(await writes(p),[]);assert.equal(await p.locator(".gm-deck-action,.gm-dup").count(),0);}
   else{await first.click();assert.equal(await first.getAttribute("aria-pressed"),"true");assert.deepEqual(await writes(p),[["złote","posiadane","100002_gm1_Karta 1",true]]);}
   await p.getByRole("button",{name:"Przełącz kolekcję",exact:true}).click();assert.equal(await p.getByTestId("identity-mode").textContent(),"event");await verifyImage(selected(p),ASSET_KEYS[1]);await fit(p,width);assert.equal(await first.getAttribute("aria-pressed"),"false");
   if(role!=="czlonek"){await first.click();assert.equal((await writes(p)).at(-1)[2],"100002_evt-gm1_Karta 1");}else{await first.dispatchEvent("click");assert.deepEqual(await writes(p),[]);}
   await p.getByRole("button",{name:"Profil Fixture 02",exact:true}).click();assert.equal(await p.getByTestId("identity-profile").textContent(),"100002:event");
   await p.getByRole("button",{name:"Przełącz kolekcję",exact:true}).click();assert.equal(await first.getAttribute("aria-pressed"),role==="czlonek"?"false":"true");
   await list(p).nth(18).click();await verifyImage(selected(p),ASSET_KEYS[18]);await fit(p,width);await list(p).last().click();assert.equal(await selected(p).locator(".gm-family-mark").textContent(),"F");
   await list(p).first().click();await verifyImage(selected(p),ASSET_KEYS[0]);await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:"test-results/family-identities-dane-"+width+".png",fullPage:true});noBackend(x);
  }finally{await p.close();}
 }
}));
test("DANE IDENTITIES: snapshot readiness, rename, rejoin, conflicts and restore fail closed",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.page;try{
  await verifyImage(selected(p),ASSET_KEYS[0]);await p.getByRole("button",{name:"Zmień nick",exact:true}).click();assert.match(await p.locator(".gm-person-name").textContent(),/Nowy nick testowy/);await verifyImage(selected(p),ASSET_KEYS[0]);
  await p.getByRole("button",{name:"Zmień gotowość",exact:true}).click();assert.equal(await p.locator(".gm-identity-art img").count(),0);assert.equal(await selected(p).locator(".gm-family-mark").textContent(),"F");
  await p.getByRole("button",{name:"Zmień gotowość",exact:true}).click();await verifyImage(selected(p),ASSET_KEYS[0]);
  await p.getByRole("button",{name:"Ponowna rekrutacja",exact:true}).click();assert.equal(await selected(p).locator(".gm-family-mark").textContent(),"F");assert.equal(await p.locator(".gm-members img").count(),18);
  await p.getByRole("button",{name:"Reset fixture",exact:true}).click();await verifyImage(selected(p),ASSET_KEYS[0]);await p.getByRole("button",{name:"Konflikt przypisania",exact:true}).click();assert.equal(await p.locator(".gm-members img").count(),17);assert.equal(await list(p).nth(0).locator(".gm-family-mark").textContent(),"F");assert.equal(await list(p).nth(1).locator(".gm-family-mark").textContent(),"F");await verifyImage(list(p).nth(2),ASSET_KEYS[2]);
  await p.getByRole("button",{name:"Reset fixture",exact:true}).click();await p.getByRole("button",{name:"Przywróć backup",exact:true}).click();assert.equal(await p.locator(".gm-identity-art img").count(),0);assert.deepEqual(await writes(p),[]);noBackend(x);
 }finally{await p.close();}
}));
test("DANE IDENTITIES: broken WebP fallback holds size, switching member resets attempt",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,320,"admin",true),p=x.page;try{
  await selected(p).locator(".gm-family-mark").waitFor();await list(p).first().locator(".gm-family-mark").waitFor();assert.equal(await selected(p).locator("img").count(),0);assert.equal((await selected(p).boundingBox()).width,36);assert.equal((await list(p).first().locator(".gm-identity-art").boundingBox()).width,26);await fit(p,320);
  await list(p).nth(1).click();await verifyImage(selected(p),ASSET_KEYS[1]);assert.equal((await selected(p).boundingBox()).width,36);await list(p).first().click();await selected(p).locator(".gm-family-mark").waitFor();assert.deepEqual(await writes(p),[]);noBackend(x);
 }finally{await p.close();}
}));

test("DANE IDENTITIES: each added set shows its emblem at four mobile widths",async()=>isolated(async(browser,base)=>{
 for(const key of ADDED_KEYS)for(const width of [320,360,393,430]){
  const x=await open(browser,base,width,"admin",false,key),p=x.page;
  try{
   await verifyImage(list(p).nth(18),key);await list(p).nth(18).click();await verifyImage(selected(p),key);await fit(p,width);
   assert.equal(await list(p).last().locator(".gm-family-mark").textContent(),"F");noBackend(x);
   await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:"test-results/family-identities-dane-"+key+"-"+width+".png",fullPage:true});
  }finally{await p.close();}
 }
}));

async function openManagement(browser,base,width,role="admin",reminder=false,recovery=false){
 const p=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),errors=[],external=[];
 p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>d.accept());
 await p.route("**/*",route=>{if(!route.request().url().startsWith(base+"/")){external.push(route.request().url());return route.abort();}return route.continue();});
 await p.goto(base+"/?view=identity-management&role="+role+(reminder?"&reminder=1":"")+(recovery?"&recovery=1":""));
 await p.getByLabel("Rola panelu").waitFor();return {p,errors,external};
}
const managementState=async p=>JSON.parse(await p.getByTestId("identity-management-state").textContent());
const managementWrites=async p=>Number(await p.getByTestId("identity-management-writes").textContent());
const panel=p=>p.getByRole("region",{name:"FAMILY IDENTITIES — zarządzanie"});
const selectMember=(p,id)=>p.getByLabel("Członek IDENTITIES").selectOption(id);
const selectArt=(p,key)=>p.getByLabel("Grafika IDENTITIES").selectOption(key);
async function waitManagementWrites(p,n){await p.waitForFunction(n=>Number(document.querySelector('[data-testid="identity-management-writes"]').textContent)===n,n);}
test("IDENTITIES MANAGEMENT: admin assign, replace, revoke, occupied asset disabled, four mobile widths",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const width of [320,360,393,430]){
  const x=await openManagement(browser,base,width),p=x.p;
  try{
   await panel(p).waitFor();await selectMember(p,"990020");
   // Inspect the native option property, not the generic accessibility disabled matcher.
   // Keep the assertion strict and report the rendered state if the UI is actually wrong.
   const occupied=p.getByLabel("Grafika IDENTITIES").locator('option[value="arczi"]');
   await occupied.waitFor({state:"attached"});
   const optionState=await occupied.evaluate(e=>({disabled:e.disabled,text:e.textContent,html:e.outerHTML}));
   assert.equal(optionState.disabled,true,JSON.stringify(optionState));
   assert.match(optionState.text,/zajęta/);
   assert.equal(await p.getByRole("button",{name:"Zapisz grafikę"}).isDisabled(),true);
   await selectArt(p,"joker");
   const preview=p.getByTestId("identity-assignment-preview");
   for(const img of await preview.locator("img").all()){await img.scrollIntoViewIfNeeded();await img.evaluate(e=>e.decode());}
   assert.equal(await preview.locator("img").count(),2);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await p.getByRole("button",{name:"Zapisz grafikę"}).evaluate(e=>e.getBoundingClientRect().height>=44));
   await panel(p).screenshot({path:"test-results/family-identities-management-"+width+".png"});
   await p.getByRole("button",{name:"Zapisz grafikę"}).click();await waitManagementWrites(p,1);
   assert.equal((await managementState(p)).czlonkowie[19].familyIdentityV1.assetKey,"joker");
   await selectMember(p,"990020");
   for(const key of ADDED_KEYS){await selectArt(p,key);
   for(const img of await preview.locator("img").all()){await img.scrollIntoViewIfNeeded();await img.evaluate(e=>e.decode());assert.match(await img.getAttribute("src"),new RegExp("^"+ADDED_ROOT+"/\\w+/"+key+"\\.webp$"));}
   assert.equal(await preview.locator("img").count(),2);await panel(p).screenshot({path:"test-results/family-identities-management-"+key+"-"+width+".png"});}
   await selectArt(p,"kasia");await p.getByRole("button",{name:"Zapisz grafikę"}).click();await waitManagementWrites(p,2);
   assert.equal((await managementState(p)).czlonkowie[19].familyIdentityV1.assetKey,"kasia");
   await selectMember(p,"990020");await p.getByRole("button",{name:"Usuń przypisanie"}).click();await waitManagementWrites(p,3);
   assert.equal((await managementState(p)).czlonkowie[19].familyIdentityV1,undefined);
   assert.deepEqual(x.errors,[]);assert.deepEqual(x.external,[]);
  }finally{await p.close();}
 }
}));
test("IDENTITIES MANAGEMENT: role, readiness, failed save and stale server snapshot",async()=>isolated(async(browser,base)=>{
 const x=await openManagement(browser,base,393),p=x.p;
 try{
  await selectMember(p,"990003");await selectArt(p,"joker");
  await p.getByLabel("Rola panelu").selectOption("zastepca");assert.equal(await panel(p).count(),0);
  assert.ok(await p.getByRole("button",{name:"Edytuj Fixture 01"}).count());
  await p.getByLabel("Rola panelu").selectOption("czlonek");assert.equal(await panel(p).count(),0);
  await p.getByLabel("Rola panelu").selectOption("admin");assert.equal(await p.getByLabel("Członek IDENTITIES").inputValue(),"");
  await selectMember(p,"990003");await selectArt(p,"joker");
  await p.getByRole("button",{name:"Gotowość panelu"}).click();assert.equal(await p.getByRole("button",{name:"Zapisz grafikę"}).count(),0);
  await p.getByRole("button",{name:"Gotowość panelu"}).click();assert.equal(await p.getByLabel("Członek IDENTITIES").inputValue(),"");
  await selectMember(p,"990003");await selectArt(p,"joker");
  await p.getByRole("button",{name:"Awaria panelu"}).click();await p.getByRole("button",{name:"Zapisz grafikę"}).click();
  await panel(p).getByRole("status").filter({hasText:"Nie zapisano"}).waitFor();assert.equal(await managementWrites(p),0);
  assert.equal(await p.getByLabel("Grafika IDENTITIES").inputValue(),"joker");
  await p.getByRole("button",{name:"Awaria panelu"}).click();
  await p.getByRole("button",{name:"Konflikt panelu"}).click();await p.getByRole("button",{name:"Zapisz grafikę"}).click();
  await panel(p).getByRole("status").filter({hasText:"skład zmienił się"}).waitFor();assert.equal(await managementWrites(p),0);
  assert.deepEqual(x.errors,[]);assert.deepEqual(x.external,[]);
 }finally{await p.close();}
}));

const reminderRegion=p=>p.getByRole("region",{name:"Nowy gangster w FAMILY"});
const addMember=async(p,nick)=>{await p.getByPlaceholder("Nick nowego członka").fill(nick);await p.getByRole("button",{name:"+ Dodaj",exact:true}).click();};
const rosterWrites=async p=>Number(await p.getByTestId("identity-roster-writes").textContent());
test("NEW GANGSTER REMINDER: owner success only, exact new member selection, dismiss and mobile fit",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const width of [320,360,393,430]){
  const x=await openManagement(browser,base,width,"admin",true),p=x.p;
  try{
   assert.equal(await reminderRegion(p).count(),0);
   await addMember(p,"Rambo Fixture");
   await reminderRegion(p).waitFor();
   assert.match(await reminderRegion(p).textContent(),/Rambo Fixture dołączył do rodziny/);
   assert.match(await reminderRegion(p).textContent(),/Pamiętaj o grafice dla tego gangstera/);
   const state=await managementState(p),newMember=state.czlonkowie.at(-1);
   assert.equal(newMember.nazwa,"Rambo Fixture");
   assert.equal(newMember.familyIdentityV1,undefined);
   assert.equal(await rosterWrites(p),1);
   assert.equal(await managementWrites(p),0);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   for(const button of await reminderRegion(p).getByRole("button").all())assert.ok(await button.evaluate(e=>e.getBoundingClientRect().height>=44));
   await reminderRegion(p).screenshot({path:"test-results/family-identities-reminder-"+width+".png"});
   await reminderRegion(p).getByRole("button",{name:/Przejdź do IDENTITIES/}).click();
   assert.equal(await reminderRegion(p).count(),0);
   assert.equal(await p.getByLabel("Członek IDENTITIES").inputValue(),String(newMember.id));
   assert.ok(await p.getByLabel("Członek IDENTITIES").evaluate(e=>e===document.activeElement));
   assert.match(await panel(p).textContent(),/Brak grafiki/);
   await addMember(p,"Drugi Fixture");
   await reminderRegion(p).waitFor();
   await reminderRegion(p).getByRole("button",{name:"Zrobię to później"}).click();
   assert.equal(await reminderRegion(p).count(),0);
   assert.equal(await rosterWrites(p),2);
   assert.equal(await managementWrites(p),0);
   assert.deepEqual(x.errors,[]);assert.deepEqual(x.external,[]);
  }finally{await p.close();}
 }
}));
test("NEW GANGSTER REMINDER: failed addition and deputy do not show reminder; rename does not trigger",async()=>isolated(async(browser,base)=>{
 const x=await openManagement(browser,base,393,"admin",true),p=x.p;
 try{
  await p.getByRole("button",{name:"Awaria panelu"}).click();await addMember(p,"Nie zapisano Fixture");
  await p.getByRole("status").filter({hasText:"Nie udało się dodać członka"}).waitFor();
  assert.equal(await reminderRegion(p).count(),0);assert.equal(await rosterWrites(p),0);
  assert.equal(await p.getByPlaceholder("Nick nowego członka").inputValue(),"Nie zapisano Fixture");
  await p.getByRole("button",{name:"Awaria panelu"}).click();
  await p.getByRole("button",{name:"Edytuj Fixture 01"}).click();
  await p.getByLabel("Nowy nick Fixture 01").fill("Zmieniony Fixture");
  await p.getByRole("button",{name:"OK",exact:true}).click();
  assert.equal(await reminderRegion(p).count(),0);assert.equal(await rosterWrites(p),1);
  await p.getByLabel("Rola panelu").selectOption("zastepca");
  await addMember(p,"Zastępca Fixture");
  await p.waitForFunction(()=>Number(document.querySelector('[data-testid="identity-roster-writes"]').textContent)===2);
  assert.equal(await reminderRegion(p).count(),0);assert.equal(await panel(p).count(),0);
  await p.getByLabel("Rola panelu").selectOption("admin");
  assert.equal(await reminderRegion(p).count(),0);assert.equal(await managementWrites(p),0);
  assert.deepEqual(x.errors,[]);assert.deepEqual(x.external,[]);
 }finally{await p.close();}
}));

test("IDENTITIES RESTORE: review and confirm matching portraits together, no automatic restore, admin only",async()=>isolated(async(browser,base)=>{
 for(const width of [320,430]){
  const x=await openManagement(browser,base,width,"admin",false,true),p=x.p;
  try{
   const confirm=p.getByRole("button",{name:/Potwierdź przypisania/});
   assert.equal(await confirm.isDisabled(),true);assert.equal(await managementWrites(p),0);
   assert.equal((await managementState(p)).czlonkowie[0].familyIdentityV1,undefined);
   await p.getByRole("button",{name:"Zaznacz wszystkie",exact:true}).click();
   assert.equal(await confirm.textContent(),"Potwierdź przypisania (2)");
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.getByRole("button",{name:"Awaria panelu"}).click();await confirm.click();
   await panel(p).getByRole("status").filter({hasText:"Nie zapisano przypisań"}).waitFor();
   assert.equal(await managementWrites(p),0);
   await p.getByRole("button",{name:"Awaria panelu"}).click();await confirm.click();await waitManagementWrites(p,1);
   const d=await managementState(p);
   assert.equal(d.czlonkowie[0].familyIdentityV1.assetKey,"arczi");assert.equal(d.czlonkowie[1].familyIdentityV1.assetKey,"b4stek");
   assert.equal(d.czlonkowie[0].familyIdentityV1.restoreRevision,"restored_fixture");
   assert.equal(d.warIdentityV1,undefined);assert.equal(await confirm.count(),0);
   await p.getByLabel("Rola panelu").selectOption("zastepca");assert.equal(await panel(p).count(),0);
   assert.deepEqual(x.errors,[]);assert.deepEqual(x.external,[]);
  }finally{await p.close();}
 }
}));
