import test from "node:test";
import assert from "node:assert/strict";
import {labData,labBattle,approved,historicallyApproved} from "./war-identity-lab-fixture.mjs";
import {prepareWarIdentityReview,prepareLabHistoricalReview,confirmWarIdentityReview,identityDigest,readLabIdentityVisual,planLabAppend,planLabHistoricalReview,planLabEdit,planLabAttendance,planLabRoster,planLabRestore,planLabReset,WAR_IDENTITY_FIELD,labDocumentBytes,identityMetadataBytes,assertIdentityBudget,newBattleIdentityRosterKey,newBattleIdentityRow,markVerifiedIdentityOverlaps,prepareAutomaticWarIdentityReview,automaticWarIdentityConfirmation} from "../src/warIdentityLab.mjs";
const apply=(d,p)=>({...d,...p.fields});
const visual=async d=>{const v=await readLabIdentityVisual(d,true,true);return v.battle(d.walki[0],d.walki);};
const seeded=async()=>{const d=labData(),w=labBattle(d);return apply(d,await planLabAppend(d,w,{},approved(d,w)));};
test("LAB review requires explicit selection and excludes unresolved OCR/conflicting ID",()=>{const d=labData(),w=labBattle(d);w.gracze[1].sugestiaNicku="Maybe";w.gracze[2].memberId=123;const r=prepareWarIdentityReview(d,w,true);assert.equal(r.rows.filter(x=>x.memberId).length,1);assert.equal(confirmWarIdentityReview(r,["900001"],false),null);assert.equal(confirmWarIdentityReview(r,["900002"],true),null);assert.ok(confirmWarIdentityReview(r,["900001"],true));assert.equal(prepareWarIdentityReview(d,w,false),null);});
test("LAB draft, roster change, restore and rejoin reject old approval",async()=>{const d=labData(),w=labBattle(d),a=approved(d,w);for(const n of [{...w,nazwa:"other"},{...w,gracze:w.gracze.map((g,i)=>i?g:{...g,obrazenia:123})}])await assert.rejects(planLabAppend(d,n,{},a));for(const n of [{...d,czlonkowie:d.czlonkowie.map((m,i)=>i?m:{...m,id:123})},{...d,eventImportRestoreRevision:"new"}])await assert.rejects(planLabAppend(n,w,{},a));});
test("LAB compact proofs produce MVP only with trusted lab source; ordinary save stays neutral",async()=>{const d=labData(),w=labBattle(d);const next=apply(d,await planLabAppend(d,w,{},approved(d,w,["900001"])));assert.equal(next[WAR_IDENTITY_FIELD].entries[0].battleHash.length,64);assert.equal(next[WAR_IDENTITY_FIELD].entries[0].rows.length,1);assert.ok((await visual(next)).winner);assert.equal((await readLabIdentityVisual(next,true,false)).battle(w,next.walki),null);assert.equal(await visual(apply(d,await planLabAppend(d,w))),null);assert.equal(await identityDigest({a:1,b:2}),await identityDigest({b:2,a:1}));});
test("LAB retry idempotent and existing ordinary save cannot be silently upgraded",async()=>{const d=labData(),w=labBattle(d),a=approved(d,w);const n=apply(d,await planLabAppend(d,w,{},a));assert.equal((await planLabAppend(n,w,{},a)).status,"bez_zmian");await assert.rejects(planLabAppend(n,{...w,nazwa:"other"}));const legacy=apply(d,await planLabAppend(d,w));await assert.rejects(planLabAppend(legacy,w,{},a));assert.ok(await visual(apply(legacy,await planLabHistoricalReview(legacy,w,historicallyApproved(legacy,w)))));});
test("LAB attendance and important flag preserve only prior verified proofs",async()=>{let d=await seeded(),w=d.walki[0],p={walkaId:w.id,graczNazwa:w.gracze[0].nazwa,dataWalki:w.data,expected:null,value:true};d=apply(d,await planLabAttendance(d,[p]));assert.ok((await visual(d)).winner);d=apply(d,await planLabEdit(d,d.walki,[{...d.walki[0],wazna:true}]));assert.ok((await visual(d)).winner);const n={...d,walki:[{...d.walki[0],gracze:d.walki[0].gracze.map((g,i)=>i?g:{...g,obrazenia:9999})}]};assert.equal(await visual(n),null);const edited=apply(n,await planLabAttendance(n,[{...p,expected:true,value:false}]));assert.equal(await visual(edited),null);});
test("LAB result or level edit invalidates, delete/undo cannot resurrect",async()=>{const d=await seeded(),w=d.walki[0];for(const g of [{...w.gracze[0],obrazenia:42},{...w.gracze[0],poziom:999}]){const n=apply(d,await planLabEdit(d,d.walki,[{...w,gracze:[g,...w.gracze.slice(1)]}]));assert.equal(await visual(n),null);}let n=apply(d,await planLabEdit(d,d.walki,[]));n=apply(n,await planLabEdit(n,[],[w]));assert.equal(await visual(n),null);});
test("LAB roster edits, restore and season clear; circle edits preserve",async()=>{const d=await seeded();let n=apply(d,planLabRoster(d,d.czlonkowie.map(m=>({...m,krag:2})).reverse()));assert.ok((await visual(n)).winner);n=apply(n,planLabRoster(n,n.czlonkowie.map(m=>m.id===900001?{...m,nazwa:"New"}:m)));n=apply(n,planLabRoster(n,d.czlonkowie));assert.equal(await visual(n),null);assert.equal(await visual(planLabRestore(d,d,"fresh")),null);assert.equal(apply(d,planLabReset(d))[WAR_IDENTITY_FIELD].entries.length,0);});
test("LAB incomplete season remains neutral and tampered digest never selects leader",async()=>{let d=await seeded();const w=labBattle(d,"fixture-2");d=apply(d,await planLabAppend(d,w));const v=await readLabIdentityVisual(d,true,true);assert.equal(v.season({nazwa:"Fixture 0",obrazeniaLacznie:2000,uczestnictwa:2},d.walki),null);const t=structuredClone(d);t[WAR_IDENTITY_FIELD].entries[0].rows[0].rowHash="0".repeat(64);assert.equal((await visual(t)).winner,null);});
test("LAB invalid selection or alias rejects opt-in; unrelated large document does not count toward identity budget",async()=>{
 const d=labData(),w=labBattle(d);
 await assert.rejects(planLabAppend(d,w,{}, {key:"bad",memberIds:["900001"]}));
 await assert.rejects(planLabAppend(d,w,{bad:{id:"wrong",nazwa:"Fixture 0"}},approved(d,w)));
 const large={...d,fixturePadding:"x".repeat(760*1024)};
 assert.ok(labDocumentBytes(large)>700*1024);
 assert.equal(identityMetadataBytes(large),identityMetadataBytes(d));
 const next=apply(large,await planLabAppend(large,w,{},approved(large,w)));
 assert.equal(next.fixturePadding,large.fixturePadding);
 assert.equal(next[WAR_IDENTITY_FIELD].entries.length,1);
 const historical={...large,walki:[w]};
 const reviewed=apply(historical,await planLabHistoricalReview(historical,w,historicallyApproved(historical,w)));
 assert.deepEqual(reviewed.walki,historical.walki);assert.equal(reviewed[WAR_IDENTITY_FIELD].entries.length,1);
 assert.ok(identityMetadataBytes(reviewed)<10000);
});
test("IDENTITIES metadata budget rejects growth above original cap, allows reduction and ignores unrelated data",()=>{
 const base=labData(),row=i=>({memberId:String(900001+i),rowHash:i.toString(16).padStart(64,"0")});
 const entry=i=>({battleId:"fixture-"+i,battleHash:i.toString(16).padStart(64,"0"),rows:Array.from({length:20},(_,j)=>row(j))});
 const make=n=>({...base,[WAR_IDENTITY_FIELD]:{version:1,restoreRevision:null,entries:Array.from({length:n},(_,i)=>entry(i))}});
 const large=make(450),larger=make(451);
 assert.ok(identityMetadataBytes(large)>700*1024);
 assert.throws(()=>assertIdentityBudget(base,large),/budżet metadanych/);
 assert.throws(()=>assertIdentityBudget(large,larger),/budżet metadanych/);
 assert.doesNotThrow(()=>assertIdentityBudget(larger,large));
 assert.doesNotThrow(()=>assertIdentityBudget(large,{...large,fixturePadding:"x".repeat(760*1024)}));
});
test("IDENTITIES metadata guard does not allow registry growth beyond 1000 entries",()=>{
 const d=labData(),entries=Array.from({length:1001},(_,i)=>({battleId:"x"+i,battleHash:"a".repeat(64),rows:[{memberId:"900001",rowHash:"b".repeat(64)}]}));
 const data=n=>({...d,[WAR_IDENTITY_FIELD]:{version:1,restoreRevision:null,entries:entries.slice(0,n)}});
 assert.ok(identityMetadataBytes(data(1001))<700*1024);
 assert.throws(()=>assertIdentityBudget(data(1000),data(1001)),/limit potwierdzonych walk/);
 assert.doesNotThrow(()=>assertIdentityBudget(data(1001),data(1000)));
});

test("LAB historical review binds previous approvals, requires historical key, never modifies battle results",async()=>{
 const d=labData(),w=labBattle(d),legacy=apply(d,await planLabAppend(d,w));
 assert.equal(prepareLabHistoricalReview(legacy,w,false),null);
 await assert.rejects(planLabHistoricalReview(legacy,w,approved(legacy,w)));
 const a=historicallyApproved(legacy,w,["900001"]),b=historicallyApproved(legacy,w,["900002"]);
 const p=await planLabHistoricalReview(legacy,w,a);assert.deepEqual(Object.keys(p.fields),[WAR_IDENTITY_FIELD]);
 const n=apply(legacy,p);assert.deepEqual(n.walki,legacy.walki);assert.equal(prepareLabHistoricalReview(n,w,true).replaces,true);
 await assert.rejects(planLabHistoricalReview(n,w,b));
 const replaced=apply(n,await planLabHistoricalReview(n,w,historicallyApproved(n,w,["900002"])));
 assert.deepEqual(replaced[WAR_IDENTITY_FIELD].entries[0].rows.map(r=>r.memberId),["900002"]);
 assert.deepEqual(replaced.walki,legacy.walki);
 const bad={...legacy,[WAR_IDENTITY_FIELD]:{version:1,restoreRevision:null,entries:[{}]}};
 assert.equal(prepareLabHistoricalReview(bad,w,true),null);
 await assert.rejects(planLabHistoricalReview(bad,w,a));
});

test("LAB historical stale snapshot fails closed after roster, result, ID, deletion or restore changes",async()=>{
 const d=labData(),w=labBattle(d),legacy=apply(d,await planLabAppend(d,w)),a=historicallyApproved(legacy,w,["900001"]);
 const variants=[
  {...legacy,czlonkowie:legacy.czlonkowie.map((m,i)=>i?m:{...m,id:777})},
  {...legacy,czlonkowie:legacy.czlonkowie.map((m,i)=>i?m:{...m,nazwa:"Changed fixture"})},
  {...legacy,czlonkowie:legacy.czlonkowie.slice(1)},
  {...legacy,czlonkowie:[...legacy.czlonkowie,{...legacy.czlonkowie[0],id:777}]},
  {...legacy,walki:[{...w,gracze:w.gracze.map((g,i)=>i?g:{...g,obrazenia:g.obrazenia+1})}]},
  {...legacy,walki:[{...w,id:"changed-id"}]},
  {...legacy,walki:[]},
  {...legacy,walki:[w,w]},
  planLabRestore(legacy,legacy,"fresh-epoch")
 ];
 for(const n of variants){
  const before=JSON.stringify(n);
  await assert.rejects(planLabHistoricalReview(n,w,a));
  assert.equal(JSON.stringify(n),before);
 }
});
test("LAB historical selection rejects duplicates, unknown IDs, empty confirmation and unresolved rows",async()=>{
 const d=labData(),raw=labBattle(d),w={...raw,gracze:raw.gracze.map((g,i)=>i===1?{...g,sugestiaNicku:"uncertain"}:i===2?{...g,memberId:999}:g)};
 const legacy={...d,walki:[w]},r=prepareLabHistoricalReview(legacy,w,true);
 assert.ok(r);assert.equal(r.rows.filter(x=>x.memberId!==null).length,1);
 for(const memberIds of [[],["900001","900001"],["900002"],["900003"],["999999"]]){
  await assert.rejects(planLabHistoricalReview(legacy,w,{key:r.key,memberIds}));
 }
 await assert.rejects(planLabHistoricalReview(legacy,w,null));
 const next=apply(legacy,await planLabHistoricalReview(legacy,w,historicallyApproved(legacy,w,["900001"])));
 assert.deepEqual(next.walki,legacy.walki);
 assert.equal(next[WAR_IDENTITY_FIELD].entries[0].rows.length,1);
});

test("LAB routine attendance corrections retain only already confirmed rows; material edits and stale proofs stay neutral",async()=>{
 const original=labData(),w=labBattle(original),d=apply(original,await planLabAppend(original,w,{},approved(original,w,["900001"])));
 let n=d;
 for(const value of [true,false,"U",null]){
  const row=n.walki[0].gracze[0],p={walkaId:w.id,dataWalki:w.data,graczNazwa:row.nazwa,expected:row.bylNaWalce??null,value};
  n=apply(n,await planLabAttendance(n,[p]));
  assert.deepEqual(n[WAR_IDENTITY_FIELD].entries[0].rows.map(r=>r.memberId),["900001"]);
  assert.ok((await visual(n)).winner);
 }
 n=apply(n,await planLabEdit(n,n.walki,[{...n.walki[0],wazna:true}]));
 assert.ok((await visual(n)).winner);
 const changed={...n.walki[0],gracze:n.walki[0].gracze.map((g,i)=>i?g:{...g,tarcze:g.tarcze+1})};
 n=apply(n,await planLabEdit(n,n.walki,[changed]));assert.equal(await visual(n),null);
});

test("IDENTITIES 1.0.2 automatically binds only credible new OCR and keeps uncertain results neutral",async()=>{
 const d=labData(),w=labBattle(d),key=newBattleIdentityRosterKey(d,true);
 w.gracze[0].nazwaOCR="™FAM™Fixture 0";
 w.gracze[1].nazwaOCR="Fixture typo";
 w.gracze[2].duplikatOdczytu=true;
 const review=prepareAutomaticWarIdentityReview(d,w,true,key);
 assert.deepEqual(review.rows.map(r=>r.memberId),["900001",null,null]);
 const a=automaticWarIdentityConfirmation(review),n=apply(d,await planLabAppend(d,w,{},a));
 assert.deepEqual(n.walki,[w]);assert.equal(n[WAR_IDENTITY_FIELD].entries[0].rows.length,1);assert.ok((await visual(n)).winner);
 assert.equal(automaticWarIdentityConfirmation(prepareAutomaticWarIdentityReview(d,w,false,key)),null);
 for(const changed of [{...d,czlonkowie:d.czlonkowie.map((m,i)=>i?m:{...m,id:123})},{...d,eventImportRestoreRevision:"fresh"}]){
  assert.equal(prepareAutomaticWarIdentityReview(changed,w,true,key),null);await assert.rejects(planLabAppend(changed,w,{},a));
 }
 await assert.rejects(planLabAppend(d,{...w,nazwa:"changed"}, {},a));
 await assert.rejects(planLabAppend(d,w,{}, {...a,memberIds:["900001","900002"]}));
 const legacy=apply(d,await planLabAppend(d,w));await assert.rejects(planLabAppend(legacy,w,{},a));
});
test("IDENTITIES 1.0.2 explicit roster selection resolves overlap without clearing original diagnostics",async()=>{
 const d=labData(),w=labBattle(d),key=newBattleIdentityRosterKey(d,true);
 w.gracze[0]={...w.gracze[0],nazwaOCR:"Fixture typo",duplikatOdczytu:true,memberId:"900001",identityManualMemberId:"900001"};
 const a=automaticWarIdentityConfirmation(prepareAutomaticWarIdentityReview(d,w,true,key)),n=apply(d,await planLabAppend(d,w,{},a));
 assert.equal(a.memberIds.length,3);assert.ok((await visual(n)).winner);assert.equal(n.walki[0].gracze[0].duplikatOdczytu,true);
 const unconfirmed={...d,walki:[w]};assert.equal((await readLabIdentityVisual(unconfirmed,true,true)).battle(w,unconfirmed.walki),null);
 for(const change of [{identityManualMemberId:"900002"},{memberId:"900002"},{konfliktOdczytu:true},{sugestiaNicku:"Other"}]){
  assert.equal(newBattleIdentityRow(d,{...w.gracze[0],...change}).memberId,null);
 }
 assert.equal(newBattleIdentityRow(d,{...w.gracze[1],nazwaOCR:"Fixture 0"}).memberId,null);
});
test("IDENTITIES 1.0.2 saved ID-bound aliases may match; stale aliases, OCR conflicts and guesses may not",async()=>{
 const d=labData(),w=labBattle(d),key=newBattleIdentityRosterKey(d,true),g={...w.gracze[0],nazwaOCR:"Source typo"};
 assert.equal(newBattleIdentityRow(d,g).memberId,null);
 const aliases={sourcetypo:{id:"900001",nazwa:"Fixture 0"}};
 const data={...d,walkiAliasy:aliases};
 assert.equal(newBattleIdentityRow(data,g).memberId,"900001");
 assert.equal(newBattleIdentityRow(data,{...g,poziomMetoda:"konflikt"}).memberId,null);
 assert.equal(newBattleIdentityRow({...data,walkiAliasy:{sourcetypo:{id:"900002",nazwa:"Fixture 0"}}},g).memberId,null);
 w.gracze[0]=g;
 const a=automaticWarIdentityConfirmation(prepareAutomaticWarIdentityReview(data,w,true,key));
 await assert.rejects(planLabAppend(d,w,{},a));
 assert.equal((await planLabAppend(data,w,{},a)).status,"ok");
 assert.equal(newBattleIdentityRow(d,{...g,nazwaOCR:undefined,memberId:"900001"}).memberId,null);
});

test("IDENTITIES 1.0.2 exact overlapping screen rows are auto-confirmed; mismatched rank or data require manual choice",async()=>{
 const d=labData(),w=labBattle(d),g={...w.gracze[0],miejsce:1},merged={...g,duplikatOdczytu:true};
 const rows=markVerifiedIdentityOverlaps(d,[g,{...g,nazwaOCR:"™FAM™Fixture 0"}],[merged]);
 assert.equal(rows[0].identityOverlapMemberId,"900001");assert.equal(rows[0].duplikatOdczytu,true);
 assert.equal(newBattleIdentityRow(d,rows[0]).memberId,"900001");
 for(const bad of [{miejsce:2},{miejsce:null},{obrazenia:g.obrazenia+1},{tarcze:g.tarcze+1},{nazwaOCR:"Different raw"},{poziomMetoda:"konflikt"}]){
  const n=markVerifiedIdentityOverlaps(d,[g,{...g,...bad}],[merged]);assert.equal(n[0].identityOverlapMemberId,undefined);assert.equal(newBattleIdentityRow(d,n[0]).memberId,null);
 }
 w.gracze[0]=rows[0];const a=automaticWarIdentityConfirmation(prepareAutomaticWarIdentityReview(d,w,true,newBattleIdentityRosterKey(d,true)));
 const n=apply(d,await planLabAppend(d,w,{},a));assert.ok((await visual(n)).winner);
 assert.equal(newBattleIdentityRow(d,{...rows[0],identityOverlapMemberId:"900002"}).memberId,null);
});

test("FORMER MEMBERS: flagged row saves without identity proof, unflagged or current nick is rejected",async()=>{
 const d=labData(),w=labBattle(d),former={nazwa:"Dawny Gracz",nazwaOCR:"Dawny Gracz",obrazenia:7,tarcze:0,poziom:10,bylyCzlonek:true};
 const battle={...w,gracze:[...w.gracze.slice(0,2),former]};
 await assert.rejects(()=>planLabAppend(d,{...battle,gracze:[...w.gracze.slice(0,2),{...former,bylyCzlonek:undefined}]},{}));
 await assert.rejects(()=>planLabAppend(d,{...battle,gracze:[w.gracze[0],{...former,nazwa:d.czlonkowie[1].nazwa.toUpperCase()+"."}]},{}));
 const key=newBattleIdentityRosterKey(d,true),review=prepareAutomaticWarIdentityReview(d,battle,true,key);
 assert.equal(review.rows[2].memberId,null);
 const p=await planLabAppend(d,battle,{},automaticWarIdentityConfirmation(review));
 assert.equal(p.status,"ok");
 assert.deepEqual(p.fields.walki.at(-1).gracze[2],former);
 assert.ok(!JSON.stringify(p.fields[WAR_IDENTITY_FIELD]).includes("Dawny"));
 assert.equal(p.fields[WAR_IDENTITY_FIELD].entries.at(-1).rows.length,review.rows.filter(r=>r.memberId!==null).length);
});
