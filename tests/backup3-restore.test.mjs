import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FIXED,buildBusinessBackup,parseBusinessBackup} from '../src/backup3Data.mjs';
import {encryptBackupText} from '../src/backup3Envelope.mjs';
import {prepareRestore,inspectRestoreTarget} from '../src/backup3Restore.mjs';
const password='synthetic recovery phrase only';
const now=1700000000000;
const m=n=>({czlonkowie:[{id:1,nazwa:n}],talie:[],posiadane:{},duplikaty:{}});
const g={gangi:{}};
function fixture(name='Source',id='active'){
 const rows=FIXED.map(path=>({path,data:null}));
 const put=(path,data)=>{const r=rows.find(x=>x.path===path);if(r)r.data=data;else rows.push({path,data});};
 put('gang/main',m(name));put('gang/porownanie_sezony',{aktywny:id,historia:[{id:'legacy',zakonczono:now,gangow:0}]});put('gang/porownanie_sezon_'+id,g);put('gang/porownanie_sezon_legacy',g);put('gang_backupy/root',{timestamp:now,powod:'auto',data:'test',main:m(name),eventBackupId:null});return rows;
}
const pack=rows=>encryptBackupText(buildBusinessBackup(rows,undefined,now),password);
const fileText=await pack(fixture());
const old=fixture('Target','other');
const preCopyText=await pack(old);
const opts={confirm:'PRZYWRÓĆ',maintenanceConfirmed:true};
const pre={...opts,preCopyText,preCopyPassword:password};
const dyn=p=>/^(gang\/porownanie_sezon_[A-Za-z0-9_-]{1,128}|gang_backupy\/[A-Za-z0-9_-]{1,200})$/.test(p);
function mock(rows=[]){
 let store=new Map(rows.filter(r=>r.data!==null).map(r=>[r.path,structuredClone(r.data)]));
 const read=paths=>paths.map(path=>({path,data:structuredClone(store.get(path)??null)}));
 const a={calls:0,commits:0,staged:0,failDiscover:false,failAfterCommit:false,beforeAtomic:null,failAt:0,loseAck:false,afterCommit:null,
   put:(p,d)=>store.set(p,structuredClone(d)),get:p=>structuredClone(store.get(p)),dump:()=>read([...new Set([...FIXED,...store.keys()])]).sort((a,b)=>a.path.localeCompare(b.path)),
   async discover(){if(a.failDiscover||(a.failAfterCommit&&a.commits))throw Error('offline');return read([...store.keys()].filter(dyn));},async readConsistent(paths){return read(paths);},
   async atomic(fn){a.calls++;a.beforeAtomic?.();const next=new Map(store);await fn({readAll:async paths=>read(paths),set(p,d){a.staged++;if(a.staged===a.failAt)throw Error('injected write failure');next.set(p,structuredClone(d));},delete(p){a.staged++;if(a.staged===a.failAt)throw Error('injected delete failure');next.delete(p);}});store=next;a.commits++;a.afterCommit?.();if(a.loseAck)throw Error('lost acknowledgement');}
 };return a;
}
const prepare=(adapter,extra={})=>prepareRestore({adapter,fileText,password,...extra});
const exact=(a,rows)=>assert.deepEqual(a.dump(),rows.filter(r=>r.data!==null||FIXED.includes(r.path)).sort((a,b)=>a.path.localeCompare(b.path)));
test('empty restore: original ids, archive and missing docs exact',async()=>{const a=mock();const p=await prepare(a);assert.equal(p.summary.mode,'empty');assert.equal(p.summary.sets,5);assert.equal(a.calls,0);assert.equal((await p.execute(opts)).status,'verified');exact(a,fixture());assert.equal(a.commits,1);});
test('confirmation and maintenance required before any writes',async()=>{const a=mock();const p=await prepare(a);await assert.rejects(p.execute({confirm:'PRZYWRÓĆ'}),/potwierdzenie/);await assert.rejects(p.execute({maintenanceConfirmed:true}),/potwierdzenie/);assert.equal(a.calls,0);});
test('wrong password never reads or writes',async()=>{const a=mock();a.discover=async()=>{throw Error('must not read')};await assert.rejects(prepare(a,{password:'wrong password longer'}),/hasło/);assert.equal(a.calls,0);});
test('populated restore requires encrypted exact pre-copy',async()=>{const a=mock(old);const p=await prepare(a);assert.equal(p.summary.mode,'populated');await assert.rejects(p.execute(opts));assert.equal(a.calls,0);exact(a,old);});
test('wrong or stale pre-copy blocks populated restore',async()=>{const a=mock(old);const p=await prepare(a);await assert.rejects(p.execute({...opts,preCopyText:fileText,preCopyPassword:password}),/nie odpowiada/);assert.equal(a.calls,0);});
test('populated restore atomically replaces active season, deletes obsolete path, preserves excluded paths',async()=>{const a=mock(old);a.put('gang_data/piny',{synthetic:'excluded'});const p=await prepare(a);assert.equal(p.summary.deletes,1);assert.equal((await p.execute(pre)).status,'verified');exact(a,[...fixture(),{path:'gang_data/piny',data:{synthetic:'excluded'}}]);assert.equal(a.get('gang/porownanie_sezon_other'),undefined);assert.deepEqual(a.get('gang_data/piny'),{synthetic:'excluded'});});
test('changed main after preview rejected before write',async()=>{const a=mock(old);const p=await prepare(a);a.put('gang/main',m('Changed'));await assert.rejects(p.execute(pre),/zmienił się/);assert.equal(a.calls,0);});
test('new dynamic path after preview rejected before write',async()=>{const a=mock();const p=await prepare(a);a.put('gang/porownanie_sezon_new',g);await assert.rejects(p.execute(opts),/zmienił się/);assert.equal(a.calls,0);});
test('race between final read and transaction cannot overwrite known path',async()=>{const a=mock();const p=await prepare(a);a.beforeAtomic=()=>a.put('gang/main',m('Concurrent'));assert.equal((await p.execute(opts)).status,'commit-unconfirmed');assert.equal(a.staged,0);assert.equal(a.commits,0);assert.deepEqual(a.get('gang/main'),m('Concurrent'));});
test('mid-transaction failure leaves entire target unchanged',async()=>{const a=mock(old);const p=await prepare(a);a.failAt=3;assert.equal((await p.execute(pre)).status,'commit-unconfirmed');assert.equal(a.commits,0);exact(a,old);});
test('lost acknowledgement is not success and no automatic retry',async()=>{const a=mock();const p=await prepare(a);a.loseAck=true;assert.equal((await p.execute(opts)).status,'commit-unconfirmed');exact(a,fixture());await assert.rejects(p.execute(opts),/wykorzystany/);assert.equal(a.calls,1);});
test('post-commit read failure not success',async()=>{const a=mock();const p=await prepare(a);a.failAfterCommit=true;assert.equal((await p.execute(opts)).status,'verification-unavailable');assert.equal(a.commits,1);});
test('post-commit unexpected change detected',async()=>{const a=mock();const p=await prepare(a);a.afterCommit=()=>a.put('gang/main',m('Concurrent'));assert.equal((await p.execute(opts)).status,'verification-mismatch');});
test('partial loss and automatic placeholders rejected without writes',async()=>{for(const r of [[{path:'gang/event',data:{}}],[{path:'gang/main',data:m('Osoba 1')}],[{path:'gang/porownanie_sezon_old',data:g}]]){const a=mock(r);await assert.rejects(prepare(a),/częściowy/);assert.equal(a.calls,0);}});
test('target discovery failure is not empty target',async()=>{const a=mock();a.failDiscover=true;await assert.rejects(prepare(a),/offline/);assert.equal(a.calls,0);});
test('identical restored data no-op',async()=>{const a=mock(fixture());const p=await prepare(a);assert.equal((await p.execute(opts)).status,'unchanged');assert.equal(a.calls,0);});
test('oversized operation rejected instead of splitting or dropping data',async()=>{const rows=fixture();for(let i=0;i<201;i++)rows.push({path:'gang/porownanie_sezon_old'+i,data:g});const a=mock();await assert.rejects(prepare(a,{fileText:await pack(rows)}),/limit jednej/);assert.equal(a.calls,0);});
test('new unseen dynamic document during atomic commit is detected afterwards, not prevented by model',async()=>{const a=mock();const p=await prepare(a);a.beforeAtomic=()=>a.put('gang/porownanie_sezon_unseen',g);assert.equal((await p.execute(opts)).status,'verification-mismatch');assert.equal(a.commits,1);assert.deepEqual(a.get('gang/porownanie_sezon_unseen'),g);});

test('repair fills missing main and season, preserves divergent existing and target-only documents',async()=>{
 const a=mock([{path:'gang/porownanie_sezon_old',data:{gangi:{}}},{path:'gang/kalendarz',data:{survives:true}}]);
 const p=await prepare(a,{repair:true});
 assert.equal(p.summary.mode,'repair');assert.equal(p.summary.deletes,0);
 assert.ok(p.summary.addedPaths.includes('gang/main'));
 await assert.rejects(p.execute(opts));assert.equal(a.calls,0);
 const saved=await p.createRepairPreCopy(password);
 assert.equal((await p.execute({...opts,preCopyText:saved,preCopyPassword:password})).status,'verified');
 assert.deepEqual(a.get('gang/kalendarz'),{survives:true});
 assert.deepEqual(a.get('gang/porownanie_sezon_old'),g);
 assert.deepEqual(a.get('gang/main'),m('Source'));
});
test('repair default main requires explicit replacement and exact encrypted pre-copy',async()=>{
 const a=mock([{path:'gang/main',data:m('Osoba 1')}]);
 await assert.rejects(prepare(a,{repair:true}),/domyślne/);
 const p=await prepare(a,{repair:true,replacePaths:['gang/main']});
 assert.deepEqual(p.summary.replacedPaths,['gang/main']);
 assert.equal(p.summary.deletes,0);
 await assert.rejects(p.execute({...opts,preCopyText:fileText,preCopyPassword:password}),/nie odpowiada/);
 const saved=await p.createRepairPreCopy(password);
 assert.equal((await p.execute({...opts,preCopyText:saved,preCopyPassword:password})).status,'verified');
 assert.deepEqual(a.get('gang/main'),m('Source'));
 // A pre-repair artifact cannot be used as a valid full business backup.
 await assert.rejects(prepare(mock(),{fileText:saved}),/format/);
});
test('repair preserves a valid newer main and rejects inconsistent combined graph',async()=>{
 const a=mock([{path:'gang/main',data:m('Newer')}]);
 const p=await prepare(a,{repair:true});
 assert.ok(p.summary.keptDifferentPaths.includes('gang/main'));
 const saved=await p.createRepairPreCopy(password);
 assert.equal((await p.execute({...opts,preCopyText:saved,preCopyPassword:password})).status,'verified');
 assert.deepEqual(a.get('gang/main'),m('Newer'));
 const b=mock([{path:'gang/main',data:m('Newer')},{path:'gang/porownanie_sezony',data:{aktywny:'absent',historia:[]}}]);
 await assert.rejects(prepare(b,{repair:true}),/Brak aktywnego/);assert.equal(b.calls,0);
});
test('repair stale pre-copy or concurrent write blocks mutation; missing source never deletes',async()=>{
 const a=mock([{path:'gang/main',data:m('Osoba 1')},{path:'gang/kalendarz',data:{kept:true}}]);
 const p=await prepare(a,{repair:true,replacePaths:['gang/main']});
 const saved=await p.createRepairPreCopy(password);
 a.put('gang/kalendarz',{newer:true});
 await assert.rejects(p.execute({...opts,preCopyText:saved,preCopyPassword:password}),/zmienił się/);
 assert.equal(a.calls,0);
 assert.deepEqual(a.get('gang/main'),m('Osoba 1'));
 await assert.rejects(prepare(a,{repair:true,replacePaths:['gang/kalendarz']}),/odmiennych danych/);
});
test('repair rejects unsupported or duplicate replacements and cannot accidentally use full replacement',async()=>{
 const a=mock([{path:'gang/main',data:m('Osoba 1')}]);
 for(const replacePaths of [['gang_data/piny'],['gang/main','gang/main'],['gang/event']])
   await assert.rejects(prepare(a,{repair:true,replacePaths}));
 await assert.rejects(prepare(a,{replacePaths:['gang/main']}),/trybu naprawy/);
 assert.equal(a.calls,0);
});
test('repair transaction conflict preserves all known documents',async()=>{
 const a=mock([{path:'gang/main',data:m('Osoba 1')}]);
 const p=await prepare(a,{repair:true,replacePaths:['gang/main']});
 const saved=await p.createRepairPreCopy(password);
 a.beforeAtomic=()=>a.put('gang/main',m('Concurrent'));
 assert.equal((await p.execute({...opts,preCopyText:saved,preCopyPassword:password})).status,'commit-unconfirmed');
 assert.equal(a.commits,0);assert.equal(a.staged,0);assert.deepEqual(a.get('gang/main'),m('Concurrent'));
});

test('read-only comparison reports partial target and explicit differences without writing',async()=>{
 const a=mock([{path:'gang/main',data:m('Osoba 1')},{path:'gang/kalendarz',data:{survives:true}}]);
 const info=await inspectRestoreTarget({adapter:a,fileText,password});
 assert.equal(info.mode,'partial');assert.deepEqual(info.different,['gang/main']);assert.ok(info.targetOnly.includes('gang/kalendarz'));assert.ok(info.missing.includes('gang/porownanie_sezon_active'));assert.equal(a.calls,0);
});
test('unified pre-copy works for populated and repair, never for empty',async()=>{
 const a=mock(old);const p=await prepare(a);const saved=await p.createPreCopy(password);
 assert.equal((await p.execute({...opts,preCopyText:saved,preCopyPassword:password})).status,'verified');
 const b=mock([{path:'gang/main',data:m('Osoba 1')}]);const q=await prepare(b,{repair:true,replacePaths:['gang/main']});
 const repairFile=await q.createPreCopy(password);assert.equal((await q.execute({...opts,preCopyText:repairFile,preCopyPassword:password})).status,'verified');
 const empty=await prepare(mock());await assert.rejects(empty.createPreCopy(password));
});
