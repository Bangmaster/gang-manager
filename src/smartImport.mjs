// SMART IMPORT 1.0: fail closed; this is a client-side integrity guard, not authorization.
const MAX_AGE = 30 * 60 * 1000;
const record = x => x !== null && typeof x === "object" && !Array.isArray(x);
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const fail = msg => { throw new Error("SMART IMPORT: " + msg); };
const time = x => typeof x === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(x) ? Date.parse(x) : NaN;
const keyOf = (id,deck,card) => `${id}_${deck}_${card}`;
const runOK = n => Number.isSafeInteger(n) && n >= 1 && n <= 1000;
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const ids = a => a.map(String).sort();
function roster(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.some(r => !record(r) || !["string","number"].includes(typeof r.id) || !String(r.id) || typeof r.nazwa !== "string" || !r.nazwa)) fail("Nieprawidłowy skład.");
  const pairs = rows.map(r => [String(r.id),r.nazwa]).sort((a,b)=>a[0].localeCompare(b[0]));
  if (new Set(pairs.map(r=>r[0])).size !== pairs.length) fail("Powtórzony gracz.");
  return pairs;
}
function decks(rows) {
  if (!Array.isArray(rows) || rows.length !== 15) fail("Wymagane 15 talii głównych.");
  const result = rows.map(d => {
    if (!record(d) || !["string","number"].includes(typeof d.id) || !String(d.id) || typeof d.nazwa !== "string" || !d.nazwa || !Number.isInteger(d.numer) || !Array.isArray(d.karty) || d.karty.length !== 9 || d.karty.some(k=>!record(k)||typeof k.nazwa!=="string"||!k.nazwa)||new Set(d.karty.map(k=>k.nazwa)).size!==9) fail("Nieprawidłowa talia.");
    return {id:String(d.id),numer:d.numer,nazwa:d.nazwa,karty:d.karty.map(k=>({nazwa:k.nazwa,typ:k.typ??null}))};
  }).sort((a,b)=>a.numer-b.numer);
  if (result.some((d,i)=>d.numer!==i+1) || new Set(result.map(d=>d.id)).size!==15) fail("Powtórzona talia.");
  return result;
}
const flag = (m,k) => record(m)&&own(m,k)&&m[k]===true;
const validFlags=m=>record(m)&&Object.values(m).every(v=>v===true);
const currentCircle=p=>own(p,"krag")?p.krag:1;
export function mainImportRevision(main){
  if(!record(main))fail("Brak kontekstu kolekcji.");
  if(!own(main,"eventImportRestoreRevision"))return null;
  const r=main.eventImportRestoreRevision;
  if(typeof r!=="string"||! /^[A-Za-z0-9]{20}$/.test(r))fail("Nieprawidłowy znacznik przywracania.");
  return r;
}
function validateCurrentFlags(main){
  // Missing legacy map is empty; an explicitly invalid map or entry is not.
  for(const field of ["posiadane","duplikaty"])if(own(main,field)&&!validFlags(main[field]))fail("Nieprawidłowe flagi kolekcji głównej.");
}
export function validateSmartImport(scan,current,now=Date.now()) {
  if (!record(scan) || scan.program!=="skaner-kart" || scan.wersja_importu!==1 || scan.zakres!=="zwykla" || scan.kompletny!==true || scan.gotowy_do_importu!==true || !Array.isArray(scan.niepotwierdzona_kolejnosc) || scan.niepotwierdzona_kolejnosc.length) fail("Raport niegotowy lub stary format. Użyj v0892 lub nowszego.");
  const base=scan.katalog_przed;
  if (!record(base)||!record(current)||!record(base.posiadane)||!record(base.duplikaty)||!record(scan.osoby)||!Array.isArray(scan.cel_id)||!scan.cel_id.length||typeof scan.pelny_gang!=="boolean") fail("Brak pełnego stanu sprzed skanu.");
  if (Object.values(base.posiadane).some(v=>v!==true)||Object.values(base.duplikaty).some(v=>v!==true)) fail("Nieprawidłowe flagi katalogu.");
  validateCurrentFlags(current);mainImportRevision(current);
  const catalogTime=time(base.data), reportTime=time(scan.data);
  if (!Number.isFinite(catalogTime)||!Number.isFinite(reportTime)||!Number.isFinite(now)||catalogTime>reportTime||reportTime>now) fail("Nieprawidłowy czas katalogu lub raportu.");
  const br=roster(base.czlonkowie), cr=roster(current.czlonkowie);
  if (!same(br,cr)) fail("Skład gangu zmienił się od pobrania katalogu.");
  const bd=decks(base.talie), cd=decks(current.talie);
  if (!same(bd,cd)) fail("Katalog talii zmienił się od pobrania.");
  const selected=ids(scan.cel_id), actual=Object.keys(scan.osoby).sort();
  if (new Set(selected).size!==selected.length||!same(selected,actual)||scan.pelny_gang!==(selected.length===br.length)) fail("Niekompletny zestaw graczy.");
  for (const id of selected) {
    const o=scan.osoby[id], b=base.czlonkowie.find(x=>String(x.id)===id), c=current.czlonkowie.find(x=>String(x.id)===id);
    if (!record(o)||!b||!c||o.nazwa!==b.nazwa||!runOK(b.krag)||!runOK(currentCircle(c))||b.krag!==currentCircle(c)||!runOK(o.run)||o.run<b.krag) fail("Niezgodny gracz lub krąg: "+id);
    const t=time(o.czas_skanu);
    if (!Number.isFinite(t)||t<catalogTime||t>reportTime||now-t>MAX_AGE||t-catalogTime>MAX_AGE||o.aktualnosc!=="aktualny") fail("Skan przeterminowany lub nieprawidłowy czas: "+o.nazwa);
    if (o.kontrola_licznika!=="zgodny"||!Number.isInteger(o.licznik_kart)||!Array.isArray(o.do_sprawdzenia)||o.do_sprawdzenia.length||!Array.isArray(o.brakuje)||o.brakuje.length||!record(o.talie)||Object.keys(o.talie).length!==bd.length) fail("Niezweryfikowana kolekcja: "+o.nazwa);
    let count=0;
    for (const d of bd) {
      const r=own(o.talie,d.id)?o.talie[d.id]:null;
      if (!record(r)||r.typ!=="zwykla"||String(r.talia_id)!==d.id||r.nazwa!==d.nazwa||!Array.isArray(r.karty)||r.karty.length!==d.karty.length) fail("Nieprawidłowa talia: "+o.nazwa);
      for (let i=0;i<d.karty.length;i++) {
        const k=r.karty[i], n=d.karty[i].nazwa, key=keyOf(id,d.id,n);
        if (!record(k)||k.nazwa!==n||!["posiada","brak"].includes(k.status)||typeof k.dup!=="boolean"||(k.status==="brak"&&k.dup)) fail("Nieprawidłowa karta: "+o.nazwa+" / "+n);
        if (flag(base.posiadane,key)!==flag(current.posiadane,key)||flag(base.duplikaty,key)!==flag(current.duplikaty,key)) fail("Kolekcja zmieniła się od pobrania katalogu: "+o.nazwa+" / "+n);
        if (k.status==="posiada") count++;
      }
    }
    if (count!==o.licznik_kart) fail("Niezgodny licznik: "+o.nazwa);
  }
  return true;
}
// Independent approved plan derived from the validated scanner report and its
// baseline. Main keeps its existing policy: only same-circle possession loss
// requires confirmation; skipping that loss keeps both flags unchanged.
export function mainImportManifest(scan,selection,revision=null){
  if(revision!==null&&(typeof revision!=="string"||! /^[A-Za-z0-9]{20}$/.test(revision)))fail("Nieprawidłowy znacznik zatwierdzenia.");
  const b=scan.katalog_przed,people=scan.osoby,selected=selection?.ids,consent=selection?.confirmedLosses;
  if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(id=>typeof id!=="string"||!own(people,id))||!Array.isArray(consent)||new Set(consent).size!==consent.length)fail("GUARD: nieprawidłowy zakres.");
  const members=roster(b.czlonkowie),catalog=decks(b.talie),allKeys=new Set(),eligible=new Set();
  for(const [id] of members)for(const d of catalog)for(const c of d.karty){
    const key=keyOf(id,d.id,c.nazwa);
    if(allKeys.has(key))fail("GUARD: kolizja klucza karty.");
    allKeys.add(key);
  }
  const slots=[],circles=[],changes=[],runs=[],excluded=[],skipped=[];
  for(const [id,o] of Object.entries(people)){
    if(!selected.includes(id)){excluded.push({id,nazwa:o.nazwa});continue;}
    const member=b.czlonkowie.find(p=>String(p.id)===id),before=member.krag,reset=o.run>before;
    circles.push({id,nazwa:o.nazwa,before,expected:o.run});
    const cards=[];
    for(const d of catalog)for(const k of o.talie[d.id].karty){
      const key=keyOf(id,d.id,k.nazwa),mam=flag(b.posiadane,key),dup=flag(b.duplikaty,key);
      let expected=k.status==="posiada",expectedDup=k.dup;
      const loss=!reset&&mam&&!expected;
      const item={id,nazwa:o.nazwa,talia:d.nazwa,karta:k.nazwa,key};
      if(loss)eligible.add(key);
      if(loss&&!consent.includes(key)){skipped.push({...item,scanStatus:"BRAK"});expected=mam;expectedDup=dup;}
      slots.push({...item,expected,expectedDup});
      if(reset)cards.push({taliaId:d.id,karta:k.nazwa,mam,dup,status:k.status,nowyDup:k.dup});
      for(const [pole,old,next] of [["posiadane",mam,expected],["duplikaty",dup,expectedDup]]){
        if(old!==next)changes.push({doc:"zwykla",pole,klucz:key,wart:next?true:null,przed:old,kontrola:{osobaId:id,osoba:o.nazwa,taliaId:d.id,karta:k.nazwa,mam,dup,krag:before}});
      }
    }
    if(reset)runs.push({id,nazwa:o.nazwa,przed:before,run:o.run,karty:cards});
  }
  if(consent.some(k=>typeof k!=="string"||!eligible.has(k)))fail("GUARD: nieprawidłowe potwierdzenie utraty.");
  const notScanned=members.filter(([id])=>!own(people,id)).map(([id,nazwa])=>({id,nazwa}));
  return {revision,members,catalog,ids:ids(selected),confirmedLosses:[...consent].sort(),slots,circles,changes,runs,excluded,notScanned,skipped,total:changes.length+runs.length};
}
const canonicalChanges=xs=>xs.map(z=>JSON.stringify([z.doc,z.pole,z.klucz,z.wart,z.przed,String(z.kontrola?.osobaId),z.kontrola?.osoba,String(z.kontrola?.taliaId),z.kontrola?.karta,z.kontrola?.mam,z.kontrola?.dup,z.kontrola?.krag])).sort();
const canonicalRuns=xs=>xs.map(r=>JSON.stringify([String(r.id),r.nazwa,r.przed,r.run,r.karty.map(c=>JSON.stringify([String(c.taliaId),c.karta,c.mam,c.dup,c.status,c.nowyDup])).sort()])).sort();
export function assertMainImportManifest(expected,submitted,changes,runs){
  if(!record(submitted)||!same(expected,submitted))fail("GUARD: zatwierdzony zakres nie odpowiada raportowi.");
  if(!Array.isArray(changes)||!Array.isArray(runs)||changes.some(z=>!record(z)||!record(z.kontrola))||runs.some(r=>!record(r)||!Array.isArray(r.karty)||r.karty.some(c=>!record(c))))fail("GUARD: nieprawidłowy plan zapisu.");
  if(!same(canonicalChanges(expected.changes),canonicalChanges(changes))||!same(canonicalRuns(expected.runs),canonicalRuns(runs)))fail("GUARD: niekompletny lub niezgodny plan zapisu.");
}
export function validateSmartWrites(scan,current,changes,runs,now=Date.now(),approval){
  validateSmartImport(scan,current,now);
  if(!record(approval)||!record(approval.selection))fail("GUARD: brak zatwierdzonego zakresu.");
  const expected=mainImportManifest(scan,approval.selection,mainImportRevision(current));
  assertMainImportManifest(expected,approval.manifest,changes,runs);
  return true;
}
export function compareMainImportReadback(manifest,main){
  const base={checkedSlots:manifest.slots.length,checkedCircles:manifest.circles.length,excluded:manifest.excluded,notScanned:manifest.notScanned,skipped:manifest.skipped,expectedOperations:manifest.total,mismatches:[]};
  try{
    if(!record(main)||mainImportRevision(main)!==manifest.revision||!same(roster(main.czlonkowie),manifest.members)||!same(decks(main.talie),manifest.catalog))fail("Katalog, skład lub przywracanie zmieniły się.");
    validateCurrentFlags(main);
    for(const c of manifest.circles)if(!runOK(currentCircle(main.czlonkowie.find(p=>String(p.id)===c.id))))fail("Nieprawidłowy krąg.");
  }catch{return {...base,status:"context_changed",checkedSlots:0,checkedCircles:0};}
  const status=(has,dup)=>dup?(has?"DUPLIKAT":"NIESPÓJNY DUPLIKAT"):has?"POSIADA":"BRAK";
  for(const c of manifest.slots){
    const has=flag(main.posiadane,c.key),dup=flag(main.duplikaty,c.key);
    if(has!==c.expected||dup!==c.expectedDup)base.mismatches.push({kind:"card",key:c.key,id:c.id,nazwa:c.nazwa,talia:c.talia,karta:c.karta,expected:status(c.expected,c.expectedDup),observed:status(has,dup)});
  }
  for(const c of manifest.circles){
    const actual=currentCircle(main.czlonkowie.find(p=>String(p.id)===c.id));
    if(actual!==c.expected)base.mismatches.push({kind:"circle",id:c.id,nazwa:c.nazwa,expected:c.expected,observed:actual});
  }
  return {...base,status:base.mismatches.length?"mismatch":"verified"};
}
export async function verifyMainImportServer(manifest,readSnapshot){
  try{
    const snap=await readSnapshot();
    if(!snap||snap.metadata?.fromCache!==false||snap.metadata?.hasPendingWrites!==false)throw Error("Niepotwierdzony odczyt.");
    return compareMainImportReadback(manifest,snap.exists()?snap.data():null);
  }catch{return {status:"unavailable",checkedSlots:0,checkedCircles:0,excluded:manifest.excluded,notScanned:manifest.notScanned,skipped:manifest.skipped,expectedOperations:manifest.total,mismatches:[]};}
}
