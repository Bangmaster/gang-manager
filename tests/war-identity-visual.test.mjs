import test from "node:test";
import {createWarIdentityVisualResolver as baselineResolver} from "./war-identity-visual-baseline.mjs";
import assert from "node:assert/strict";
import {createWarIdentityVisualResolver,warIdentityVersion} from "../src/warIdentityVisual.mjs";
import {ASSET_KEYS,IDENTITY_FIELD} from "../src/familyIdentities.mjs";
const member=(i,name,revision=null)=>({id:9001+i,nazwa:name,[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(9001+i),assetKey:ASSET_KEYS[i],restoreRevision:revision}});
const row=(name,damage=100)=>({nazwa:name,obrazenia:damage,tarcze:2,bylNaWalce:true});
const battle=(id,rows)=>({id,nazwa:"Fixture "+id,data:"2026-12-01T18:00:00Z",gracze:rows,wygrana:true});
const proof=(w,g,memberId,revision=null)=>({version:1,approved:true,battleId:w.id,memberId:String(memberId),restoreRevision:revision,battleVersion:warIdentityVersion(w),rowVersion:warIdentityVersion(g)});
const setup=()=>{const a=row("Fixture A",200),b=row("Fixture B",100),w=battle("fixture-1",[a,b]),w2=battle("fixture-2",[row("Fixture A",300),row("Fixture B",150)]),data={czlonkowie:[member(0,"Fixture A"),member(1,"Fixture B")],walki:[w,w2]};return {data,w,w2,a,b,proofs:[proof(w,a,9001),proof(w,b,9002),proof(w2,w2.gracze[0],9001),proof(w2,w2.gracze[1],9002)]};};
const make=(s,ready=true)=>createWarIdentityVisualResolver({data:s.data,proofs:s.proofs,ready});
const season=(s,g={nazwa:"Fixture A",obrazeniaLacznie:500,uczestnictwa:2})=>make(s).season(g,s.data.walki);
test("explicit proof resolves row, unique MVP and complete season without changing raw data",()=>{const s=setup(),before=JSON.stringify(s),r=make(s),b=r.battle(s.w,s.data.walki);assert.match(b.row(s.a).emblem.src,/arczi\.webp$/);assert.match(b.winner.asset.src,/mvp\/arczi\.webp$/);assert.match(b.row(s.b).emblem.src,/b4stek\.webp$/);assert.match(season(s).emblem.src,/arczi\.webp$/);assert.equal(JSON.stringify(s),before);});
test("no proof, not ready, foreign source and fabricated memberId do not personalize",()=>{const s=setup();s.a.memberId=9001;assert.equal(make({...s,proofs:[]}).battle(s.w,s.data.walki),null);assert.equal(make(s,false).battle(s.w,s.data.walki),null);assert.equal(make(s).battle(s.w,[...s.data.walki]),null);assert.equal(make(s).battle(s.w,s.data.walki),null);});
test("changed battle or row invalidates exact proof, including attendance and merges",()=>{for(const mutate of [s=>s.w.gracze[0].obrazenia++,s=>s.w.gracze[0].bylNaWalce=false,s=>s.w.nazwa="changed",s=>s.w.gracze[0].nazwa="Fixture B",s=>s.w.gracze.push(row("Fixture A"))]){const s=setup();mutate(s);assert.equal(make(s).battle(s.w,s.data.walki),null);assert.equal(season(s),null);}});
test("rename, rejoin, wrong ID, removal and duplicate roster fail closed",()=>{for(const mutate of [s=>s.data.czlonkowie[0].nazwa="New Name",s=>s.data.czlonkowie[0]=member(2,"Fixture A"),s=>s.data.czlonkowie.shift(),s=>s.data.czlonkowie.push(member(2,"fixture a")),s=>s.data.czlonkowie.push({...member(2,"Other"),id:9001})]){const s=setup();mutate(s);assert.equal(make(s).battle(s.w,s.data.walki)?.row(s.a)??null,null);assert.equal(season(s),null);}const s=setup();s.proofs[0].memberId="9002";assert.equal(make(s).battle(s.w,s.data.walki),null);});
test("restore and stale epoch fail; explicitly new reviewed proof and binding may resolve",()=>{const s=setup();s.data.eventImportRestoreRevision="fresh";assert.equal(make(s).battle(s.w,s.data.walki),null);s.data.czlonkowie=[member(0,"Fixture A","fresh"),member(1,"Fixture B","fresh")];assert.equal(make(s).battle(s.w,s.data.walki),null);s.proofs=[proof(s.w,s.a,9001,"fresh")];assert.ok(make(s).battle(s.w,s.data.walki).winner);s.data.eventImportRestoreRevision=null;assert.equal(make(s).battle(s.w,s.data.walki),null);});
test("duplicate proofs, duplicate battle IDs and ambiguous names block affected art",()=>{let s=setup();s.proofs.push({...s.proofs[0]});assert.equal(make(s).battle(s.w,s.data.walki).row(s.a),null);assert.equal(season(s),null);s=setup();s.data.walki.push({...s.w});assert.equal(make(s).battle(s.w,s.data.walki),null);s=setup();s.w.gracze.push(row("fixture a"));s.proofs=[proof(s.w,s.a,9001)];assert.equal(make(s).battle(s.w,s.data.walki),null);});
test("conflicting OCR/alias or mismatched row memberId cannot be approved implicitly",()=>{for(const fields of [{konfliktOdczytu:true},{sugestiaNicku:"Other"},{duplikatOdczytu:true},{memberId:9002}]){const s=setup();Object.assign(s.a,fields);s.proofs=[proof(s.w,s.a,9001)];assert.equal(make(s).battle(s.w,s.data.walki),null);}});
test("ties, zero damage and unverified leader do not choose a different MVP",()=>{for(const [a,b] of [[100,100],[0,0],[100,200]]){const s=setup();s.a.obrazenia=a;s.b.obrazenia=b;s.proofs=[proof(s.w,s.a,9001)];assert.equal(make(s).battle(s.w,s.data.walki).winner,null);}});
test("partial season, incorrect totals/count or alias variant stay neutral",()=>{const s=setup();assert.equal(season(s,{nazwa:"Fixture A",obrazeniaLacznie:501,uczestnictwa:2}),null);assert.equal(season(s,{nazwa:"Fixture A",obrazeniaLacznie:500,uczestnictwa:1}),null);s.proofs.pop();assert.ok(season(s));s.proofs.pop();assert.equal(season(s),null);});
test("version token stable across object ordering, rejects malformed or cyclic values",()=>{assert.equal(warIdentityVersion({b:1,a:[2]}),warIdentityVersion({a:[2],b:1}));assert.notEqual(warIdentityVersion({a:[2,1]}),warIdentityVersion({a:[1,2]}));assert.equal(warIdentityVersion({a:undefined}),null);const c={};c.c=c;assert.equal(warIdentityVersion(c),null);});

test("batch: exact equivalence with pinned old adapter, including invalid data and post-creation mutations",()=>{
 const groups=[{nazwa:"Fixture A",obrazeniaLacznie:500,uczestnictwa:2},{nazwa:"Fixture B",obrazeniaLacznie:250,uczestnictwa:2},{nazwa:"fixture a",obrazeniaLacznie:500,uczestnictwa:2},{nazwa:"Fixture A",obrazeniaLacznie:501,uczestnictwa:2},{nazwa:"Fixture A",obrazeniaLacznie:500,uczestnictwa:1},null];
 const changes=[()=>{},s=>s.proofs.pop(),s=>s.proofs.push({...s.proofs[0]}),s=>s.w.gracze[0].nazwa="fixture a",s=>s.w.gracze[0].obrazenia++,s=>s.w.gracze[0].bylNaWalce=false,s=>s.w.gracze.push(row("fixture a")),s=>s.w.gracze.push(row("Unrelated",-1)),s=>s.w.nazwa="changed",s=>s.data.czlonkowie[0]=member(2,"Fixture A"),s=>s.data.eventImportRestoreRevision="fresh",s=>s.data.walki.push({...s.w}),s=>s.proofs[0].memberId="9002",s=>s.proofs[0].approved=false,s=>s.w.gracze[0].sugestiaNicku="Other"];
 for(const change of changes){
  const s=setup();change(s);
  for(const ready of [true,false]){
   const args={data:s.data,proofs:s.proofs,ready},a=createWarIdentityVisualResolver(args),b=baselineResolver(args),before=JSON.stringify(s);
   assert.deepEqual(a.seasonMany(groups,s.data.walki),groups.map(g=>b.season(g,s.data.walki)));
   assert.deepEqual(a.seasonMany(groups,[...s.data.walki]),groups.map(()=>null));
   assert.equal(JSON.stringify(s),before);
  }
 }
 for(const change of changes.slice(3,9)){
  const s=setup(),args={data:s.data,proofs:s.proofs,ready:true},a=createWarIdentityVisualResolver(args),b=baselineResolver(args);
  assert.deepEqual(a.seasonMany(groups,s.data.walki),groups.map(g=>b.season(g,s.data.walki)));
  change(s);
  assert.deepEqual(a.seasonMany(groups,s.data.walki),groups.map(g=>b.season(g,s.data.walki)));
 }
});
test("batch: no persistent positive cache, malformed unrelated row blocks everyone",()=>{
 const s=setup(),r=make(s),groups=[{nazwa:"Fixture A",obrazeniaLacznie:500,uczestnictwa:2},{nazwa:"Fixture B",obrazeniaLacznie:250,uczestnictwa:2}];
 assert.ok(r.seasonMany(groups,s.data.walki).every(Boolean));
 s.w.gracze.push(row("Unrelated",-1));
 assert.deepEqual(r.seasonMany(groups,s.data.walki),[null,null]);
 assert.deepEqual(r.seasonMany(groups,[...s.data.walki]),[null,null]);
});
