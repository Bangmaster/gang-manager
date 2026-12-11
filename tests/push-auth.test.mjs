import test from "node:test";
import assert from "node:assert/strict";
import auth from "../server/pushAuth.cjs";
import {createPushHandler,uniqueTokens,messageOf} from "../server/pushHandler.cjs";
const env={ADMIN_PASSWORD:"fictional-owner-password",ZASTEPCA_PASSWORD:"fictional-deputy-password",PUSH_SESSION_SECRET:"test-only-signing-material-0123456789-abcdefgh"};
const now=Date.parse("2026-12-11T18:00:00Z");
const cookie=role=>auth.COOKIE+"="+auth.issueSession(env,role,now);
function setup(overrides={}){
 const calls={load:0,send:[],history:[]};
 const handler=createPushHandler({env,clock:()=>now,loadTokens:async()=>{calls.load++;return ["A","B","A",null];},sendBatch:async(batch,m)=>{calls.send.push([batch,m]);return {successCount:batch.length,failureCount:0};},saveHistory:async m=>calls.history.push(m),...overrides});
 async function request({method="POST",headers={},body={title:"Test",body:"Fikcyjne dane"}}={}){
  const result={headers:{}};const res={setHeader:(k,v)=>{result.headers[k]=v;},status(n){result.status=n;return this;},json(v){result.body=v;return this;}};
  await handler({method,headers:{origin:auth.ORIGIN,"content-type":"application/json",...headers},body},res);return result;
 }return {calls,request};
}
test("roles/passwords are validated on server; no member or inherited role",()=>{assert.equal(auth.checkStaff(env,"admin",env.ADMIN_PASSWORD),true);assert.equal(auth.checkStaff(env,"zastepca",env.ZASTEPCA_PASSWORD),true);assert.equal(auth.checkStaff(env,"zastepca",env.ADMIN_PASSWORD),false);assert.equal(auth.checkStaff(env,"constructor",env.ADMIN_PASSWORD),false);assert.equal(auth.issueSession(env,"czlonek",now),null);});
test("session signed with separate secret; tamper, expiry and rotation rejected",()=>{const token=auth.issueSession(env,"admin",now);assert.deepEqual(auth.verifySession(env,token,now),{role:"admin",expiresAt:now+auth.TTL*1000});assert.equal(auth.verifySession(env,token,now+auth.TTL*1000),null);assert.equal(auth.verifySession(env,token+"x",now),null);assert.equal(auth.verifySession({...env,ADMIN_PASSWORD:"rotated"},token,now),null);assert.equal(auth.verifySession({...env,PUSH_SESSION_SECRET:"rotated-test-signing-material-1234567890"},token,now),null);assert.equal(auth.verifySession(env,token,now-1000),null);});
test("cookie is scoped and secret configuration is fail closed",()=>{assert.match(auth.sessionCookie("test"),/Path=\/api\/send-notification; HttpOnly; Secure; SameSite=Strict; Max-Age=900/);assert.match(auth.sessionCookie(null),/Max-Age=0$/);assert.equal(auth.readCookie(cookie("admin")+"; "+cookie("admin")),null);assert.equal(auth.issueSession({...env,PUSH_SESSION_SECRET:"short"},"admin",now),null);});
test("unauthorized, cross-origin, wrong content type and invalid input never reach provider",async()=>{const {request,calls}=setup();assert.equal((await request()).status,401);assert.equal((await request({body:{title:"T",body:"B",adminKey:"legacy-test-key"}})).status,401);assert.equal((await request({headers:{cookie:cookie("admin"),origin:"https://unrelated.invalid"}})).status,403);assert.equal((await request({headers:{cookie:cookie("admin"),"content-type":"text/plain"}})).status,415);assert.equal((await request({headers:{cookie:cookie("admin")},body:{title:"",body:"x"}})).status,400);assert.equal((await request({headers:{cookie:cookie("admin")},body:{title:"t",body:"x",role:"admin"}})).status,400);assert.equal(calls.load,0);assert.deepEqual(calls.send,[]);});
test("missing secret fails before token reads; logout clears scoped cookie",async()=>{const {request,calls}=setup({env:{...env,PUSH_SESSION_SECRET:""}});assert.equal((await request({headers:{cookie:cookie("admin")}})).status,503);const r=await request({body:{action:"logout"}});assert.equal(r.status,200);assert.match(r.headers["Set-Cookie"],/Max-Age=0$/);assert.equal(calls.load,0);});
test("deduplicate recipients, report accepted count and server actor only",async()=>{const {request,calls}=setup();const r=await request({headers:{cookie:cookie("zastepca")}});assert.equal(r.status,200);assert.equal(r.body.sent,2);assert.equal(r.body.failed,0);assert.deepEqual(calls.send[0][0],["A","B"]);assert.equal(calls.history[0].actor,"zastepca");assert.equal(JSON.stringify(r.body).includes(env.PUSH_SESSION_SECRET),false);});
test("provider exception is ambiguous, not automatically retried; history failure distinguished",async()=>{let batches=0;const {request}=setup({loadTokens:async()=>Array.from({length:501},(_,i)=>"fake-"+i),sendBatch:async()=>{batches++;throw Error("synthetic private provider detail");},saveHistory:async()=>{throw Error("private history detail");}});const r=await request({headers:{cookie:cookie("admin")}});assert.equal(r.body.unknown,500);assert.equal(r.body.skipped,1);assert.equal(r.body.historySaved,false);assert.equal(batches,1);assert.doesNotMatch(JSON.stringify(r.body),/private/);});
test("history write failure after accepted send does not claim send failed",async()=>{const {request}=setup({saveHistory:async()=>{throw Error("offline");}});const r=await request({headers:{cookie:cookie("admin")}});assert.equal(r.body.sent,2);assert.equal(r.body.historySaved,false);assert.match(r.body.warning,/Nie ponawiaj/);});
test("validation and safe token parsing",()=>{assert.equal(messageOf({title:"a",body:"b".repeat(1001)}),null);assert.equal(messageOf({title:"a",body:"b",actor:"admin"}),null);assert.deepEqual(uniqueTokens(["A","A"," B ",false,null,""]),["A"]);});
test("token store error does not send and does not expose backend details",async()=>{const {request,calls}=setup({loadTokens:async()=>{throw Error("synthetic secret");}});const r=await request({headers:{cookie:cookie("admin")}});assert.equal(r.status,503);assert.doesNotMatch(JSON.stringify(r.body),/secret/);assert.deepEqual(calls.send,[]);});

test("real login endpoint issues scoped cookie but never returns legacy key; missing PUSH setup does not break login",async()=>{
 const {default:login}=await import("../api/admin-login.js");
 const values={...env,ADMIN_NOTIF_KEY:"test-only-legacy-key"};
 const previous=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 async function req(body,origin=auth.ORIGIN){
  const out={headers:{}};const res={setHeader:(k,v)=>out.headers[k]=v,status(n){out.status=n;return this;},json(v){out.body=v;return this;}};
  await login({method:"POST",headers:{origin},body},res);return out;
 }
 try{
  Object.assign(process.env,values);
  const a=await req({login:"admin",haslo:env.ADMIN_PASSWORD});assert.equal(a.status,200);assert.deepEqual(a.body,{ok:true,login:"admin",rola:"admin",pushSession:true});assert.match(a.headers["Set-Cookie"],/HttpOnly; Secure; SameSite=Strict/);
  const session=a.headers["Set-Cookie"].split(";")[0];assert.equal(auth.verifySession(env,auth.readCookie(session)).role,"admin");
  const z=await req({login:"zastepca",haslo:env.ZASTEPCA_PASSWORD});assert.equal(z.body.pushSession,true);
  const wrong=await req({login:"zastepca",haslo:env.ADMIN_PASSWORD});assert.equal(wrong.status,401);assert.equal(wrong.headers["Set-Cookie"],undefined);
  const foreign=await req({login:"admin",haslo:env.ADMIN_PASSWORD},"https://foreign.invalid");assert.equal(foreign.body.pushSession,false);assert.equal(foreign.headers["Set-Cookie"],undefined);
  delete process.env.PUSH_SESSION_SECRET;const noPush=await req({login:"admin",haslo:env.ADMIN_PASSWORD});assert.equal(noPush.status,200);assert.equal(noPush.body.pushSession,false);assert.match(noPush.headers["Set-Cookie"],/Max-Age=0$/);
 }finally{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
