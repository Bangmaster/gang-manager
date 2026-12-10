// Candidate restore orchestration. Adapter must be authorized and isolate writes.
// No Firebase connection, UI permission, or maintenance lock is created here.
import {FIXED, firestoreCodec, buildBusinessBackup, parseBusinessBackup} from './backup3Data.mjs';
import {decryptBackupText} from './backup3Envelope.mjs';
const fail=s=>{throw new Error(s);};
const dyn=/^(gang\/porownanie_sezon_[A-Za-z0-9_-]{1,128}|gang_backupy\/[A-Za-z0-9_-]{1,200})$/;
const allowed=p=>FIXED.includes(p)||dyn.test(p);
const MAX_WRITES=200, MAX_ESTIMATE=4*1024*1024; // candidate conservative bound, not a wire-size guarantee
const sort=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
const ownMap=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
function inventory(rows,codec,required=FIXED){
  if(!Array.isArray(rows)||rows.length>10000)fail('Nieprawidłowy inwentarz celu.');
  const result=new Map();
  for(const r of rows){
    if(!r||typeof r.path!=='string'||!allowed(r.path)||result.has(r.path)||!(r.data===null||ownMap(r.data)))fail('Niespójny inwentarz celu.');
    result.set(r.path,r.data===null?null:JSON.stringify(codec.encode(r.data)));
  }
  if(required.some(p=>!result.has(p)))fail('Niepełny odczyt celu.');
  return result;
}
const signature=m=>JSON.stringify([...m].filter(([p,v])=>v!==null||FIXED.includes(p)).sort(([a],[b])=>a<b?-1:a>b?1:0));
const same=(a,b)=>signature(a)===signature(b);
function rowsFor(paths,rows){const by=new Map(rows.map(r=>[r.path,r.data]));return paths.map(path=>({path,data:by.get(path)??null}));}
async function readTarget(adapter,codec,sourcePaths=[]){
  const before=await adapter.discover();
  if(before.some(r=>!dyn.test(r.path)||r.data===null))fail('Nieprawidłowe odkrywanie dokumentów.');
  const b=inventory(before,codec,[]);
  const paths=[...new Set([...FIXED,...b.keys(),...sourcePaths])];
  const rows=await adapter.readConsistent(paths);
  const m=inventory(rows,codec,paths);
  if(m.size!==paths.length)fail('Niespójny zakres odczytu.');
  const dynamic=new Map([...m].filter(([p,v])=>dyn.test(p)&&v!==null));
  if(!same(b,dynamic))fail('Inwentarz celu zmienił się.');
  const after=await adapter.discover();
  if(after.some(r=>!dyn.test(r.path)||r.data===null)||!same(b,inventory(after,codec,[])))fail('Inwentarz celu zmienił się.');
  return rows;
}
function classify(rows,codec){
  if(rows.every(r=>r.data===null))return 'empty';
  // Any partial/default/invalid target needs a separate reviewed salvage flow.
  try{buildBusinessBackup(rows.filter(r=>r.data!==null||FIXED.includes(r.path)),codec,1);return 'populated';}
  catch{fail('Cel częściowy, domyślny lub niespójny. Wymaga zabezpieczenia i osobnej procedury odzyskania.');}
}
function makePlan(source,target,codec){
  const desired=inventory(source.rows,codec),current=inventory(target,codec);
  const paths=[...new Set([...desired.keys(),...current.keys()])].sort();
  const expected=rowsFor(paths,target),next=rowsFor(paths,source.rows);
  const changes=next.filter(r=>(desired.get(r.path)??null)!==(current.get(r.path)??null));
  const estimated=new TextEncoder().encode(JSON.stringify(changes.map(r=>[r.path,r.data===null?null:codec.encode(r.data)]))).length;
  if(changes.length>MAX_WRITES||estimated>MAX_ESTIMATE)fail('Operacja przekracza roboczy limit jednej transakcji. Niczego nie zapisano.');
  return {paths,expected,next,changes,estimated};
}
// Returns a closure rather than mutable trusted plan. On populated target the
// operator must independently save the encrypted pre-copy and reread it.
// The maintenance assertion is operational, not a security or concurrency lock.
export async function prepareRestore({adapter,fileText,password,codec=firestoreCodec()}){
  const payload=await decryptBackupText(fileText,password);
  const source=parseBusinessBackup(payload,codec);
  const target=await readTarget(adapter,codec,source.rows.map(r=>r.path));
  const mode=classify(target,codec),plan=makePlan(source,target,codec);
  const targetSig=signature(inventory(target,codec));
  let used=false;
  const summary=Object.freeze({mode,createdAt:source.createdAt,present:source.manifest.present,activeSeason:source.manifest.activeSeason,archivedSeasons:source.manifest.archivedSeasons,sets:plan.changes.filter(r=>r.data!==null).length,deletes:plan.changes.filter(r=>r.data===null).length,estimatedBytes:plan.estimated});
  return {summary,async execute({confirm,maintenanceConfirmed,preCopyText,preCopyPassword}={}){
    if(used)fail('Podgląd został już wykorzystany.');
    if(confirm!=='PRZYWRÓĆ'||maintenanceConfirmed!==true)fail('Wymagane potwierdzenie i kontrolowane okno bez zapisów.');
    if(mode==='populated'&&plan.changes.length){
      const pre=parseBusinessBackup(await decryptBackupText(preCopyText,preCopyPassword),codec);
      if(signature(inventory(pre.rows,codec))!==targetSig)fail('Kopia przed odtworzeniem nie odpowiada stanowi celu.');
    }
    used=true;
    const current=await readTarget(adapter,codec,plan.paths);
    if(signature(inventory(current,codec))!==targetSig)fail('Cel zmienił się po podglądzie.');
    if(!plan.changes.length)return {status:'unchanged',summary};
    try{
      await adapter.atomic(async tx=>{
        const live=await tx.readAll(plan.paths);
        const expected=inventory(plan.expected,codec,plan.paths),actual=inventory(live,codec,plan.paths);
        if(actual.size!==plan.paths.length||[...expected].some(([p,v])=>actual.get(p)!==v))fail('Konflikt transakcji: stan celu zmienił się.');
        // Every read precedes every write; adapter must provide true atomicity.
        for(const r of plan.changes){if(r.data===null)tx.delete(r.path);else tx.set(r.path,r.data);}
      });
    }catch(error){
      // A transport failure may hide a committed transaction. No automatic retry.
      return {status:'commit-unconfirmed',summary,reason:error instanceof Error?error.message:'Błąd transakcji'};
    }
    try{
      const verified=await readTarget(adapter,codec,plan.paths);
      if(!same(inventory(verified,codec),inventory(plan.next,codec)))return {status:'verification-mismatch',summary};
      return {status:'verified',summary};
    }catch{return {status:'verification-unavailable',summary};}
  }};
}
