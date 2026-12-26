import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const loginPath=fileURLToPath(new URL('../api/admin-login.js',import.meta.url));
const archivePath=fileURLToPath(new URL('../api/exchange-intelligence.js',import.meta.url));
// Approximate Vercel's require(ESM)-disabled runtime using real entrypoints,
// no project credentials, no network and an intentionally invalid DB credential.
const env={
 PATH:process.env.PATH||'',SystemRoot:process.env.SystemRoot||'',
 ADMIN_PASSWORD:'synthetic-admin',ZASTEPCA_PASSWORD:'synthetic-deputy',
 ADMIN_NOTIF_KEY:'synthetic-notification',VERCEL_ENV:'production',
 EXCHANGE_INTELLIGENCE_ENABLED:'1',EXCHANGE_INTELLIGENCE_SECRET:'a'.repeat(64),
 FIREBASE_SERVICE_ACCOUNT:'synthetic-invalid-json'
};
const harness=String.raw`
const assert=require('node:assert/strict');
const login=require(process.argv[1]),archive=require(process.argv[2]);
const origin='https://gang-manager-beta.vercel.app';
const call=async(handler,req)=>{
 const headers={};
 const res={
  code:200,body:null,setHeader(k,v){headers[k.toLowerCase()]=v;},
  status(code){this.code=code;return this;},
  json(body){this.body=body;return this;}
 };
 await handler(req,res);
 return {code:res.code,body:res.body,headers};
};
const post=(body,headers={})=>({method:'POST',headers:{origin,'content-type':'application/json',...headers},body});
const signIn=(role,password)=>call(login,post({login:role,haslo:password}));
const cookieFrom=r=>r.headers['set-cookie']?.split(';')[0];
`;
function run(body,{overrides={},paths=[loginPath,archivePath]}={}){
 const child=spawnSync(process.execPath,['--no-experimental-require-module','-e',harness+'\n(async()=>{\n'+body+'\n})().catch(error=>{console.error(error);process.exitCode=1;});',...paths],{
  env:{...env,...overrides},encoding:'utf8',timeout:15000
 });
 assert.equal(child.error,undefined);
 assert.equal(child.status,0,child.stderr||child.stdout);
}

test('Vercel CJS runtime loads both actual handlers; GET rejected without credentials',()=>run(
 'const a=await call(login,{method:"GET",headers:{}});assert.equal(a.code,405);assert.equal(a.headers["cache-control"],"no-store");const b=await call(archive,{method:"GET",headers:{}});assert.equal(b.code,403);assert.equal(b.headers["cache-control"],"no-store");'
));
test('preview never activates archive even with synthetic flag and signing key',()=>run(
 'const r=await call(archive,post({action:"list"}));assert.equal(r.code,503);assert.deepEqual(r.body,{ok:false});',
 {overrides:{VERCEL_ENV:'preview'}}
));
test('production archive rejects missing session, bad origin and content type before DB access',()=>run(
 'assert.equal((await call(archive,post({action:"list"}))).code,401);assert.equal((await call(archive,post({action:"list"},{origin:"https://invalid.example"}))).code,403);assert.equal((await call(archive,post({action:"list"},{"content-type":"text/plain"}))).code,415);'
));
test('synthetic admin and deputy retain login result and receive valid server sessions',()=>run(
 'const {readAnalyticsSession}=await import(require("node:url").pathToFileURL(require("node:path").join(require("node:path").dirname(process.argv[1]),"../server/exchangeIntelligenceSession.mjs")).href);for(const [role,pw] of [["admin","synthetic-admin"],["zastepca","synthetic-deputy"]]){const r=await signIn(role,pw);assert.equal(r.code,200);assert.deepEqual(r.body,{ok:true,login:role,rola:role,adminKey:"synthetic-notification"});assert.equal(readAnalyticsSession(cookieFrom(r),process.env.EXCHANGE_INTELLIGENCE_SECRET),role);assert.match(r.headers["set-cookie"],/Secure; HttpOnly; SameSite=Strict/);}'
));
test('disabled analytics does not affect login; bad password cannot create session',()=>run(
 'const r=await signIn("admin","synthetic-admin");assert.equal(r.code,200);assert.equal(cookieFrom(r),undefined);const bad=await signIn("admin","wrong");assert.equal(bad.code,401);assert.equal(cookieFrom(bad),undefined);',
 {overrides:{EXCHANGE_INTELLIGENCE_ENABLED:'0'}}
));
test('missing ESM dependency never breaks existing login and archive fails closed',()=>{
 const dir=mkdtempSync(join(tmpdir(),'family-runtime-missing-'));
 try{
  const paths=[join(dir,'admin-login.cjs'),join(dir,'exchange-intelligence.cjs')];
  copyFileSync(loginPath,paths[0]);copyFileSync(archivePath,paths[1]);
  run('const r=await signIn("admin","synthetic-admin");assert.equal(r.code,200);assert.equal(cookieFrom(r),undefined);const a=await call(archive,post({action:"list"}));assert.equal(a.code,503);assert.deepEqual(a.body,{ok:false});assert.equal(a.headers["cache-control"],"no-store");',{paths});
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('synthetic authorized archive with invalid credentials returns controlled 503 without DB access',()=>run(
 'const r=await signIn("admin","synthetic-admin");assert.equal(r.code,200);assert.ok(cookieFrom(r));const a=await call(archive,post({action:"list"},{cookie:cookieFrom(r)}));assert.equal(a.code,503);assert.deepEqual(a.body,{ok:false});'
));
