import assert from "node:assert/strict";
import {readFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
import manifest from "../scripts/family-tester-config.cjs";
export async function monitorNetwork(page){
 const network=[];
 page.on("request",r=>{if(/^https?:/i.test(r.url()))network.push(r.url());});
 await page.route(/^https?:/i,route=>route.abort());
 return network;
}
export function assertNoNetwork(network){assert.deepEqual(network,[]);}
export async function testOffline(name,scenario){
 const profile=manifest.profiles[name],filename=resolve(profile.output,profile.filename);
 const html=await readFile(filename,"utf8"),head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
 assert.ok(html.includes('name="family-candidate" content="'+manifest.candidate+'"'));
 assert.ok(html.includes('name="family-tester" content="'+head+'"'));
 assert.match(html,/connect-src 'none'/);
 const code=html.match(/<script>([\s\S]*)<\/script>/)?.[1];assert.ok(code);
 assert.ok(html.includes("sha256-"+createHash("sha256").update(code).digest("base64")));
 assert.doesNotMatch(html,/<script[^>]+src=|firebaseapp\.com|firestore\.googleapis\.com|firebaseio\.com|gang-wymiana|\/api\/gemini|\/api\/send-notification/);
 await mkdir("test-results",{recursive:true});
 const browser=await chromium.launch(process.env.FAMILY_CHROMIUM?{executablePath:process.env.FAMILY_CHROMIUM}:{});
 try{for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  const errors=[];
  try{
   page.on("pageerror",e=>errors.push(e.message));
   const network=await monitorNetwork(page);
   await page.addInitScript(()=>{window.__familyCspViolations=[];document.addEventListener("securitypolicyviolation",e=>window.__familyCspViolations.push(e.violatedDirective));});
   page.on("dialog",d=>d.accept());
   await page.goto(pathToFileURL(filename).href);
   await scenario(page,width,manifest.candidate);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   assertNoNetwork(network);assert.deepEqual(errors,[]);
   assert.deepEqual(await page.evaluate(()=>window.__familyCspViolations),[]);
  }finally{await page.close();}
 }}finally{await browser.close();}
}
