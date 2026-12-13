import {test} from "node:test";
import assert from "node:assert/strict";
import {mainGuardFixture} from "./smart-import-main-fixture.mjs";
import {eventImportFixture} from "./smart-import-event-fixture.mjs";
import {mainImportManifest,compareMainImportReadback} from "../src/smartImport.mjs";
import {eventImportManifest,compareEventImportReadback} from "../src/smartImportEvent.mjs";
import {repairDeadline,repairCandidates,planImportRepair,createImportRepairSessions} from "../src/smartImportRepair.mjs";
function mainCase(){
 const f=mainGuardFixture(),manifest=mainImportManifest(f.scan,{ids:["1"],confirmedLosses:[]}),main=structuredClone(f.current);
 for(const z of manifest.changes){if(z.wart)main[z.pole][z.klucz]=true;else delete main[z.pole][z.klucz];}
 delete main.posiadane["1_t0_Karta 1"];delete main.posiadane["1_t0_Karta 2"];
 const report=compareMainImportReadback(manifest,main);
 return {main,event:null,session:{kind:"main",manifest,report,deadline:repairDeadline("main",f.scan),revision:null}};
}
const request=c=>({confirmedInGame:true,keys:c.session.report.mismatches.map(d=>d.key)});
const plan=(c,r=request(c),now=Date.now())=>planImportRepair(c.session,c.main,c.event,r,now);
test("REPAIR MAIN two missing approved additions and explicit subset",()=>{
 const c=mainCase();assert.equal(repairCandidates("main",c.session.manifest,c.session.report).length,2);
 assert.equal(plan(c).changes.length,2);
 assert.equal(plan(c,{...request(c),keys:[request(c).keys[0]]}).changes.length,1);
});
test("REPAIR rejects missing game consent, duplicate or arbitrary key, expired receipt",()=>{
 const c=mainCase(),r=request(c);
 for(const q of [{...r,confirmedInGame:false},{...r,keys:[r.keys[0],r.keys[0]]},{...r,keys:["3_t0_Karta 1"]},{...r,keys:[]}])assert.throws(()=>plan(c,q),/REPAIR/);
 assert.throws(()=>plan(c,r,c.session.deadline+1),/przeterminowany/);
});
test("REPAIR refuses any selected-state drift, active exchange, restore or changed catalogue",()=>{
 for(const mutate of [c=>c.main.posiadane["1_t1_Karta 8"]=true,c=>c.main.posiadane["1_t0_Karta 1"]=true,c=>c.main.aktywnaWymiana={},c=>c.main.eventImportRestoreRevision="restored",c=>c.main.talie[0].nazwa="other",c=>c.main.czlonkowie[0].krag=2]){
  const c=mainCase();mutate(c);assert.throws(()=>plan(c),/REPAIR/);
 }
});
test("REPAIR never repairs protected loss, removal, unchanged card or circle mismatch",()=>{
 for(const mutate of [c=>delete c.main.posiadane["1_t0_Karta 0"],c=>c.main.posiadane["1_t1_Karta 8"]=true,c=>delete c.main.posiadane["1_t0_Karta 4"],c=>c.main.czlonkowie[0].krag=2]){
  const c=mainCase();mutate(c);c.session.report=compareMainImportReadback(c.session.manifest,c.main);assert.equal(repairCandidates("main",c.session.manifest,c.session.report).length,0);assert.throws(()=>plan(c),/REPAIR/);
 }
});
test("REPAIR EVENT only original approved gains, epoch and active round guards",()=>{
 const f=eventImportFixture(),manifest=eventImportManifest(f.scan,{ids:["1"],confirmedLosses:[]});
 const main=structuredClone(f.main),event=structuredClone(f.event);
 // Same-circle selected player: apply expected changes then remove a gain.
 for(const z of manifest.changes){if(z.value)event[z.pole][z.key]=true;else delete event[z.pole][z.key];}
 const gain=manifest.changes.find(z=>z.pole==="posiadaneEvent"&&z.value);
 assert.ok(gain);
 delete event.posiadaneEvent[gain.key];delete event.duplikatyEvent[gain.key];
 const report=compareEventImportReadback(manifest,main,event);
 const session={kind:"event",manifest,report,deadline:repairDeadline("event",f.scan),revision:null};
 const c={main,event,session};assert.ok(plan(c).changes.some(z=>z.key===gain.key));
 event.eventEpoch="other";assert.throws(()=>plan(c),/REPAIR/);
});

test("HARDEN malformed selected card blocks REPAIR before any plan",()=>{
 const c=mainCase();c.main.posiadane["1_t0_Karta 3"]="false";
 assert.throws(()=>plan(c),/REPAIR/);
});
test("HARDEN superseded lease cannot issue late receipt or revive consumed token",async()=>{
 const c=mainCase(),s=c.session,registry=createImportRepairSessions();
 const issue=(lease)=>registry.issue("main",lease,s.manifest,s.report,s.deadline,s.revision);
 const a=registry.begin("main");let release;
 const late=new Promise(r=>{release=r;}).then(()=>issue(a));
 const b=registry.begin("main"),token=issue(b);assert.ok(token);
 release();assert.equal(await late,null);assert.equal(registry.peek("main").token,token);
 const taken=registry.take("main",token);assert.ok(taken);assert.equal(registry.take("main",token),null);
 assert.equal(issue(b),null);assert.ok(issue(taken.lease));
});
test("HARDEN conflicting recheck permanently invalidates only its own receipt",()=>{
 const c=mainCase(),s=c.session,registry=createImportRepairSessions();
 const issue=(lease)=>registry.issue("main",lease,s.manifest,s.report,s.deadline,s.revision);
 const a=registry.begin("main"),token=issue(a),session=registry.peek("main");
 registry.observe("main",session,s.manifest,s.report);assert.equal(registry.peek("main").token,token);
 registry.observe("main",session,s.manifest,{...s.report,status:"unavailable"});
 assert.equal(registry.take("main",token),null);assert.equal(issue(a),null);
 const b=registry.begin("main"),newer=issue(b);
 registry.observe("main",session,s.manifest,{...s.report,status:"verified"});
 assert.equal(registry.peek("main").token,newer);
});
