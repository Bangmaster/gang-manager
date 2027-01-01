import test from "node:test";
import assert from "node:assert/strict";
import {identityFeatureMode,identityWriterTarget} from "../src/identityWriteAdapter.mjs";
import {prepareIdentityAssignment,planIdentityAssignment,prepareIdentityRestoreReview,planIdentityRestoreReview} from "../src/identityManagement.mjs";
import {ADDED_KEYS,ADDED_ROOT,ASSET_KEYS,ASSET_ROOT,BASE_KEYS,EMBLEM_ROOT,IDENTITY_FIELD,createFamilyIdentityResolver,createFamilyIdentitySnapshotResolver} from "../src/familyIdentities.mjs";
const binding=(id,key,rev=null)=>({version:1,memberId:String(id),assetKey:key,restoreRevision:rev,approved:true});
const person=(id,name,key,rev=null)=>({id,nazwa:name,...(key?{[IDENTITY_FIELD]:binding(id,key,rev)}:{})});
const resolver=(members,extra={})=>createFamilyIdentityResolver({members,ready:true,restoreRevision:null,...extra});
const a=()=>person(100001,"Test A","arczi");
const b=()=>person(100002,"Test B","bubu");
test("22 complete catalogs, unique versioned paths and dimensions",()=>{
  assert.equal(BASE_KEYS.length,19);assert.deepEqual([...ADDED_KEYS],["martur","patros","czubak"]);
  assert.deepEqual([...ASSET_KEYS],[...BASE_KEYS,"martur","patros","czubak"]);assert.equal(new Set(ASSET_KEYS).size,22);
  assert.equal(ADDED_ROOT,"/static/family-identities/v3");
  assert.equal(ASSET_ROOT,"/static/family-identities/v1");
  assert.equal(EMBLEM_ROOT,"/static/family-identities/v2");
  const roster=ASSET_KEYS.map((key,i)=>person(100000+i,"Fixture "+i,key));
  const paths=new Set();
  for (const member of roster) {
    const art=resolver([member])(member.id),key=member[IDENTITY_FIELD].assetKey;
    assert.ok(art);
    for(const [kind,folder,w,h] of [["emblem","emblematy",128,128],["portrait","portrety",768,1024],["mvp","mvp",1280,720]]) {
      assert.deepEqual(art[kind],{src:(ADDED_KEYS.includes(key)?ADDED_ROOT:kind==="emblem"?EMBLEM_ROOT:ASSET_ROOT)+"/"+folder+"/"+key+".webp",width:w,height:h});
      paths.add(art[kind].src);
    }
  }
  assert.equal(paths.size,66);
});
test("rename preserves identity, not dependent on nickname",()=>assert.deepEqual(resolver([{...a(),nazwa:"New"}])(100001),resolver([a()])(100001)));
test("reorder and event circle copies preserve identity",()=>assert.deepEqual(resolver([{...b(),krag:2},{...a(),krag:6}])(100001),resolver([a(),b()])(100001)));
test("same nick with fresh ID does not inherit",()=>assert.equal(resolver([person(999999,"Test A")])(999999),null));
test("copied binding on a replacement fails",()=>assert.equal(resolver([{...a(),id:999999}])(999999),null));
test("removed member unavailable",()=>assert.equal(resolver([b()])(100001),null));
test("no nickname or asset key fallback",()=>{const r=resolver([a()]);for(const k of ["Test A","arczi","ARCZI",undefined,null])assert.equal(r(k),null);});
test("no binding / unknown key / prototype / traversal",()=>{for(const k of [undefined,"unknown","__proto__","constructor","../arczi","https://example.com/a"])assert.equal(resolver([person(1,"Test",k)])(1),null);});
test("canonical numeric and string IDs are equivalent",()=>assert.deepEqual(resolver([a()])("100001"),resolver([a()])(100001)));
test("duplicate IDs including numeric/string fail entire roster",()=>{for(const dup of [a(),{...b(),id:"100001"}])assert.equal(resolver([a(),dup])(100001),null);});
test("duplicate asset claims fail both, unrelated still valid",()=>{const r=resolver([a(),person(2,"Other","arczi"),b()]);assert.equal(r(100001),null);assert.equal(r(2),null);assert.ok(r(100002));});
test("even malformed competing claim is ambiguous",()=>assert.equal(resolver([a(),{...b(),[IDENTITY_FIELD]:{assetKey:"arczi"}}])(100001),null));
test("unapproved, malformed or extended binding is rejected",()=>{
 for(const patch of [{approved:false},{version:2},{memberId:100001},{memberId:"bad"},{restoreRevision:undefined},{extra:true}]){const m=a();Object.assign(m[IDENTITY_FIELD],patch);assert.equal(resolver([m])(100001),null);}
});
test("restoring invalidates old binding even with same ID/name",()=>{assert.equal(resolver([a()],{restoreRevision:"newEpoch"})(100001),null);assert.ok(resolver([person(100001,"Test A","arczi","newEpoch")],{restoreRevision:"newEpoch"})(100001));});
test("missing or malformed restore revision fails closed",()=>{for(const rev of [undefined,"",0,"bad epoch",{}])assert.equal(resolver([a()],{restoreRevision:rev})(100001),null);});
test("unverified roster and placeholder roster fail closed",()=>{assert.equal(resolver([a()],{ready:false})(100001),null);assert.equal(resolver([a(),person(2,"Osoba 2")])(100001),null);assert.equal(createFamilyIdentityResolver({members:[a()],restoreRevision:null})(100001),null);});
test("invalid roster IDs, oversized and missing roster fail closed",()=>{for(const bad of [null,undefined,{},[],[a(),person(0,"Test")],[a(),person(" 4","Test")],[a(),person(NaN,"Test")],Array.from({length:21},(_,i)=>person(i+1,"Fixture "+i))])assert.equal(resolver(bad)(100001),null);});
test("immutable output, no mutation of the roster, snapshot resolver",()=>{const m=a(),before=JSON.stringify(m),r=resolver([m]),art=r(100001);assert.ok(Object.isFrozen(art)&&Object.isFrozen(art.emblem));assert.equal(JSON.stringify(m),before);m[IDENTITY_FIELD].assetKey="bubu";assert.equal(r(100001).emblem.src,EMBLEM_ROOT+"/emblematy/arczi.webp");});

test("snapshot adapter accepts only a verified roster and explicit pre-restore absence",()=>{
 const data={czlonkowie:[a()]};assert.ok(createFamilyIdentitySnapshotResolver(data,true)(100001));
 for(const ready of [false,undefined,1,"true"])assert.equal(createFamilyIdentitySnapshotResolver(data,ready)(100001),null);
 for(const bad of [null,{},[],{czlonkowie:null}])assert.equal(createFamilyIdentitySnapshotResolver(bad,true)(100001),null);
});
test("snapshot adapter invalidates stale and malformed restore epochs",()=>{
 for(const revision of ["newEpoch",null,undefined,"",0,{}])assert.equal(createFamilyIdentitySnapshotResolver({czlonkowie:[a()],eventImportRestoreRevision:revision},true)(100001),null);
 assert.ok(createFamilyIdentitySnapshotResolver({czlonkowie:[person(100001,"Fixture","arczi","newEpoch")],eventImportRestoreRevision:"newEpoch"},true)(100001));
});

test("control characters cannot appear inside otherwise valid member IDs",()=>{
 for(const c of [0,1,9,10,31,127]){const value="a"+String.fromCharCode(c)+"b";assert.equal(resolver([person(value,"Fixture","arczi")])(value),null);}
 assert.ok(resolver([person("id-A_123","Fixture","arczi")])("id-A_123"));
});

const managementData=()=>({czlonkowie:[a(),b(),person(100003,"Fixture C")],walki:[],unrelated:{keep:true}});
const managementRequest=(d,memberId,assetKey)=>({key:prepareIdentityAssignment(d,true,"admin").key,memberId,assetKey,confirmed:true});
const ownerContext={role:"admin",ready:true};
test("IDENTITIES management explicit assign, replace and remove, immutable input",()=>{
 const d=managementData(),original=structuredClone(d);
 const assigned=planIdentityAssignment(d,managementRequest(d,"100003","joker"),ownerContext).data;
 assert.deepEqual(d,original);assert.equal(assigned.czlonkowie[2][IDENTITY_FIELD].assetKey,"joker");
 assert.deepEqual(assigned.unrelated,d.unrelated);assert.deepEqual(assigned.walki,d.walki);
 const replaced=planIdentityAssignment(assigned,managementRequest(assigned,"100003","kasia"),ownerContext).data;
 assert.equal(replaced.czlonkowie[2][IDENTITY_FIELD].assetKey,"kasia");
 const removed=planIdentityAssignment(replaced,managementRequest(replaced,"100003",null),ownerContext).data;
 assert.equal(removed.czlonkowie[2][IDENTITY_FIELD],undefined);assert.deepEqual(removed,d);
});
test("IDENTITIES management denies nonowner, unready, unconfirmed and stale requests",()=>{
 const d=managementData(),req=managementRequest(d,"100003","joker");
 for(const role of ["zastepca","czlonek",undefined]){assert.equal(prepareIdentityAssignment(d,true,role),null);assert.throws(()=>planIdentityAssignment(d,req,{role,ready:true}));}
 assert.throws(()=>planIdentityAssignment(d,req,{role:"admin",ready:false}));
 assert.throws(()=>planIdentityAssignment(d,{...req,confirmed:false},ownerContext));
 for(const next of [{...d,czlonkowie:d.czlonkowie.map((m,i)=>i?m:{...m,nazwa:"Changed"})},{...d,eventImportRestoreRevision:"newEpoch"},{...d,eventMembershipV1:{revision:"new"}}])assert.throws(()=>planIdentityAssignment(next,req,ownerContext));
});
test("IDENTITIES management blocks duplicate or malformed competing claims, never maps nick",()=>{
 const d=managementData();assert.throws(()=>planIdentityAssignment(d,managementRequest(d,"100003","arczi"),ownerContext));
 const bad={...d,czlonkowie:[{...a(),[IDENTITY_FIELD]:{assetKey:"joker"}},b(),d.czlonkowie[2]]};
 assert.throws(()=>planIdentityAssignment(bad,managementRequest(bad,"100003","joker"),ownerContext));
 for(const key of ["unknown","../joker","__proto__"])assert.throws(()=>planIdentityAssignment(d,managementRequest(d,"100003",key),ownerContext));
 const renamed={...d,czlonkowie:d.czlonkowie.map((m,i)=>i===2?{...m,nazwa:"Joker"}:m)};
 assert.equal(prepareIdentityAssignment(renamed,true,"admin").members[2].currentKey,null);
});
test("IDENTITIES management rejects ambiguous roster and uses current restore epoch",()=>{
 const d=managementData();
 for(const members of [[a(),{...b(),id:a().id}],[a(),{...b(),nazwa:a().nazwa}],[a(),person(2,"Osoba 2")]])assert.equal(prepareIdentityAssignment({...d,czlonkowie:members},true,"admin"),null);
 const restored={...d,eventImportRestoreRevision:"fresh",czlonkowie:[person(1,"New")]};
 const n=planIdentityAssignment(restored,managementRequest(restored,"1","arczi"),ownerContext).data;
 assert.equal(n.czlonkowie[0][IDENTITY_FIELD].restoreRevision,"fresh");
 assert.ok(createFamilyIdentitySnapshotResolver(n,true)(1));
});
test("IDENTITIES management clears only the changed member's prior proof; reassign cannot revive it",()=>{
 const d=managementData(),w={id:"war",gracze:[{nazwa:"Test A",obrazenia:1,tarcze:0},{nazwa:"Test B",obrazenia:2,tarcze:0}]};
 d.walki=[w];d.warIdentityV1={version:1,restoreRevision:null,entries:[{battleId:"war",battleHash:"a".repeat(64),rows:[{memberId:"100001",rowHash:"b".repeat(64)},{memberId:"100002",rowHash:"c".repeat(64)}]}]};
 const n=planIdentityAssignment(d,managementRequest(d,"100001","joker"),ownerContext).data;
 assert.deepEqual(n.warIdentityV1.entries[0].rows,[d.warIdentityV1.entries[0].rows[1]]);
 const restored=planIdentityAssignment(n,managementRequest(n,"100001","arczi"),ownerContext).data;
 assert.deepEqual(restored.warIdentityV1,n.warIdentityV1);
 assert.equal(planIdentityAssignment(d,managementRequest(d,"100001","arczi"),ownerContext).status,"bez_zmian");
});

const recoveryData=()=>({czlonkowie:[person(100001,"Test A"),person(100002,"Test B"),person(100003,"Fixture C")],walki:[],eventImportRestoreRevision:"newEpoch",unrelated:{keep:true}});
test("IDENTITIES restore review requires explicit owner selection and never restores history",()=>{
 const d=recoveryData(),backup={main:{...managementData(),warIdentityV1:{version:1,restoreRevision:null,entries:[]}}},original=structuredClone(d);
 const review=prepareIdentityRestoreReview(d,backup,true,"admin");
 assert.deepEqual(review.candidates.map(c=>[c.memberId,c.assetKey]),[["100001","arczi"],["100002","bubu"]]);
 const req={key:review.key,memberIds:["100001","100002"],confirmed:true};
 for(const request of [{...req,confirmed:false},{...req,memberIds:[]},{...req,memberIds:["100001","100001"]},{...req,memberIds:["100003"]}])assert.throws(()=>planIdentityRestoreReview(d,backup,request,ownerContext));
 for(const role of ["zastepca","czlonek"])assert.throws(()=>planIdentityRestoreReview(d,backup,req,{role,ready:true}));
 const n=planIdentityRestoreReview(d,backup,req,ownerContext).data;
 assert.deepEqual(d,original);assert.equal(n.czlonkowie[0][IDENTITY_FIELD].restoreRevision,"newEpoch");assert.ok(createFamilyIdentitySnapshotResolver(n,true)(100002));
 assert.equal(n.warIdentityV1,undefined);assert.deepEqual(n.walki,d.walki);assert.deepEqual(n.unrelated,d.unrelated);
});
test("IDENTITIES restore suggestions skip renamed/rejoined, occupied and malformed claims",()=>{
 const d=recoveryData(),backup={dane:managementData()};
 const changed={...d,czlonkowie:[person(999999,"Test A"),person(100002,"Renamed"),person(100003,"Fixture C")]};
 assert.deepEqual(prepareIdentityRestoreReview(changed,backup,true,"admin").candidates,[]);
 const occupied={...d,czlonkowie:[d.czlonkowie[0],d.czlonkowie[1],person(100003,"Fixture C","arczi","newEpoch")]};
 assert.deepEqual(prepareIdentityRestoreReview(occupied,backup,true,"admin").candidates.map(c=>c.assetKey),["bubu"]);
 const invalid={main:{...backup.dane,czlonkowie:[a(),{...b(),[IDENTITY_FIELD]:binding(100002,"arczi")}]}};
 assert.deepEqual(prepareIdentityRestoreReview(d,invalid,true,"admin").candidates,[]);
 assert.equal(prepareIdentityRestoreReview({...d,eventImportRestoreRevision:undefined},backup,true,"admin"),null);
 assert.equal(prepareIdentityRestoreReview(backup.dane,backup,true,"admin"),null);
});
test("IDENTITIES restore review rejects stale source, roster, epoch, readiness and replay",()=>{
 const d=recoveryData(),backup={main:managementData()},review=prepareIdentityRestoreReview(d,backup,true,"admin"),req={key:review.key,memberIds:["100001"],confirmed:true};
 assert.throws(()=>planIdentityRestoreReview({...d,eventImportRestoreRevision:"other"},backup,req,ownerContext));
 assert.throws(()=>planIdentityRestoreReview(d,{main:{...backup.main,czlonkowie:[person(100001,"Test A","joker"),b(),backup.main.czlonkowie[2]]}},req,ownerContext));
 assert.throws(()=>planIdentityRestoreReview(d,backup,req,{role:"admin",ready:false}));
 const n=planIdentityRestoreReview(d,backup,req,ownerContext).data;
 assert.throws(()=>planIdentityRestoreReview(n,backup,req,ownerContext));
 assert.deepEqual(prepareIdentityRestoreReview(n,backup,true,"admin").candidates.map(c=>c.memberId),["100002"]);
});

// Release preparation only: no production SDK, target access or flag activation.
test("IDENTITIES explicit release opt-in stays off by default and separate from emulator",()=>{
 const configured="fixture-configured-project",demo="demo-family-scanner";
 assert.equal(identityFeatureMode(false,false,true),"off");
 assert.equal(identityWriterTarget("off",configured,configured),false);
 assert.equal(identityFeatureMode(true,false,true),"emulator");
 assert.equal(identityFeatureMode(true,false,false),"emulator");
 assert.equal(identityWriterTarget("emulator",demo,configured),true);
 assert.equal(identityWriterTarget("emulator",configured,configured),false);
 assert.throws(()=>identityFeatureMode(true,true,true));
 assert.throws(()=>identityFeatureMode(false,true,false));
 assert.equal(identityFeatureMode(false,true,true),"release");
 assert.equal(identityWriterTarget("release",configured,configured),true);
 assert.equal(identityWriterTarget("release",demo,demo),false);
 assert.equal(identityWriterTarget("release","different-project",configured),false);
 assert.equal(identityWriterTarget("release",undefined,undefined),false);
});
