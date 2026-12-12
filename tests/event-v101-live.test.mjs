import test from 'node:test';
import assert from 'node:assert/strict';
import {eventImportFixture} from './smart-import-event-fixture.mjs';
import {readBackup,validateLive} from '../scripts/event-v101-live-core.mjs';
function data(now=Date.now()){
 const {main,event,scan}=eventImportFixture(now);
 main.talie=[];main.duplikaty={};
 const before={wersja:'2.0',data:scan.katalog_przed.data,main,event,chat:{private:'discard'}};
 const after=structuredClone(before);after.data=new Date(now).toISOString();
 return {before,after,scan,now};
}
const go=d=>validateLive(readBackup(d.before,d.now),readBackup(d.after,d.now),d.scan,d.now);
test('full v101 validation + no mutation + conservative losses',()=>{
 const d=data(),copy=structuredClone(d),r=go(d);
 assert.equal(r.people,2);assert.equal(r.slots,126);assert.equal(r.full.circles.length,1);assert.ok(r.selected.skipped>0);assert.ok(r.full.total>r.selected.total);assert.deepEqual(d,copy);
 const catalog=readBackup(d.before,d.now).catalog;assert.equal(catalog.data,d.before.data);assert.equal(catalog.eventImportVersion,1);assert.ok(!('chat' in catalog));assert.equal(catalog.czlonkowie[0].krag,8);
});
test('explicit legacy only for genuinely absent epoch',()=>{const d=data();delete d.before.event.eventEpoch;assert.equal(readBackup(d.before,d.now).catalog.eventEpoch,'legacy');d.before.event.eventEpoch=null;assert.throws(()=>readBackup(d.before,d.now),/epoka/)});
const negatives=[
 ['old backup',d=>d.before.data=new Date(d.now-1800001).toISOString()],
 ['future backup',d=>d.before.data=new Date(d.now+1).toISOString()],
 ['missing event',d=>delete d.before.event],
 ['wrong backup version',d=>d.before.wersja='1.0'],
 ['active event',d=>d.after.main.aktywnaWymiana={typWymiany:'event'}],
 ['guard marker',d=>d.before.main.aktywnaWymiana={eventV4Schema:1}],
 ['missing deck',d=>d.before.event.talieEvent.pop()],
 ['wrong card type',d=>d.before.event.talieEvent[0].karty[0].typ='zwykla'],
 ['duplicate player',d=>d.before.main.czlonkowie.push(d.before.main.czlonkowie[0])],
 ['default roster',d=>d.before.main.czlonkowie.forEach((p,i)=>p.nazwa='Osoba '+i)],
 ['inconsistent dup',d=>delete d.before.event.posiadaneEvent['1_e0_Card 0']],
 ['changed roster',d=>d.after.main.czlonkowie[0].nazwa='Changed'],
 ['changed card',d=>delete d.after.event.posiadaneEvent['1_e0_Card 1']],
 ['changed circle',d=>d.after.main.czlonkowie[0].kragEvent=2],
 ['changed epoch',d=>d.after.event.eventEpoch='new'],
 ['wrong baseline time',d=>d.scan.katalog_przed.data=new Date(d.now-61000).toISOString()],
 ['wrong baseline card',d=>delete d.scan.katalog_przed.posiadaneEvent['1_e0_Card 1']],
 ['after before scan end',d=>d.after.data=new Date(d.now-2000).toISOString()],
 ['partial scan',d=>d.scan.pelny_gang=false],
 ['diagnostic only',d=>d.scan.gotowy_do_importu=false],
 ['bad frame evidence',d=>d.scan.gracze[0].talie[0].precision.klatki.pop()],
 ['wrong count',d=>d.scan.gracze[0].licznikEvent=2],
 ['resume',d=>d.scan.zrodlo_wznowienia='old']
];
for(const [name,mutate] of negatives)test('reject '+name,()=>{const d=data();mutate(d);assert.throws(()=>go(d))});
test('ordinary card changes do not affect EVENT validation',()=>{const d=data();d.after.main.posiadane.extra=true;assert.equal(go(d).people,2)});
