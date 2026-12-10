// Candidate restore orchestration. Adapter must be authorized and isolate writes.
// No Firebase connection, UI permission, or maintenance lock is created here.
import {FIXED, firestoreCodec, buildBusinessBackup, parseBusinessBackup} from './backup3Data.mjs';
import {decryptBackupText,encryptBackupText} from './backup3Envelope.mjs';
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
// Repair is opt-in. Preserve all present documents unless explicitly selected.
// A missing document is filled from the backup, never removed. Validate the
// resulting graph before any write, even if the damaged input graph is invalid.
function repairPlan(source,target,codec,replacePaths){
  if(!Array.isArray(replacePaths)||new Set(replacePaths).size!==replacePaths.length||
    replacePaths.some(p=>typeof p!=='string'||!allowed(p)))fail('Nieprawidłowy wybór dokumentów do zastąpienia.');
  if(target.every(r=>r.data===null))fail('Pusty cel: użyj zwykłego pełnego odzyskiwania.');
  const current=inventory(target,codec),desired=inventory(source.rows,codec);
  const old=new Map(target.map(r=>[r.path,r.data])),next=new Map(old);
  const added=[],replaced=[],keptDifferent=[];
  const selected=new Set(replacePaths);
  for(const p of selected){
    if(current.get(p)==null||desired.get(p)==null||current.get(p)===desired.get(p))
      fail('Wybrany dokument nie ma odmiennych danych w obu stanach.');
  }
  for(const r of source.rows){
    if(r.data===null)continue;
    if(current.get(r.path)==null){next.set(r.path,r.data);added.push(r.path);}
    else if(selected.has(r.path)){next.set(r.path,r.data);replaced.push(r.path);}
    else if(current.get(r.path)!==desired.get(r.path))keptDifferent.push(r.path);
  }
  const rows=[...next].filter(([p,d])=>d!==null||FIXED.includes(p)).map(([path,data])=>({path,data}));
  // A syntactically valid graph is necessary but does not prove that mixed
  // business versions are logically compatible. Owner must review the preview.
  buildBusinessBackup(rows,codec,source.createdAt);
  return {...makePlan({rows},target,codec),added,replaced,keptDifferent};
}
// A damaged target cannot be encoded as a valid business backup. Preserve its
// exact typed inventory in a separately labelled encrypted pre-repair file.
// It is NOT a normal restore source and must never be treated as a valid graph.
const repairSnapshot=sig=>JSON.stringify({format:'family-backup-pre-repair',version:1,inventory:JSON.parse(sig)});
// Read-only comparison before selecting any repair replacements. No plan is
// trusted from this screen: prepareRestore repeats all reads and validation.
export async function inspectRestoreTarget({adapter,fileText,password,codec=firestoreCodec()}){
  const source=parseBusinessBackup(await decryptBackupText(fileText,password),codec);
  const target=await readTarget(adapter,codec,source.rows.map(r=>r.path));
  let mode;try{mode=classify(target,codec);}catch{mode='partial';}
  const a=inventory(source.rows,codec),b=inventory(target,codec);
  const missing=[],different=[],targetOnly=[];
  for(const [p,v] of a){if(v===null)continue;if(b.get(p)==null)missing.push(p);else if(b.get(p)!==v)different.push(p);}
  for(const [p,v] of b)if(v!==null&&a.get(p)==null)targetOnly.push(p);
  return {mode,createdAt:source.createdAt,missing,different,targetOnly};
}
// Returns a closure rather than mutable trusted plan. On populated target the
// operator must independently save the encrypted pre-copy and reread it.
// The maintenance assertion is operational, not a security or concurrency lock.
export async function prepareRestore({adapter,fileText,password,codec=firestoreCodec(),repair=false,replacePaths=[]}){
  const payload=await decryptBackupText(fileText,password);
  const source=parseBusinessBackup(payload,codec);
  const target=await readTarget(adapter,codec,source.rows.map(r=>r.path));
  if(typeof repair!=='boolean'||(!repair&&(!Array.isArray(replacePaths)||replacePaths.length)))fail('Wybór dokumentów wymaga trybu naprawy.');
  const mode=repair?'repair':classify(target,codec);
  const plan=repair?repairPlan(source,target,codec,replacePaths):makePlan(source,target,codec);
  const targetSig=signature(inventory(target,codec));
  let used=false;
  const summary=Object.freeze({mode,createdAt:source.createdAt,present:source.manifest.present,activeSeason:source.manifest.activeSeason,archivedSeasons:source.manifest.archivedSeasons,sets:plan.changes.filter(r=>r.data!==null).length,deletes:plan.changes.filter(r=>r.data===null).length,estimatedBytes:plan.estimated,changedPaths:Object.freeze(plan.changes.map(r=>r.path)),deletedPaths:Object.freeze(plan.changes.filter(r=>r.data===null).map(r=>r.path)),...(repair?{addedPaths:Object.freeze(plan.added),replacedPaths:Object.freeze(plan.replaced),keptDifferentPaths:Object.freeze(plan.keptDifferent)}:{})});
  return {summary,async createPreCopy(preCopyPassword){
    if(used||mode==='empty'||!plan.changes.length)fail('Kopia przed operacją nie jest dostępna.');
    const payload=mode==='repair'?repairSnapshot(targetSig):buildBusinessBackup(target.filter(r=>r.data!==null||FIXED.includes(r.path)),codec);
    return encryptBackupText(payload,preCopyPassword);
  },...(repair?{async createRepairPreCopy(preCopyPassword){
    if(used)fail('Podgląd został już wykorzystany.');
    return encryptBackupText(repairSnapshot(targetSig),preCopyPassword);
  }}:{}),async execute({confirm,maintenanceConfirmed,preCopyText,preCopyPassword}={}){
    if(used)fail('Podgląd został już wykorzystany.');
    if(confirm!=='PRZYWRÓĆ'||maintenanceConfirmed!==true)fail('Wymagane potwierdzenie i kontrolowane okno bez zapisów.');
    if(mode==='populated'&&plan.changes.length){
      const pre=parseBusinessBackup(await decryptBackupText(preCopyText,preCopyPassword),codec);
      if(signature(inventory(pre.rows,codec))!==targetSig)fail('Kopia przed odtworzeniem nie odpowiada stanowi celu.');
    }
    if(mode==='repair'&&plan.changes.length){
      if(await decryptBackupText(preCopyText,preCopyPassword)!==repairSnapshot(targetSig))
        fail('Kopia przed naprawą nie odpowiada stanowi celu.');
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
