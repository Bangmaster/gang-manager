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
const flag = (m,k) => !!m?.[k];
export function validateSmartImport(scan,current,now=Date.now()) {
  if (!record(scan) || scan.program!=="skaner-kart" || scan.wersja_importu!==1 || scan.zakres!=="zwykla" || scan.kompletny!==true || scan.gotowy_do_importu!==true || !Array.isArray(scan.niepotwierdzona_kolejnosc) || scan.niepotwierdzona_kolejnosc.length) fail("Raport niegotowy lub stary format. Użyj v0892 lub nowszego.");
  const base=scan.katalog_przed;
  if (!record(base)||!record(current)||!record(base.posiadane)||!record(base.duplikaty)||!record(scan.osoby)||!Array.isArray(scan.cel_id)||!scan.cel_id.length||typeof scan.pelny_gang!=="boolean") fail("Brak pełnego stanu sprzed skanu.");
  if (Object.values(base.posiadane).some(v=>v!==true)||Object.values(base.duplikaty).some(v=>v!==true)) fail("Nieprawidłowe flagi katalogu.");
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
    if (!record(o)||!b||!c||o.nazwa!==b.nazwa||!runOK(b.krag)||!runOK(c.krag||1)||b.krag!==(c.krag||1)||!runOK(o.run)||o.run<b.krag) fail("Niezgodny gracz lub krąg: "+id);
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
export function validateSmartWrites(scan,current,changes,runs,now=Date.now()) {
  validateSmartImport(scan,current,now);
  if (!Array.isArray(changes)||!Array.isArray(runs)) fail("Nieprawidłowy plan.");
  const desired = new Map(), expectedRuns=new Map();
  for (const [id,o] of Object.entries(scan.osoby)) {
    const b=scan.katalog_przed.czlonkowie.find(m=>String(m.id)===id);
    if (o.run>b.krag) expectedRuns.set(id,o.run);
    for(const d of Object.values(o.talie)) for(const k of d.karty) {
      const key=keyOf(id,d.talia_id,k.nazwa);
      desired.set(key,{id,mam:k.status==="posiada",dup:k.dup});
    }
  }
  const runIds=new Set(runs.map(r=>String(r.id)));
  for(const r of runs) {
    const id=String(r.id), o=scan.osoby[id], b=scan.katalog_przed.czlonkowie.find(m=>String(m.id)===id);
    if (!o||!b||expectedRuns.get(id)!==r.run||r.przed!==b.krag||r.nazwa!==o.nazwa||!Array.isArray(r.karty)||r.karty.length!==135) fail("Zmiana kręgu niezgodna ze skanem.");
    const seen=new Set();
    for(const c of r.karty) {
      const key=keyOf(id,c.taliaId,c.karta), k=desired.get(key);
      if(!k||k.id!==id||seen.has(key)||c.status!==(k.mam?"posiada":"brak")||c.nowyDup!==k.dup) fail("Reset kręgu niezgodny z raportem.");
      seen.add(key);
    }
  }
  for(const z of changes) {
    if(!record(z)||z.doc!=="zwykla"||!["posiadane","duplikaty"].includes(z.pole)) fail("Import główny nie może zmieniać eventu.");
    const k=desired.get(z.klucz);
    if(!k||String(z.kontrola?.osobaId)!==k.id||![true,null].includes(z.wart)||(z.wart===true)!==(z.pole==="posiadane"?k.mam:k.dup)||(expectedRuns.has(k.id)&&!runIds.has(k.id))) fail("Zmiana niezgodna z raportem.");
  }
  return true;
}
