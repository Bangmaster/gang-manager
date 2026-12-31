import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {ADDED_ROOT,ASSET_KEYS as ALL_KEYS,ASSET_ROOT,BASE_KEYS as ASSET_KEYS,EMBLEM_ROOT} from "../src/familyIdentities.mjs";
const portrait=key=>(key==="martur"?ADDED_ROOT:ASSET_ROOT)+"/portrety/"+key+".webp";
async function isolated(run){
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(bytes);}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();await run(browser,"http://127.0.0.1:"+server.address().port);}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function open(browser,base,width,role="admin",broken=false,added=false){
 const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"});
 const errors=[],external=[],art=[];page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if([ASSET_ROOT,EMBLEM_ROOT].some(root=>r.url().includes(root+"/")))art.push(new URL(r.url()).pathname);});
 await page.route("**/*",route=>{const url=route.request().url();if(!url.startsWith(base+"/")){external.push(url);return route.abort();}if(broken&&new URL(url).pathname===portrait(ASSET_KEYS[0]))return route.fulfill({status:404,body:"missing"});return route.continue();});
 await page.goto(base+"/?view=identities-profile&role="+role+(added?"&added=1":""));await page.locator(".gm-members button").first().waitFor();
 return {page,errors,external,art};
}
const dialog=p=>p.getByRole("dialog");
const list=p=>p.locator(".gm-members button");
const writes=p=>p.getByTestId("profile-identity-writes").textContent();
const close=d=>d.getByRole("button",{name:"Zamknij profil"}).click();
const openSelected=p=>p.locator(".gm-person").getByRole("button",{name:/^Profil /}).click();
async function verifyArt(d,key){
 const hero=d.locator(".pp-hero"),avatar=d.locator(".pp-avatar"),img=avatar.locator("img");
 // A mounted img is not necessarily loaded, particularly in a newly opened native dialog.
 await img.waitFor({state:"visible",timeout:10000});
 assert.equal(await img.getAttribute("src"),portrait(key));
 await d.locator(".pp-hero-personal").waitFor({state:"visible",timeout:10000});
 assert.ok(await img.evaluate(e=>e.complete&&e.naturalWidth===768&&e.naturalHeight===1024),"Selected portrait completed loading");
 await img.evaluate(e=>e.decode());
 assert.equal(await img.getAttribute("src"),portrait(key));assert.equal(await img.getAttribute("alt"),"");assert.equal(await img.getAttribute("loading"),"eager");assert.equal(await img.getAttribute("decoding"),"async");assert.equal(await img.getAttribute("width"),"768");assert.equal(await img.getAttribute("height"),"1024");assert.equal(await avatar.getAttribute("aria-hidden"),"true");
 assert.deepEqual(await img.evaluate(e=>[e.naturalWidth,e.naturalHeight]),[768,1024]);
 assert.ok(await img.evaluate(e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return a.width>0&&a.height>0&&a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1&&getComputedStyle(e).objectFit==="contain";}),"Portrait fits slot");
 const bg=await hero.evaluate(e=>getComputedStyle(e).backgroundImage);assert.ok(bg.includes(portrait(key)));assert.equal((bg.match(/linear-gradient\(/g)||[]).length,2);assert.ok(!bg.includes("header-family-friend"));
}
async function neutral(d){
 await d.locator(".pp-hero:not(.pp-hero-personal)").waitFor();
 assert.equal(await d.locator(".pp-avatar img").count(),0);
 assert.match(await d.locator(".pp-hero").evaluate(e=>getComputedStyle(e).backgroundImage),/header-family-friend\.webp/);
 assert.ok((await d.locator(".pp-avatar").textContent()).trim().length>0);
}
async function fit(d,width){
 assert.ok(await d.evaluate(e=>{const r=e.getBoundingClientRect(),h=e.querySelector(".pp-hero"),a=h.querySelector(".pp-avatar"),b=h.querySelector(".pp-identity"),menu=h.querySelector(".pp-menu"),hr=h.getBoundingClientRect(),ar=a.getBoundingClientRect(),br=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&e.scrollWidth<=e.clientWidth+1&&h.scrollWidth<=h.clientWidth+1&&ar.left>=hr.left&&ar.right<=br.left+1&&br.right<=hr.right+1&&(!menu||menu.getBoundingClientRect().right<=hr.right+1&&menu.getBoundingClientRect().left>=br.right-1)&&br.width>0;}),width+"px profile overflow or overlap");
}
function noBackend(x){assert.deepEqual(x.errors,[]);assert.ok(!x.external.some(u=>/firestore|firebase|googleapis\.com|\/api\//i.test(u)),x.external.join("\n"));assert.ok(x.art.every(p=>!p.includes("/mvp/")&&!p.startsWith(ASSET_ROOT+"/emblematy/")));}
const emit=(p,detail)=>p.evaluate(v=>window.dispatchEvent(new CustomEvent("fixture-profile-snapshot",{detail:v})),detail);
async function diagnostic(p,name){await mkdir("test-results",{recursive:true});await p.screenshot({path:"test-results/family-identities-profile-failure-"+name+".png"}).catch(()=>{});}

test("KARTOTEKA IDENTITIES: mobile portrait and same-source background, roles, MAIN/EVENT, current WALKI entry",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const [width,role] of [[320,"admin"],[360,"czlonek"],[393,"zastepca"],[430,"admin"]]){
  const x=await open(browser,base,width,role),p=x.page,d=dialog(p);
  try{
   assert.equal(x.art.filter(a=>a.includes("/portrety/")).length,0,"No portrait preload on DANE");
   await openSelected(p);await d.waitFor();await verifyArt(d,ASSET_KEYS[0]);await fit(d,width);
   assert.match(await d.innerText(),/3\/27 kart/);assert.match(await d.innerText(),/Krąg K3/);assert.match(await d.innerText(),/100%/);assert.match(await d.innerText(),/1\/1/);assert.equal(await writes(p),"0");
   assert.deepEqual([...new Set(x.art.filter(a=>a.includes("/portrety/")))],[portrait(ASSET_KEYS[0])],"Only selected portrait requested");
   await p.screenshot({path:"test-results/family-identities-profile-"+width+".png"});
   if(role!=="czlonek"){await d.getByRole("button",{name:"Opcje administracyjne profilu"}).click();await d.getByRole("combobox",{name:"Krąg profilu Testowy 01"}).selectOption("4");assert.match(await d.innerText(),/Krąg K4/);await verifyArt(d,ASSET_KEYS[0]);assert.equal(await writes(p),"1");}else assert.equal(await d.getByRole("button",{name:"Opcje administracyjne profilu"}).count(),0);
   await close(d);await p.getByRole("button",{name:"GŁÓWNE",exact:true}).click();await openSelected(p);await verifyArt(d,ASSET_KEYS[0]);assert.match(await d.innerText(),/KOLEKCJA EVENTOWA/);assert.match(await d.innerText(),/0\/27 kart/);assert.match(await d.innerText(),/Krąg K2/);
   if(role!=="czlonek"){await d.getByRole("button",{name:"Opcje administracyjne profilu"}).click();await d.getByRole("combobox",{name:"Krąg profilu Testowy 01"}).selectOption("6");assert.match(await d.innerText(),/Krąg K6/);assert.equal(await writes(p),"2");}
   await close(d);await p.getByRole("button",{name:"EVENT",exact:true}).click();await openSelected(p);assert.match(await d.innerText(),role==="czlonek"?/Krąg K3/:/Krąg K4/);await close(d);
   await list(p).nth(1).dblclick();await verifyArt(d,ASSET_KEYS[1]);if(role==="czlonek")assert.equal(await d.getByText("Potwierdzone sesje",{exact:true}).count(),0);await p.keyboard.press("Escape");await d.waitFor({state:"detached"});
   await list(p).nth(18).click();await openSelected(p);await verifyArt(d,ASSET_KEYS[18]);await fit(d,width);await close(d);
   await list(p).last().click();await openSelected(p);await neutral(d);await fit(d,width);await close(d);
   await p.getByRole("button",{name:"WALKI",exact:true}).click();await p.getByRole("button",{name:/^Sezon, podsumowanie/}).click();await p.locator(".war-summary-damage").getByRole("button",{name:"Profil Testowy 01",exact:true}).click();await verifyArt(d,ASSET_KEYS[0]);await close(d);
   assert.equal(await writes(p),role==="czlonek"?"0":"2");noBackend(x);
  }catch(e){await diagnostic(p,String(width));throw e;}finally{await p.close();}
 }
}));
test("KARTOTEKA IDENTITIES: all 19 approved portraits load on demand, no MVP or foreign portrait",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.page,d=dialog(p);
 try{
  for(let i=0;i<ASSET_KEYS.length;i++){try{await list(p).nth(i).click();await openSelected(p);await verifyArt(d,ASSET_KEYS[i]);await close(d);}catch(e){await diagnostic(p,"catalog-"+i);throw new Error("Portrait index "+i+" failed",{cause:e});}}
  assert.deepEqual([...new Set(x.art.filter(a=>a.includes("/portrety/")))].sort(),ASSET_KEYS.map(portrait).sort());assert.equal(await writes(p),"0");noBackend(x);
 }finally{await p.close();}
}));
test("KARTOTEKA IDENTITIES: added set martur opens its own portrait at four mobile widths",async()=>isolated(async(browser,base)=>{
 for(const width of [320,360,393,430]){
  const x=await open(browser,base,width,"admin",false,true),p=x.page,d=dialog(p);
  try{
   assert.equal(ALL_KEYS.at(-1),"martur");await list(p).nth(18).click();await openSelected(p);await verifyArt(d,"martur");
   await p.screenshot({path:"test-results/family-identities-profile-martur-"+width+".png"});await close(d);assert.equal(await writes(p),"0");assert.deepEqual(x.errors,[]);
  }finally{await p.close();}
 }
}));
test("KARTOTEKA IDENTITIES: live readiness, rename, restore and missing member clear stale art",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.page,d=dialog(p);
 try{
  await openSelected(p);await verifyArt(d,ASSET_KEYS[0]);await emit(p,"rename");await p.getByRole("dialog",{name:"Kartoteka gracza Nowy nick testowy"}).waitFor();await verifyArt(d,ASSET_KEYS[0]);
  await emit(p,"not-ready");await neutral(d);await emit(p,"ready");await verifyArt(d,ASSET_KEYS[0]);
  await emit(p,"restore");await neutral(d);await emit(p,"remove");await d.waitFor({state:"detached"});assert.equal(await writes(p),"0");noBackend(x);
 }finally{await p.close();}
}));
test("KARTOTEKA IDENTITIES: 404 portrait uses neutral hero and can switch to another member",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,320,"admin",true),p=x.page,d=dialog(p);
 try{
  await openSelected(p);await d.locator(".pp-avatar").waitFor();await d.locator(".pp-avatar img").waitFor({state:"detached"});await neutral(d);await fit(d,320);await close(d);
  await list(p).nth(1).click();await openSelected(p);await verifyArt(d,ASSET_KEYS[1]);await fit(d,320);await close(d);assert.equal(await writes(p),"0");noBackend(x);
 }finally{await p.close();}
}));
