import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
// Local-only raw ESM, no application, no Firebase, no external traffic.
const allowed=new Set(["/src/warIdentityVisual.mjs","/src/familyIdentities.mjs","/src/walkiQuality.js","/src/warIdentityLab.mjs","/src/walkiAttendance.mjs","/tests/war-identity-visual-baseline.mjs","/tests/war-identity-lab-baseline.mjs"]);
test("LAB performance: pinned baseline vs batch, real WebCrypto SHA-256 and Chromium 1x/4x/6x CPU", {timeout:300000}, async()=>{
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://127.0.0.1").pathname;
   if(p==="/"){res.writeHead(200,{"Content-Type":"text/html"});res.end("<!doctype html><meta charset=utf-8><title>Isolated LAB benchmark</title>");return;}
   if(!allowed.has(p)){res.writeHead(404);res.end();return;}
   const b=await readFile("."+p);res.writeHead(200,{"Content-Type":"text/javascript"});res.end(b);
  }catch{res.writeHead(500);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  const page=await browser.newPage({viewport:{width:393,height:800},serviceWorkers:"block"}),external=[];
  await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base);
  const cdp=await page.context().newCDPSession(page);
  await page.evaluate(async()=>{
   const {ASSET_KEYS,IDENTITY_FIELD}=await import("/src/familyIdentities.mjs");
   const {identityDigest}=await import("/src/warIdentityLab.mjs");
   const czlonkowie=ASSET_KEYS.slice(-20).map((assetKey,i)=>({id:900001+i,nazwa:"Fixture "+i,[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(900001+i),assetKey,restoreRevision:null}}));
   const walki=Array.from({length:100},(_,j)=>({id:"fixture-"+j,nazwa:"Fixture war "+j,data:"2026-12-01T18:00:00Z",wygrana:true,wazna:false,gracze:czlonkowie.map((m,i)=>({nazwa:m.nazwa,nazwaOCR:m.nazwa,obrazenia:100000-j-i,tarcze:i,poziom:100+i,bylNaWalce:null}))}));
   const entries=await Promise.all(walki.map(async w=>({battleId:w.id,battleHash:await identityDigest(w),rows:await Promise.all(w.gracze.map(async(g,i)=>({memberId:String(czlonkowie[i].id),rowHash:await identityDigest(g)})))})));
   const data={czlonkowie,walki,warIdentityV1:{version:1,restoreRevision:null,entries}};
   const groups=czlonkowie.map((m,i)=>({nazwa:m.nazwa,obrazeniaLacznie:walki.reduce((sum,w)=>sum+w.gracze[i].obrazenia,0),uczestnictwa:100}));
   window.fixture={data,groups};
  });
  for(const rate of [1,4,6]){
   await cdp.send("Emulation.setCPUThrottlingRate",{rate});
   const result=await page.evaluate(async()=>{
    const old=await import("/tests/war-identity-lab-baseline.mjs"),next=await import("/src/warIdentityLab.mjs");
    const {data,groups}=window.fixture,source=data.walki,before=JSON.stringify(data);
    const measure=async(mod,batch)=>{
     const t0=performance.now(),v=await mod.readLabIdentityVisual(data,true,true),t1=performance.now();
     const result=batch?v.seasonMany(groups,source):groups.map(g=>v.season(g,source)),t2=performance.now();
     const mvp=source.map(w=>v.battle(w,source)?.winner?.asset.src);
     return {read:t1-t0,rank:t2-t1,full:t2-t0,art:result.map(x=>x?.emblem.src),mvp};
    };
    await measure(old,false);await measure(next,true);
    const baseline=[],optimized=[];
    for(let i=0;i<3;i++){
     if(i%2){optimized.push(await measure(next,true));baseline.push(await measure(old,false));}
     else{baseline.push(await measure(old,false));optimized.push(await measure(next,true));}
    }
    const ok=baseline.every((a,i)=>a.art.every(Boolean)&&a.mvp.every(Boolean)&&JSON.stringify(a.art)===JSON.stringify(optimized[i].art)&&JSON.stringify(a.mvp)===JSON.stringify(optimized[i].mvp))&&JSON.stringify(data)===before;
    const compact=xs=>xs.map(({read,rank,full})=>({read,rank,full}));
    return {ok,baseline:compact(baseline),optimized:compact(optimized),players:groups.length,wars:source.length};
   });
   assert.equal(result.ok,true);assert.equal(result.players,20);assert.equal(result.wars,100);
   const med=(xs,k)=>xs.map(x=>x[k]).sort((a,b)=>a-b)[1];
   const median=xs=>Object.fromEntries(["read","rank","full"].map(k=>[k,med(xs,k)]));
   console.log("LAB_PERFORMANCE "+JSON.stringify({rate,...result,baselineMedian:median(result.baseline),optimizedMedian:median(result.optimized)}));
  }
  assert.deepEqual(external,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
