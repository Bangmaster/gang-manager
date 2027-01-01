import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {ADDED_KEYS,ADDED_ROOT,ASSET_ROOT,EMBLEM_ROOT,ASSET_KEYS} from "../src/familyIdentities.mjs";
const art=(folder,key)=>(ADDED_KEYS.includes(key)?ADDED_ROOT:folder==="emblematy"?EMBLEM_ROOT:ASSET_ROOT)+"/"+folder+"/"+key+".webp";
async function isolated(run){
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(bytes);}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();await run(browser,"http://127.0.0.1:"+server.address().port);}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function open(browser,base,width,scenario="verified",role="member",broken=false,blockCss=false,added=""){
 const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),requests=[],external=[],errors=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if([ASSET_ROOT,EMBLEM_ROOT].some(root=>r.url().includes(root+"/")))requests.push(new URL(r.url()).pathname);});
 await page.route("**/*",route=>{const url=route.request().url();if(!url.startsWith(base+"/")){external.push(url);return route.abort();}if(blockCss&&new URL(url).pathname.endsWith(".css"))return route.abort();if(broken&&new URL(url).pathname===art("mvp",ASSET_KEYS[0]))return route.fulfill({status:404,body:"missing"});return route.continue();});
 await page.goto(base+"/?view=identities-war&role="+role+"&scenario="+scenario+(added?"&added="+added:""));
 await page.getByRole("button",{name:/^Walki \(2\)/}).click();await page.locator(".family-battle").first().waitFor();
 return {page,requests,external,errors};
}
const first=p=>p.locator(".family-battle-win");
const scene=p=>p.locator(".war-identity-mvp");
const openBattle=p=>first(p).getByRole("button",{name:"Szczegóły walki",exact:true}).click();
const season=p=>p.getByRole("button",{name:/^Sezon, podsumowanie/}).click();
async function decoded(img,src){await img.scrollIntoViewIfNeeded();assert.equal(await img.getAttribute("src"),src);await img.evaluate(e=>{if(e.complete&&e.naturalWidth)return;return new Promise((ok,fail)=>{e.addEventListener("load",ok,{once:true});e.addEventListener("error",fail,{once:true});});});await img.evaluate(e=>e.decode());}
async function verifyEmblems(locator){
 for(const img of await locator.all()){
  const src=await img.getAttribute("src");
  assert.ok([EMBLEM_ROOT,ADDED_ROOT].some(root=>src.startsWith(root+"/emblematy/")),src);
  await decoded(img,src);
  assert.deepEqual(await img.evaluate(e=>{const c=document.createElement("canvas");c.width=c.height=128;const ctx=c.getContext("2d");ctx.drawImage(e,0,0);return [[0,0],[127,0],[0,127],[127,127],[64,64]].map(([x,y])=>ctx.getImageData(x,y,1,1).data[3]);}),[0,0,0,0,255]);
 }
}
async function fit(p,width){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+" page overflow");for(const e of await p.locator(".war-identity-mvp,.family-battle-podium,.family-battle-ranking-row,.war-podium").all())assert.ok(await e.evaluate(n=>n.scrollWidth<=n.clientWidth+1),"Identity area overflow");}
async function noBackend(x){assert.deepEqual(x.errors,[]);assert.ok(!x.external.some(u=>/firestore|firebase|googleapis\.com|\/api\//i.test(u)));assert.equal(await x.page.getByTestId("war-identity-writes").textContent(),"0");assert.ok(!x.requests.some(r=>r.includes("/portrety/")||r.startsWith(ASSET_ROOT+"/emblematy/")));}
test("MVP VISUAL: each added set shows its own scene and podium emblem at four mobile widths",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const key of ADDED_KEYS)for(const width of [320,360,393,430]){
  const x=await open(browser,base,width,"verified","member",false,false,key),p=x.page,card=first(p);
  try{
   await openBattle(p);await scene(p).waitFor();await decoded(scene(p).locator("img"),art("mvp",key));
   const emblems=card.locator(".family-battle-podium .war-identity-emblem img");await verifyEmblems(emblems);
   assert.ok((await emblems.evaluateAll(es=>es.map(e=>e.getAttribute("src")))).includes(art("emblematy",key)));
   await fit(p,width);await scene(p).scrollIntoViewIfNeeded();await p.screenshot({path:"test-results/family-identities-war-"+key+"-"+width+".png"});await noBackend(x);
  }finally{await p.close();}
 }
}));
test("MVP VISUAL: mobile expanded scene, verified emblems, unchanged rank and no preload",async()=>isolated(async(browser,base)=>{
 await mkdir("test-results",{recursive:true});
 for(const [width,role,block] of [[320,"admin",false],[360,"member",true],[393,"member",false],[430,"admin",false]]){
  const x=await open(browser,base,width,"verified",role,false,block),p=x.page,card=first(p);
  try{
   // Collapsed battles load no member art; the open one shows it without another tap.
   await card.getByRole("button",{name:/^Zwiń walkę/}).click();assert.equal(await scene(p).count(),0);await card.getByRole("button",{expanded:false}).click();
   const before=await card.locator(".family-battle-podium-name").allTextContents();
   await openBattle(p);await scene(p).waitFor();await decoded(scene(p).locator("img"),art("mvp",ASSET_KEYS[0]));
   assert.match(await scene(p).innerText(),/Testowy 01/);assert.match((await scene(p).innerText()).replace(/\s/g,""),/8450000DMG/);
   assert.deepEqual(await card.locator(".family-battle-podium-name").allTextContents(),before);
   assert.equal(await card.locator(".family-battle-podium .war-identity-emblem img").count(),3);assert.equal(await card.locator(".family-battle-ranking-row .war-identity-emblem").count(),0);
   assert.equal(await card.locator(".family-battle-ranking-row").count(),4);await verifyEmblems(card.locator(".family-battle-podium .war-identity-emblem img"));await fit(p,width);
   await scene(p).scrollIntoViewIfNeeded();await p.screenshot({path:"test-results/family-identities-war-"+width+".png"});
   assert.deepEqual([...new Set(x.requests.filter(a=>a.includes("/mvp/")))],[art("mvp",ASSET_KEYS[0])]);
   await card.getByRole("button",{name:"Zwiń szczegóły walki",exact:true}).click();assert.equal(await scene(p).count(),1);assert.equal(await card.locator(".family-battle-ranking-row").count(),0);
   await season(p);await p.locator(".war-podium").waitFor();assert.equal(await p.locator(".war-podium .war-identity-emblem img").count(),3);assert.equal(await p.locator(".war-summary-damage .war-identity-emblem img").count(),4);await verifyEmblems(p.locator(".war-podium .war-identity-emblem img,.war-summary-damage .war-identity-emblem img"));await fit(p,width);
   await p.getByRole("button",{name:/^Archiwum/}).click();await p.locator(".war-podium").waitFor();assert.equal(await p.locator(".war-identity-emblem").count(),0);await noBackend(x);
  }catch(e){await p.screenshot({path:"test-results/family-identities-war-failure-"+width+".png"}).catch(()=>{});throw e;}finally{await p.close();}
 }
}));
test("MVP VISUAL: no proofs, tie and incomplete season retain neutral UI",async()=>isolated(async(browser,base)=>{
 for(const mode of ["none","tie","partial"]){const x=await open(browser,base,393,mode),p=x.page;try{await openBattle(p);assert.equal(await scene(p).count(),mode==="partial"?1:0);if(mode==="none")assert.equal(await p.locator(".war-identity-emblem").count(),0);await season(p);await p.locator(".war-podium").waitFor();assert.equal(await p.locator(".war-podium-card[data-rank='1'] .war-identity-emblem").count(),mode==="tie"?1:0);await noBackend(x);}finally{await p.close();}}
}));
test("MVP VISUAL: ready, result edit, rename and restore remove stale art without altering existing stats",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,393),p=x.page;
 try{
  await openBattle(p);await scene(p).waitFor();
  await p.getByRole("button",{name:"Zmień gotowość"}).click();await scene(p).waitFor({state:"detached"});
  await p.getByRole("button",{name:"Zmień gotowość"}).click();await scene(p).waitFor();
  await p.getByRole("button",{name:"Zmień wynik"}).click();await scene(p).waitFor({state:"detached"});assert.equal(await first(p).locator(".family-battle-ranking-row").count(),4);
  await p.getByRole("button",{name:"Reset fixture"}).click();await scene(p).waitFor();
  await p.getByRole("button",{name:"Zmień nick"}).click();await scene(p).waitFor({state:"detached"});
  await p.getByRole("button",{name:"Reset fixture"}).click();await scene(p).waitFor();
  await p.getByRole("button",{name:"Przywróć backup"}).click();await scene(p).waitFor({state:"detached"});assert.equal(await p.locator(".war-identity-emblem").count(),0);await noBackend(x);
 }finally{await p.close();}
}));
test("MVP VISUAL: missing scene falls back to medal while real name and damage remain",async()=>isolated(async(browser,base)=>{
 const x=await open(browser,base,320,"verified","member",true),p=x.page;
 try{await openBattle(p);await scene(p).scrollIntoViewIfNeeded();await scene(p).locator(".war-identity-scene-fallback").waitFor();assert.equal(await scene(p).locator("img").count(),0);assert.match(await scene(p).innerText(),/Testowy 01/);assert.match((await scene(p).innerText()).replace(/\s/g,""),/8450000DMG/);await fit(p,320);await noBackend(x);}finally{await p.close();}
}));
