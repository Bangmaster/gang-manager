import { useState, useEffect, useMemo, useLayoutEffect } from "react";
import { subscribeSezonyGangow, subscribePorownanieSezon, zapiszGangPorownanie, usunGangPorownanie, pobierzKopieGangow, przywrocKopieGangowDoHistorii, zapiszDecyzjeNickow } from "./firebase";
import { withProtectedOperation } from "./versionGuard";
import { wolajGeminiObraz, nastepnyKlucz } from "./WalkiView";
import * as L from "./gangiLogika";
import { activeGangSelection, orderedGangSeries } from "./gangiColors";
import { useGangColors, GangColorLegend } from "./GangiColorControls";
import { GANGI_STYLES } from "./gangiStatsStyles";
import {odczytajZPonowieniami,odczytajPartieGangow} from "./gangiOcr";

// ============================================================
// PORÓWNANIE GANGÓW
// Admin wgrywa screeny listy członków (zakładka CZŁONKOWIE) obcych gangów i naszego.
// Każdy zestaw screenów = jedno "zdjęcie stanu" (data, moc, lista graczy z poziomami).
// ============================================================

const PROMPT_GANG = `Rozpoznaj ekran gangu z gry The Gang (zakładka CZŁONKOWIE).

NAGŁÓWEK (u góry):
- nazwa gangu (skopiuj DOKŁADNIE, razem ze znakami specjalnymi)
- dywizja (cyfra obok napisu DYWIZJA)
- moc gangu: liczba obok ikony mięśnia (np. 25266)
- liczba członków obok ikony postaci (np. 20/20)

LISTA CZŁONKÓW — każdy wiersz zawiera:
- miejsce (numer 1, 2, 3...)
- poziom gracza: liczba na dole avatara (np. 2084). To NAJWAŻNIEJSZA wartość — czytaj ją bardzo uważnie, cyfra po cyfrze
- nazwa gracza (skopiuj DOKŁADNIE, łącznie z prefiksem gangu i znakami specjalnymi, np. "THC☆Mr☆Burza"); jeśli czcionka jest ozdobna, zapisz najlepiej jak potrafisz
Ignoruj flagi, napisy BOSS / CPT, czas ostatniej aktywności i grafiki postaci.

Jeśli na screenie widać tylko fragment listy, zwróć tylko widocznych graczy. Nie wymyślaj brakujących nicków, poziomów ani nagłówków: dla nieczytelnej lub niewidocznej wartości zwróć null. Zachowaj widoczny numer miejsca nawet gdy nick jest nieczytelny. Mob oznacza puste miejsce: przepisz widoczny napis Mob i poziom bez zgadywania. Aplikacja sama sprawdzi, czy należy go pominąć.

Zwróć WYŁĄCZNIE JSON (bez markdown), liczby bez spacji:
{"gang":{"nazwa":"Happy☆Trip Cartel","dywizja":1,"moc":25266,"czlonkow":20,"max":20},"gracze":[{"miejsce":1,"nazwa":"SH2 giermek","poziom":2084}]}`;

const czekaj = (ms) => new Promise((r) => setTimeout(r, ms));

// zmniejsza obraz do rozsądnego rozmiaru i zamienia na JPEG (base64 bez nagłówka)
async function plikDoBase64(plik) {
  const url = URL.createObjectURL(plik);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const skala = Math.min(1, 1100 / img.width);
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * skala);
    c.height = Math.round(img.height * skala);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.92).split(",")[1];
  } finally { URL.revokeObjectURL(url); }
}

async function odczytajScreen(plik, onProgress) {
  let base64;
  try{base64=await plikDoBase64(plik);}catch{throw Error("Nie można otworzyć obrazu. Wybierz poprawny screen.");}
  return odczytajZPonowieniami(()=>wolajGeminiObraz(PROMPT_GANG,base64,"gangi-ocr"),nastepnyKlucz,czekaj,onProgress);
}

const fmt = (n) => (n == null || Number.isNaN(n) ? "—" : Math.round(n).toLocaleString("pl-PL"));
const fmtData = (ts) => new Date(ts).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit", year: "2-digit" });
const znak = (n) => (n > 0 ? "+" : n < 0 ? "−" : "");
const kolorDelta = (n) => (n > 0 ? "#0c6" : n < 0 ? "#f55" : "#888");
const fmtPct=n=>Number.isFinite(n)?znak(n)+Math.abs(n).toLocaleString("pl-PL",{minimumFractionDigits:2,maximumFractionDigits:2})+"%":"—";
const fmtLvl=n=>Number.isFinite(n)?n.toLocaleString("pl-PL",{maximumFractionDigits:1}):"—";
const fmtZmiana=n=>Number.isFinite(n)?znak(n)+fmt(Math.abs(n)):"—";
const opisDystansu=n=>!Number.isFinite(n)?"Brak wspólnego pomiaru":n===0?"Remis":n>0?fmt(n)+" lvl straty":fmt(-n)+" lvl przewagi";

const karta = { background: "rgba(0,0,0,0.25)", border: "1px solid var(--border)", borderRadius: 10, padding: 14, marginBottom: 14 };
const przycisk = (kolor, wyl) => ({ padding: "8px 14px", background: `rgba(${kolor},0.14)`, border: `1px solid rgba(${kolor},0.6)`, borderRadius: 8, color: `rgb(${kolor})`, fontWeight: "bold", cursor: wyl ? "default" : "pointer", fontSize: 12, opacity: wyl ? 0.5 : 1, ...(kolor === "255,215,0" ? { background: "var(--family-surface,rgba(255,215,0,0.14))", border: "1px solid var(--family-line,rgba(255,215,0,0.6))", color: "var(--family-tone,rgb(255,215,0))" } : {}) });
const pole = { padding: "6px 8px", background: "var(--card-solid)", border: "1px solid #333", borderRadius: 6, color: "var(--text)", fontSize: 12, boxSizing: "border-box" };

// ---------- wykres liniowy (SVG, bez bibliotek) ----------
function Wykres({ serie, wzgledne, selected }) {
  const W = 520, H = 300, L_ = 70, R_ = 20, T_ = 18, B_ = 36;
  const punkty = serie.flatMap((s) => s.punkty);
  if (punkty.length < 2) return <div style={{ fontSize: 12, color: "var(--muted)", padding: 20, textAlign: "center" }}>Za mało danych na wykres — potrzeba co najmniej dwóch zdjęć stanu.</div>;
  let x0 = Math.min(...punkty.map((p) => p.ts)), x1 = Math.max(...punkty.map((p) => p.ts));
  if (x0 === x1) x1 = x0 + 86400000;
  let y0 = Math.min(...punkty.map((p) => p.wartosc)), y1 = Math.max(...punkty.map((p) => p.wartosc));
  if (wzgledne) y0 = Math.min(y0, 0);
  if (y0 === y1) y1 = y0 + 1;
  const margines = (y1 - y0) * 0.08;
  y0 -= wzgledne ? 0 : margines; y1 += margines;
  const sx = (t) => L_ + ((t - x0) / (x1 - x0)) * (W - L_ - R_);
  const sy = (v) => T_ + (1 - (v - y0) / (y1 - y0)) * (H - T_ - B_);
  const siatka = [0, 1, 2, 3, 4].map((i) => y0 + ((y1 - y0) * i) / 4);
  const fmtY = (v) => (wzgledne ? `${v >= 0 ? "+" : ""}${v.toFixed(Math.abs(y1 - y0) < 10 ? 1 : 0)}%` : Math.round(v).toLocaleString("pl-PL"));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
      {siatka.map((v, i) => (
        <g key={i}>
          <line x1={L_} x2={W - R_} y1={sy(v)} y2={sy(v)} stroke="#2a2a3a" strokeWidth="1" />
          <text x={L_ - 6} y={sy(v) + 4} fill="#aaa" fontSize="14" textAnchor="end">{fmtY(v)}</text>
        </g>
      ))}
      {wzgledne && y0 < 0 && y1 > 0 && <line x1={L_} x2={W - R_} y1={sy(0)} y2={sy(0)} stroke="#555" strokeWidth="1.5" strokeDasharray="4 3" />}
      {[x0, (x0 + x1) / 2, x1].map((t, i) => (
        <text key={i} x={sx(t)} y={H - 10} fill="#aaa" fontSize="14" textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{fmtData(t)}</text>
      ))}
      {orderedGangSeries(serie,selected).map((s) => (
        <g key={s.id} data-gang-series={s.id} opacity={selected===null||selected===s.id?1:0.24}>
          <polyline fill="none" stroke={s.kolor} strokeWidth={selected===s.id?5:s.nasz?3.5:2} strokeLinejoin="round" points={s.punkty.map((p) => `${sx(p.ts)},${sy(p.wartosc)}`).join(" ")} />
          {s.punkty.map((p, i) => <circle key={i} cx={sx(p.ts)} cy={sy(p.wartosc)} r={selected===s.id?5:s.nasz?4:3} fill={s.kolor} />)}
        </g>
      ))}
    </svg>
  );
}

// ---------- podgląd i edycja odczytu przed zapisem ----------
function PodgladStanu({ podglad, setPodglad, gangi, onZapisz, onAnuluj, zapisuje }) {
  const [mimoBledow, setMimoBledow] = useState(false);
  const wybrany = podglad.gangId !== "nowy" ? gangi[podglad.gangId] : null;
  const poprzedni = useMemo(() => {
    if (!wybrany) return null;
    const s = L.posortowane(wybrany).filter((x) => x.data !== podglad.data);
    const przed = s.filter((x) => x.ts < L.dataNaTs(podglad.data));
    return przed.length ? przed[przed.length - 1] : null;
  }, [wybrany, podglad.data]);
  const kontrola = useMemo(() => L.sprawdzSnapshot({ moc: Number(podglad.moc) || null, liczba: Number(podglad.liczba) || null, gracze: podglad.gracze }, poprzedni), [podglad.moc, podglad.liczba, podglad.gracze, poprzedni]);
  const ustaw = (zmiany) => setPodglad((p) => ({ ...p, ...zmiany }));
  const ustawGracza = (idx, zmiany) => ustaw({ gracze: podglad.gracze.map((g, i) => (i === idx ? { ...g, ...zmiany } : g)) });
  const mozeZapisac = podglad.nazwa.trim() && L.dataNaTs(podglad.data) && podglad.gracze.length > 0 && kontrola.blokady.length===0 && (kontrola.bledy.length === 0 || mimoBledow);

  return (
    <div style={{ ...karta, border: "1px solid #4db8ff66" }}>
      <div style={{ fontSize: 13, fontWeight: "bold", color: "#4db8ff", marginBottom: 8 }}>🔎 Sprawdź odczyt przed zapisem</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <label style={{ fontSize: 11, color: "var(--muted)" }}>Gang<br />
          <select value={podglad.gangId} onChange={(e) => {
            const g = e.target.value === "nowy" ? null : gangi[e.target.value];
            ustaw({ gangId: e.target.value, ...(g ? { nazwa: g.nazwa } : {}) });
          }} style={{ ...pole, minWidth: 160 }}>
            <option value="nowy">➕ Nowy gang</option>
            {Object.values(gangi).map((g) => <option key={g.id} value={g.id}>{g.nasz ? "⭐ " : ""}{g.nazwa}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 11, color: "var(--muted)" }}>Nazwa gangu<br />
          <input value={podglad.nazwa} onChange={(e) => ustaw({ nazwa: e.target.value })} style={{ ...pole, width: 170 }} />
        </label>
        <label style={{ fontSize: 11, color: "var(--muted)" }}>Data screena<br />
          <input type="date" value={podglad.data} onChange={(e) => ustaw({ data: e.target.value })} style={pole} />
        </label>
        <label style={{ fontSize: 11, color: "var(--muted)" }}>Moc (nagłówek)<br />
          <input type="number" value={podglad.moc ?? ""} onChange={(e) => ustaw({ moc: e.target.value })} style={{ ...pole, width: 90 }} />
        </label>
        <label style={{ fontSize: 11, color: "var(--muted)" }}>Członków<br />
          <input type="number" value={podglad.liczba ?? ""} onChange={(e) => ustaw({ liczba: e.target.value })} style={{ ...pole, width: 60 }} />
        </label>
      </div>
      {podglad.gangId === "nowy" && (
        <label style={{ fontSize: 12, color: "#ffd700", display: "block", marginBottom: 8 }}>
          <input type="checkbox" checked={podglad.nasz} onChange={(e) => ustaw({ nasz: e.target.checked })} /> To jest NASZ gang (porównujemy do niego pozostałe)
        </label>
      )}
      {podglad.uwagi.map((u, i) => <div key={i} style={{ fontSize: 11, color: "#fa0", marginBottom: 3 }}>⚠️ {u}</div>)}
      <div style={{ fontSize: 12, margin: "6px 0", color: kontrola.zgodnaSuma === true ? "#0c6" : kontrola.zgodnaSuma === false ? "#f55" : "#fa0" }}>
        Suma poziomów graczy: <b>{fmt(kontrola.sumaLvl)}</b>{podglad.moc ? <> · moc w nagłówku: <b>{fmt(Number(podglad.moc))}</b> {kontrola.zgodnaSuma ? "✅ zgadza się" : "❌ różnica " + znak(kontrola.sumaLvl - Number(podglad.moc)) + fmt(Math.abs(kontrola.sumaLvl - Number(podglad.moc)))}</> : null}
      </div>
      {kontrola.blokady.map((b,i)=><div role="alert" key={"block"+i} style={{fontSize:12,color:"#ff7777",marginBottom:4}}>⛔ {b}</div>)}
      {kontrola.bledy.map((b, i) => <div key={i} style={{ fontSize: 11, color: "#f55", marginBottom: 3 }}>❌ {b}</div>)}
      {kontrola.ostrzezenia.map((b, i) => <div key={i} style={{ fontSize: 11, color: "#fa0", marginBottom: 3 }}>⚠️ {b}</div>)}
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr style={{ color: "var(--muted)", textAlign: "left" }}><th style={{ padding: 4 }}>#</th><th>Nick</th><th>Poziom</th><th></th></tr></thead>
          <tbody>
            {podglad.gracze.map((g, i) => (
              <tr key={i} style={{ background: kontrola.podejrzane.has(g.m) ? "rgba(255,170,0,0.12)" : "transparent" }}>
                <td style={{ padding: 3, color: "var(--family-muted,#888)" }}>{g.m}</td>
                <td><input aria-label={"Nick gracza "+g.m} aria-invalid={!g.n.trim()} placeholder="Uzupełnij nick" value={g.n} onChange={(e) => ustawGracza(i, { n: e.target.value })} style={{ ...pole, width: "100%", minWidth: 130, ...(!g.n.trim()?{border:"2px solid #f55"}:{}) }} /></td>
                <td><input type="number" min={1} step={1} aria-label={"Poziom gracza "+g.m} aria-invalid={!Number.isSafeInteger(g.l)||g.l<=0} value={g.l} onChange={(e) => ustawGracza(i, { l: Number(e.target.value) || 0 })} style={{ ...pole, width: 80, ...(!Number.isSafeInteger(g.l)||g.l<=0?{border:"2px solid #f55"}:{}) }} /></td>
                <td><button onClick={() => ustaw({ gracze: podglad.gracze.filter((_, k) => k !== i) })} style={{ background: "none", border: "none", color: "#f5544488", cursor: "pointer" }}>🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={() => ustaw({ gracze: [...podglad.gracze, { m: podglad.gracze.length + 1, n: "", l: 0 }] })} style={{ ...przycisk("150,150,150"), marginTop: 6, padding: "4px 10px" }}>+ dodaj gracza</button>
      {kontrola.bledy.length > 0 && kontrola.blokady.length===0 && (
        <label style={{ fontSize: 11, color: "#fa0", display: "block", marginTop: 10 }}>
          <input type="checkbox" checked={mimoBledow} onChange={(e) => setMimoBledow(e.target.checked)} /> Zapisz mimo błędów (wiem, że dane mogą być niepełne)
        </label>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button onClick={() => onZapisz(kontrola)} disabled={!mozeZapisac || zapisuje} style={{ ...przycisk("0,200,100", !mozeZapisac || zapisuje), flex: 1 }}>{zapisuje ? "⏳ Zapisuję..." : "✅ Zapisz zdjęcie stanu"}</button>
        <button onClick={onAnuluj} style={przycisk("255,85,85")}>Anuluj</button>
      </div>
    </div>
  );
}

function DystansGangow({d,own}){
  if(own)return null;
  return <section className="gs-gap-box" aria-label="Dystans FAMILY do rywala">
    <strong>Dystans FAMILY do rywala</strong>
    {!d?<div>Brak wspólnych pomiarów w tym okresie.</div>:<>
      <div>{d.od} — {d.do} · {d.liczba} wspólnych pomiarów</div>
      <div>Na początku: <b>{opisDystansu(d.poczatkowy)}</b></div>
      <div>Ostatni wspólny: <b>{opisDystansu(d.aktualny)}</b></div>
      <div>Zmiana na korzyść FAMILY: <b style={{color:kolorDelta(d.poprawa)}}>{fmtZmiana(d.poprawa)}{d.poprawa==null?" (potrzeba kolejnego pomiaru)":" lvl"}</b></div>
    </>}
  </section>;
}

function WeryfikacjaNickow({gang,odTs,roznica,onDecyzja}){
 const [busy,setBusy]=useState(false),[info,setInfo]=useState(""),[date,setDate]=useState(""),[old,setOld]=useState(""),[next,setNext]=useState("");
 const events=useMemo(()=>L.zmianyDoWeryfikacji(gang,odTs),[gang,odTs]);
 const plan=useMemo(()=>L.planDopasowan(gang),[gang]);
 const decisions=gang.decyzjeNickow||[];
 const step=events.find(e=>String(e.do)===date);
 const submit=async(a,b,typ)=>{
   if(!onDecyzja||busy)return;
   setInfo("");
   try{
     const proposed=L.zmienDecyzjeNickow(gang,a,b,typ);
     const before=L.wzrostOrganiczny(gang)?.delta,after=L.wzrostOrganiczny({...gang,decyzjeNickow:proposed})?.delta;
     const action=typ==="same"?"Ta sama osoba":typ==="different"?"Różni gracze":"Cofnij decyzję";
     if(!window.confirm(action+": "+a+" ↔ "+b+"? Decyzja dla całego sezonu tego gangu. Przyrost organiczny: "+fmt(before)+" → "+fmt(after)+" lvl. Oryginalne pomiary bez zmian."))return;
     setBusy(true);await onDecyzja(a,b,typ);setInfo("Decyzja zapisana. Statystyki przeliczone po synchronizacji.");setOld("");setNext("");
   }catch(e){setInfo("Nie zapisano decyzji: "+e.message);}finally{setBusy(false);}
 };
 const actions=(a,b)=><div className="gs-review-actions"><button disabled={busy} onClick={()=>submit(a,b,"same")}>Ta sama osoba</button><button disabled={busy} onClick={()=>submit(a,b,"different")}>Różni gracze</button></div>;
 const evidence=n=>{const h=L.historiaWariantu(gang,n);return h.length?fmtData(h[0].ts)+" · "+fmt(h[0].l)+" → "+fmtData(h[h.length-1].ts)+" · "+fmt(h[h.length-1].l)+" ("+h.length+" odczytów)":"Brak odczytów";};
 if(!roznica.niepewne.length&&!decisions.length&&!plan.auto.length&&!events.length)return null;
 return <details className="gs-review" style={{marginBottom:8}}>
   <summary>⚠ Niepewne dopasowania ({roznica.niepewne.length}){decisions.length?" · decyzje: "+decisions.length:""}</summary>
   <p>HYBRID 3.0: automatyczne dopasowania są wyliczane, nie zapisywane. Nie doliczamy wzrostu z nierozstrzygniętych odczytów. Zmiany składu nie muszą oznaczać transferu.</p>
   {info&&<div role="status">{info}</div>}
   {roznica.niepewne.map((x,i)=><div className="gs-review-item" key={i}>
      <strong>{fmtData(x.od)} → {fmtData(x.do)}</strong>
      <div>{x.a.join(" / ")} → {x.b.join(" / ")} ({x.typ==="kolizja"?"powielony nick":"możliwa literówka"})</div>
      {x.typ==="nick"&&<><div>Poziomy: {fmt(x.lvlA)} → {fmt(x.lvlB)}</div><small>{x.a[0]}: {evidence(x.a[0])}</small><small>{x.b[0]}: {evidence(x.b[0])}</small>{onDecyzja&&actions(x.a[0],x.b[0])}</>}
   </div>)}
   {plan.auto.length>0&&<div className="gs-review-item"><strong>Automatyczne dopasowania ({plan.auto.length})</strong>{plan.auto.map((a,i)=><div key={i} className="gs-review-decision"><span>{a.a} ↔ {a.b} · {a.kind==="tag"?"wzorzec tagu":a.kind==="unicode"?"podobne znaki":"powtarzalna literówka"}</span>{onDecyzja&&actions(a.a,a.b)}</div>)}</div>}
   {events.length>0&&<div className="gs-review-item">
      <strong>Ręczny wybór z rotacji</strong><small>Sprawdź pary, których OCR nie rozpoznał jako podobne.</small>
      <label>Data pomiaru<select aria-label="Data do weryfikacji" value={date} onChange={e=>{setDate(e.target.value);setOld("");setNext("");}} style={pole}><option value="">Wybierz datę</option>{events.map(e=><option key={e.do} value={e.do}>{fmtData(e.od)} → {fmtData(e.do)}</option>)}</select></label>
      {step&&<><label>Poprzedni nick<select aria-label="Poprzedni nick" value={old} onChange={e=>setOld(e.target.value)} style={pole}><option value="">Wybierz gracza</option>{step.odeszli.map((p,i)=><option key={i} value={i}>{p.n} ({p.l})</option>)}</select></label>
      <label>Nowy odczyt<select aria-label="Nowy odczyt nicku" value={next} onChange={e=>setNext(e.target.value)} style={pole}><option value="">Wybierz gracza</option>{step.nowi.map((p,i)=><option key={i} value={i}>{p.n} ({p.l})</option>)}</select></label>
      {old!==""&&next!==""&&step.odeszli[old]&&step.nowi[next]&&<><small>{evidence(step.odeszli[old].n)}</small><small>{evidence(step.nowi[next].n)}</small>{onDecyzja&&actions(step.odeszli[old].n,step.nowi[next].n)}</>}</>}
   </div>}
   {decisions.length>0&&<div className="gs-review-item"><strong>Zapisane decyzje</strong>{decisions.map((d,i)=><div key={i} className="gs-review-decision">
     <span>{d.nickA} ↔ {d.nickB}: {d.typ==="same"?"ta sama osoba":"różni gracze"}{plan.blokady.includes(d)?" · ⚠ blokada konfliktu":""}</span>
     {onDecyzja&&<button disabled={busy} onClick={()=>submit(d.nickA,d.nickB,"undo")}>Cofnij decyzję</button>}
   </div>)}</div>}
 </details>;
}

// ---------- szczegóły jednego gangu ----------
function SzczegolyGangu({ gang, odTs, isAdmin, onUsunSnapshot, onUsunGang, onOznaczNasz, onDecyzja }) {
  const [tryb, setTryb] = useState("okres");
  const s = L.posortowane(gang);
  const ostatni = s[s.length - 1];
  const wOkresie = s.filter((x) => odTs == null || x.ts >= odTs);
  // „okres”: od pierwszego zdjęcia w wybranym okresie do ostatniego; „ostatni”: tylko dwa ostatnie zdjęcia
  const poprz = tryb === "okres" ? (wOkresie.length > 1 ? wOkresie[0] : null) : (s.length > 1 ? s[s.length - 2] : null);
  const roznica = ostatni && poprz ? L.sledzGraczy(gang,poprz.ts) : null;
  const aktualni=roznica?.wiersze.filter(r=>r.aktywny)||[];
  return (
    <div style={{ background: "rgba(0,0,0,0.2)", borderRadius: 8, padding: 10, marginTop: 8 }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            <button onClick={() => setTryb("okres")} style={{ ...przycisk("150,150,150"), padding: "4px 10px", opacity: tryb === "okres" ? 1 : 0.5 }}>cały okres</button>
            <button onClick={() => setTryb("ostatni")} style={{ ...przycisk("150,150,150"), padding: "4px 10px", opacity: tryb === "ostatni" ? 1 : 0.5 }}>ostatni krok</button>
          </div>
      {roznica ? (
        <div style={{ fontSize: 12, marginBottom: 10 }}>
          <div style={{ marginBottom: 6 }}>
            Zmiana {fmtData(poprz.ts)} → {fmtData(ostatni.ts)}: moc <b style={{ color: kolorDelta(roznica.deltaMoc) }}>{znak(roznica.deltaMoc)}{fmt(Math.abs(roznica.deltaMoc))}</b>
          </div>
          <div style={{margin:"8px 0",fontWeight:"bold"}}>Przyrost całego gangu: <b style={{color:"#0c6"}}>+{fmt(roznica.wiersze.reduce((sum,r)=>sum+r.delta,0))} lvl</b></div>
          <div style={{fontSize:12,marginBottom:8}}>Wkład obecnego składu: <b>+{fmt(aktualni.reduce((sum,r)=>sum+r.delta,0))} lvl</b></div>
          <div style={{fontSize:11,color:"var(--muted)",marginBottom:8}}>Tabela pokazuje tylko obecny skład z ostatniego pomiaru. Wcześniejszy wkład byłych członków pozostaje w historycznym wzroście gangu. Poziomy wniesione przy wejściu lub powrocie nie są przyrostem. „Było” i „Jest” to pierwszy i ostatni odczyt, nie zawsze ich różnica jest równa przyrostowi.</div>
          {(roznica.nowi.length>0||roznica.odeszli.length>0)&&<details style={{marginBottom:8}}>
            <summary style={{cursor:"pointer",color:"var(--accent)"}}>Zmiany składu: +{roznica.nowi.length} / −{roznica.odeszli.length} (odczyty)</summary>
            {roznica.nowi.map((x,i)=><div key={"in"+i} style={{color:"#0c6",overflowWrap:"anywhere"}}>+ {fmtData(x.ts)} · {x.n} ({fmt(x.l)}){x.niepewny?" ?":""}</div>)}
            {roznica.odeszli.map((x,i)=><div key={"out"+i} style={{color:"#f55",overflowWrap:"anywhere"}}>− {fmtData(x.ts)} · {x.n} ({fmt(x.l)}){x.niepewny?" ?":""}</div>)}
          </details>}
          <WeryfikacjaNickow gang={gang} odTs={poprz.ts} roznica={roznica} onDecyzja={onDecyzja}/>
          <table className="gs-player-table" style={{width:"100%",borderCollapse:"collapse",fontSize:11,marginTop:6}}>
            <thead><tr style={{color:"var(--muted)",textAlign:"left"}}><th>Gracz</th><th>Było</th><th>Jest</th><th>Przyrost</th></tr></thead>
            <tbody>{[...aktualni].sort((a,b)=>b.delta-a.delta).map(z=><tr key={z.id}>
              <td style={{padding:"5px 3px",overflowWrap:"anywhere"}}>{z.nick}
                <small style={{display:"block",fontSize:10,lineHeight:1.35,color:z.dolaczyl?"#4db8ff":"#0c6"}}>{z.dolaczyl?"Dołączył · "+fmtData(z.od):"Aktywny"}{z.powroty?" · powrót ×"+z.powroty:""}</small>
                {!z.pewne&&<small style={{display:"block",fontSize:10,color:"#fa0"}}>Niepewny odczyt / nick</small>}
              </td>
              <td>{z.bylo==null?"—":fmt(z.bylo)}</td><td>{z.jest==null?"—":fmt(z.jest)}</td>
              <td style={{color:kolorDelta(z.delta),fontWeight:"bold"}}>{z.liczbaKrokow?znak(z.delta)+fmt(z.delta):"—"}</td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : <>
        <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>{tryb==="okres"&&s.length>1?"Za mało pomiarów w wybranym okresie. Wybierz wcześniejszą datę.":"Jedno zdjęcie stanu — po kolejnym wgraniu zobaczysz zmiany."}</div>
        {ostatni&&(ostatni.gracze||[]).length>0&&<div style={{marginBottom:10}}>
          <div style={{fontSize:12,fontWeight:"bold",marginBottom:4}}>Skład z ostatniego pomiaru · {fmtData(ostatni.ts)} · {ostatni.gracze.length} graczy</div>
          <table aria-label="Skład z ostatniego pomiaru" className="gs-player-table" style={{width:"100%",borderCollapse:"collapse",fontSize:11,marginTop:6,tableLayout:"fixed"}}>
            <thead><tr style={{color:"var(--muted)",textAlign:"left"}}><th style={{width:28}}>#</th><th>Gracz</th><th style={{width:64,textAlign:"right"}}>Poziom</th></tr></thead>
            <tbody>{[...ostatni.gracze].sort((a,b)=>a.m-b.m).map((z,i)=><tr key={i}>
              <td>{z.m}</td><td style={{padding:"5px 3px",overflowWrap:"anywhere"}}>{z.n||"Brak nicku"}</td><td style={{textAlign:"right"}}>{Number.isFinite(z.l)&&z.l>0?fmt(z.l):"—"}</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </>}
      <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>Historia zdjęć stanu:</div>
      {[...s].reverse().map((x, i, arr) => {
        const nastepny = arr[i + 1];
        const d = nastepny ? L.mocSnapshotu(x) - L.mocSnapshotu(nastepny) : null;
        return (
          <div key={x.data} className="gs-history-row">
            <span>{fmtData(x.ts)}</span>
            <span>{fmt(L.mocSnapshotu(x))}</span>
            <span style={{ color: d == null ? "var(--family-muted,#555)" : kolorDelta(d) }}>{d == null ? "" : `${znak(d)}${fmt(Math.abs(d))}`}</span>
            <span style={{ color: "var(--family-muted,#555)", fontSize: 10 }}>{(x.gracze || []).length} graczy</span>
            {isAdmin && <button onClick={() => onUsunSnapshot(x.data)} style={{ marginLeft: "auto", background: "none", border: "none", color: "#f5544488", cursor: "pointer" }}>🗑</button>}
          </div>
        );
      })}
      {isAdmin && (
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          {!gang.nasz && <button onClick={onOznaczNasz} style={przycisk("255,215,0")}>⭐ To nasz gang</button>}
          <button onClick={onUsunGang} style={przycisk("255,85,85")}>🗑 Usuń gang i całą historię</button>
        </div>
      )}
    </div>
  );
}

// ---------- pojedynki: miejsce 1 vs miejsce 1, 2 vs 2... ----------
// Pary tworzy aktualne miejsce w rankingu (wg poziomu). Przyrost „Δ” należy do OSOBY (dopasowanej po nicku
// między zdjęciami stanu), a nie do miejsca — dzięki temu zamiana miejsc i rotacja nie psują wyniku.
function Pojedynki({ nasz, rywal, odTs }) {
  const sn = (g) => L.posortowane(g);
  const ostN = sn(nasz).slice(-1)[0], ostR = sn(rywal).slice(-1)[0];
  if (!ostN || !ostR) return null;
  const rank = (s) => [...(s.gracze || [])].sort((a, b) => b.l - a.l);
  const prN = L.przyrostyGraczy(nasz, odTs), prR = L.przyrostyGraczy(rywal, odTs);
  const a = rank(ostN), b = rank(ostR);
  const n = Math.max(a.length, b.length);
  const info = (g, pr) => {
    if (!g) return null;
    if (!pr) return { delta: null, ruch: 0, nowy: false, pewne: true };
    const m=pr.mapaPoMiejscu[String(g.m)];
    if(m)return {delta:m.delta,ruch:0,miejsceStart:m.miejsceStart,nowy:m.nowy,pewne:m.pewne,powroty:m.powroty};
    return {delta:null,ruch:0,nowy:false,pewne:false};
  };
  const wiersze = [];
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    const ix = info(x, prN), iy = info(y, prR);
    if (ix && ix.miejsceStart) ix.ruch = ix.miejsceStart - (i + 1);
    if (iy && iy.miejsceStart) iy.ruch = iy.miejsceStart - (i + 1);
    wiersze.push({ i: i + 1, x, y, ix, iy });
  }
  const wygrane = wiersze.filter((w) => w.x && w.y && w.x.l > w.y.l).length;
  const przegrane = wiersze.filter((w) => w.x && w.y && w.x.l < w.y.l).length;
  const komorka = (ii) => {
    if (!ii) return null;
    if(ii.delta==null)return <span style={{color:"#4db8ff"}}>{ii.nowy?"nowy · brak kolejnego pomiaru":"brak danych"}{ii.pewne?"":" ?"}</span>;
    return <span style={{color:kolorDelta(ii.delta)}}>{znak(ii.delta)}{fmt(Math.abs(ii.delta))}{ii.nowy?" · nowy":""}{ii.powroty?" · powrót":""}{ii.pewne?"":" ?"}</span>;
  };
  const ruch = (ii) => (ii && ii.ruch > 0 ? <span title={`awans o ${ii.ruch} w rankingu od początku okresu`} style={{ color: "#0c6" }}> ▲{ii.ruch}</span> : ii && ii.ruch < 0 ? <span title={`spadek o ${-ii.ruch} w rankingu od początku okresu`} style={{ color: "#f55" }}> ▼{-ii.ruch}</span> : null);
  const maDane = (prN && prN.od < ostN.ts) || (prR && prR.od < ostR.ts);
  return (
    <div style={karta}>
      <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--accent)", marginBottom: 4 }}>⚔️ Pojedynki: miejsce do miejsca</div>
      <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 8 }}>
        {nasz.nazwa} ({fmtData(ostN.ts)}) vs {rywal.nazwa} ({fmtData(ostR.ts)}). Wyżej u nas: <b style={{ color: "#0c6" }}>{wygrane}</b>, wyżej u nich: <b style={{ color: "#f55" }}>{przegrane}</b>.
        {maDane ? " Przyrost to udokumentowany wzrost podczas członkostwa, również dla nowych graczy; „?” oznacza niepewny odczyt. ▲▼ pokazuje zmianę miejsca od początku okresu." : " Przyrost pojawi się po kolejnym zdjęciu stanu."}
      </div>
      <div className="gs-duels">
        {wiersze.map(w=>{
          const r=w.x&&w.y?w.x.l-w.y.l:null;
          return <article key={w.i} className="gs-duel-card">
            <div className="gs-duel-header"><b>Miejsce #{w.i}</b><span style={{color:r==null?"var(--muted)":kolorDelta(r)}}>{r==null?"Brak porównania":"Różnica: "+znak(r)+fmt(Math.abs(r))+" lvl"}</span></div>
            <div className="gs-duel-pair">
              {[[w.x,w.ix,"FAMILY"],[w.y,w.iy,"Rywal"]].map(([player,inf,label])=><div key={label} className="gs-duel-player">
                <small>{label}</small><b>{player?.n||"—"}{ruch(inf)}</b>
                <strong>{player?fmt(player.l)+" lvl":"—"}</strong>
                {inf&&(inf.delta!=null||inf.nowy)&&<span>Przyrost: {komorka(inf)}</span>}
              </div>)}
            </div>
          </article>;
        })}
      </div>
    </div>
  );
}

// ---------- krzywa dzwonowa poziomów w gangu ----------
function KrzywaDzwonowa({ gang }) {
  const [wybrany, setWybrany] = useState("");
  const s = L.posortowane(gang);
  const ost = s[s.length - 1];
  const gracze = ost ? ost.gracze || [] : [];
  if (gracze.length < 3) return null;
  const lv = gracze.map((g) => g.l);
  const sr = lv.reduce((a, b) => a + b, 0) / lv.length;
  const sd = Math.sqrt(lv.reduce((a, b) => a + (b - sr) ** 2, 0) / lv.length) || 1;
  const W = 640, H = 220, P = 24;
  const xmin = sr - 3.2 * sd, xmax = sr + 3.2 * sd;
  const sx = (v) => P + ((v - xmin) / (xmax - xmin)) * (W - 2 * P);
  const gest = (v) => Math.exp(-0.5 * ((v - sr) / sd) ** 2);
  const sy = (g) => H - 34 - g * (H - 70);
  const pkt = [];
  for (let i = 0; i <= 80; i++) { const v = xmin + ((xmax - xmin) * i) / 80; pkt.push(`${sx(v)},${sy(gest(v))}`); }
  const sel = gracze.find((g) => g.n === wybrany);
  const z = sel ? (sel.l - sr) / sd : null;
  const wyzej = sel ? gracze.filter((g) => g.l < sel.l).length : 0;
  const opis = z == null ? "" : z > 1.5 ? "🚀 daleko ponad średnią gangu" : z > 0.5 ? "💪 powyżej średniej" : z > -0.5 ? "😐 idealnie w środku dzwonu" : z > -1.5 ? "🐌 poniżej średniej" : "🦥 ogon rozkładu";
  return (
    <div style={karta}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--accent)" }}>🔔 Krzywa dzwonowa</div>
        <select value={wybrany} onChange={(e) => setWybrany(e.target.value)} style={pole}>
          <option value="">— wybierz gracza —</option>
          {gracze.map((g) => <option key={g.n} value={g.n}>{g.n}</option>)}
        </select>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        <polyline fill="rgba(255,215,0,0.12)" stroke="#ffd700" strokeWidth="2.5" points={`${sx(xmin)},${sy(0)} ${pkt.join(" ")} ${sx(xmax)},${sy(0)}`} />
        <line x1={sx(sr)} x2={sx(sr)} y1={sy(1)} y2={sy(0)} stroke="#888" strokeDasharray="4 3" />
        <text x={sx(sr)} y={H - 6} fill="#888" fontSize="10" textAnchor="middle">średnia {fmt(sr)}</text>
        {gracze.map((g, i) => <circle key={i} cx={sx(g.l)} cy={sy(0) - 6 - (i % 3) * 8} r="4" fill={g.n === wybrany ? "#ff4d6d" : "#4db8ff"} opacity={g.n === wybrany ? 1 : 0.7} />)}
        {sel && <text x={Math.min(Math.max(sx(sel.l), 60), W - 60)} y={sy(gest(sel.l)) - 8} fill="#ff4d6d" fontSize="12" fontWeight="bold" textAnchor="middle">{sel.n}</text>}
      </svg>
      {sel ? (
        <div style={{ fontSize: 12, marginTop: 6 }}>
          <b>{sel.n}</b>: lvl {fmt(sel.l)}, odchylenie od średniej {z >= 0 ? "+" : ""}{z.toFixed(2)} σ, wyprzedza {wyzej} z {gracze.length - 1} osób — {opis}
        </div>
      ) : <div style={{ fontSize: 11, color: "var(--family-muted,#666)", marginTop: 6 }}>Wybierz zastępcę z listy, żeby zobaczyć, gdzie siedzi na dzwonie 😄</div>}
    </div>
  );
}

const liveSubscriptions = {seasons:subscribeSezonyGangow,season:subscribePorownanieSezon};
export default function GangiView({ isAdmin, subscriptions=liveSubscriptions, onEditionState }) {
  const [index, setIndex] = useState(null);
  const [wybrany, setWybrany] = useState("");
  const [blad, setBlad] = useState("");
  const [widokRankingu,setWidokRankingu]=useState("lista");
  const [kopiaBusy,setKopiaBusy] = useState(false);
  const [kopiaInfo,setKopiaInfo] = useState("");
  useLayoutEffect(()=>{onEditionState?.("backup",kopiaBusy,false);return ()=>onEditionState?.("backup",false,false);},[onEditionState,kopiaBusy]);
  useEffect(()=>subscriptions.seasons(x=>{setIndex(x);setBlad("");},e=>{setIndex(null);setBlad(e.message);}),[subscriptions]);
  const archiwum = index?.historia.find(s=>s.id===wybrany);
  const sezon = archiwum?.id || index?.aktywny;
  const eksportuj = async () => {
    if(kopiaBusy)return;
    setKopiaBusy(true);setKopiaInfo("");
    try {
      const kopia=await pobierzKopieGangow();
      const url=URL.createObjectURL(new Blob([JSON.stringify(kopia,null,2)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download="family-gangi-"+new Date(kopia.data).toISOString().slice(0,10)+".json";
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setKopiaInfo("Kopia bieżących i historycznych statystyk przygotowana.");
    } catch(e) {setKopiaInfo("Błąd kopii: "+e.message);}
    finally {setKopiaBusy(false);}
  };
  const importuj = async e => {
    const plik=e.target.files?.[0];e.target.value="";
    if(!plik||kopiaBusy)return;
    if(plik.size>20*1024*1024){setKopiaInfo("Plik przekracza 20 MB.");return;}
    setKopiaBusy(true);setKopiaInfo("");
    try {
      const kopia=JSON.parse(await plik.text());
      if(!window.confirm("Dodać dane z tej kopii jako dodatkowe sezony w historii? Bieżące dane i istniejące archiwum pozostaną bez zmian."))return;
      const n=await withProtectedOperation(()=>przywrocKopieGangowDoHistorii(kopia));
      setKopiaInfo(n ? "Odzyskano sezonów: "+n : "Brak nowych sezonów w kopii.");
    } catch(e){setKopiaInfo("Nie przywrócono kopii: "+e.message);}
    finally{setKopiaBusy(false);}
  };
  return <div className="family-gangi-view">
    <style data-family-gangi-styles>{GANGI_STYLES}</style>
    <div style={{...karta,display:"flex",gap:8,flexWrap:"wrap"}}>
      <button aria-pressed={!wybrany} style={{...przycisk("255,215,0"),minHeight:44}} onClick={()=>setWybrany("")}>⚔️ Aktualny sezon</button>
      <button aria-pressed={!!wybrany} style={{...przycisk("255,215,0"),minHeight:44}} onClick={()=>setWybrany(index?.historia[0]?.id || "historia")}>📚 Historia sezonów</button>
      {!!wybrany && !!index?.historia.length && <select aria-label="Wybierz zakończony sezon" value={archiwum?.id || ""} onChange={e=>setWybrany(e.target.value)} style={{...pole,width:"100%",minHeight:44}}>
        <option value="" disabled>Wybierz sezon</option>
        {index.historia.map(s=><option key={s.id} value={s.id}>{new Date(s.zakonczono).toLocaleString("pl-PL")} · {s.gangow} gangów{s.odzyskany?" · kopia":""}</option>)}
      </select>}
    </div>
    {isAdmin&&index&&<details style={karta}>
      <summary style={{cursor:"pointer",minHeight:32,color:"var(--accent)"}}>💾 Kopia statystyk GANGI</summary>
      <p style={{fontSize:12,color:"var(--muted)"}}>Kopia wszystkich sezonów. Możesz wybrać także pełny backup JSON zawierający GANGI. Przywracanie dodaje odzyskane dane do historii, nie nadpisuje aktywnego sezonu.</p>
      <button disabled={kopiaBusy} onClick={eksportuj} style={{...przycisk("77,184,255",kopiaBusy),minHeight:44,width:"100%"}}>Pobierz kopię JSON</button>
      <label style={{display:"block",fontSize:12,marginTop:10}}>Odzyskaj do historii z pliku JSON
        <input aria-label="Odzyskaj kopię GANGI do historii" type="file" accept=".json,application/json" disabled={kopiaBusy} onChange={importuj} style={{...pole,display:"block",width:"100%",boxSizing:"border-box",marginTop:5}}/>
      </label>
      {kopiaBusy&&<div role="status">Przetwarzanie…</div>}
      {kopiaInfo&&<div role="status" style={{fontSize:12,marginTop:8}}>{kopiaInfo}</div>}
    </details>}
    {blad ? <div role="alert">{blad}</div> : !index ? <div>Ładowanie sezonów…</div> :
      wybrany && !archiwum ? <div style={karta}>Brak zakończonych sezonów lub wybierz sezon z listy.</div> :
      <GangiSezon key={(archiwum?"archive:":"active:")+sezon} sezon={sezon} archiwalny={!!archiwum} isAdmin={isAdmin&&!archiwum} canReview={isAdmin} subscriptions={subscriptions} onEditionState={onEditionState} widokRankingu={widokRankingu} setWidokRankingu={setWidokRankingu}/>}
  </div>;
}

function GangiSezon({ isAdmin, canReview, sezon, archiwalny, subscriptions, widokRankingu, setWidokRankingu, onEditionState }) {
  const [gangi, setGangi] = useState({});
  const [gotowe, setGotowe] = useState(false);
  const [blad, setBlad] = useState("");
  const [pliki, setPliki] = useState([]);
  const [odczytyCache,setOdczytyCache]=useState([]);
  const [bledyOcr,setBledyOcr]=useState([]);
  const [analizuje, setAnalizuje] = useState(false);
  const [postep, setPostep] = useState("");
  const [podglad, setPodglad] = useState(null);
  const [zapisuje, setZapisuje] = useState(false);
  const editionBusy=analizuje||zapisuje, editionDirty=pliki.length>0||!!podglad;
  useLayoutEffect(()=>{onEditionState?.("season",editionBusy,editionDirty);return ()=>onEditionState?.("season",false,false);},[onEditionState,editionBusy,editionDirty]);
  const [okresOd, setOkresOd] = useState("");
  const [wzgledne, setWzgledne] = useState(true);
  const [otwarty, setOtwarty] = useState(null);
  const [rywalId, setRywalId] = useState("");
  const [sortowanie,setSortowanie]=useState("tempo");
  const [metrykiListy,setMetrykiListy]=useState("rozwoj");

  useEffect(() => subscriptions.season(sezon, archiwalny, x=>{setGangi(x);setGotowe(true);setBlad("");}, e=>{setGotowe(false);setBlad(e.message);}), [sezon,archiwalny,subscriptions]);

  const lista = useMemo(() => Object.values(gangi), [gangi]);
  const colorState=useGangColors(lista,"new",sezon);
  const colors=colorState.colors;
  const [highlight,setHighlight]=useState(null);
  const odTs = okresOd ? L.dataNaTs(okresOd) : null;
  const najnowszyTs = useMemo(() => Math.max(0, ...lista.flatMap((g) => L.posortowane(g).map((s) => s.ts))), [lista]);

  const wiersze = useMemo(() => lista.map((g) => {
    const s = L.posortowane(g);
    const ost = s[s.length - 1];
    return { g, kolor: colors.get(g.id), moc: ost ? L.mocSnapshotu(ost) : null, ostTs: ost?.ts, zdjec: s.length, w: L.wzrostOrganiczny(g, odTs), net:L.zmianaRzeczywista(g,odTs), czlonkow: ost ? (ost.gracze || []).length : 0, poziomy:L.statystykiPoziomow(ost) };
  }).sort((a, b) => (b.moc || 0) - (a.moc || 0)), [lista, odTs, colors]);

  const serie = useMemo(() => wiersze.map((w) => ({ id: w.g.id, nasz: w.g.nasz, kolor: w.kolor, nazwa: w.g.nazwa, punkty: wzgledne ? L.serieOrganiczna(w.g, odTs) : L.serieDoWykresu(w.g, odTs, false) })).filter((s) => s.punkty.length > 0), [wiersze, odTs, wzgledne]);

  const selected=activeGangSelection(serie,highlight);
  const nasz = wiersze.find((w) => w.g.nasz);
  const rywale = wiersze.filter((w) => !w.g.nasz && w.w);
  const sredniaRywali = rywale.length ? rywale.reduce((s, w) => s + w.w.pctNaTydzien, 0) / rywale.length : null;
  const ranking=L.sortujStatystykiGangow(wiersze.filter(w=>w.w),"tempo");
  const miejsceTempa=nasz?.w?ranking.findIndex(w=>w.g.nasz)+1:null;
  const posortowane=L.sortujStatystykiGangow(wiersze,sortowanie);
  const miejsce=(w,i)=>Number.isFinite(L.wartoscRankingu(w,sortowanie))?"#"+(i+1):"—";
  const dystanse=useMemo(()=>Object.fromEntries(wiersze.filter(w=>nasz&&!w.g.nasz).map(w=>[w.g.id,L.dystansDoRywala(nasz.g,w.g,odTs)])),[wiersze,nasz,odTs]);

  const analizuj = async () => {
    if (!isAdmin || !gotowe || !pliki.length || analizuje) return;
    setAnalizuje(true);setBledyOcr([]);
    try{
      const {odczyty,bledy}=await odczytajPartieGangow(pliki,odczytyCache,odczytajScreen,setPostep);
      setOdczytyCache(odczyty);setBledyOcr(bledy);
      if(bledy.length)return; // Never review/save only the successful part of a failed batch.
      const scal=L.scalOdczyty(odczyty);
      const istn=L.znajdzGang(gangi,scal.nazwa);
      setPodglad({
        gangId:istn?istn.id:"nowy",nazwa:istn?istn.nazwa:scal.nazwa,nasz:false,
        data:L.dzisiajISO(),moc:scal.moc,liczba:scal.liczba,dywizja:scal.dywizja,
        gracze:scal.gracze,uwagi:scal.uwagi,
      });
      setPliki([]);setOdczytyCache([]);
    }catch(e){setBledyOcr([{i:null,komunikat:"Nie udało się przygotować odczytu. Wybierz screeny ponownie."}]);}
    finally{setPostep("");setAnalizuje(false);}
  };

  const zapisz = async (kontrola) => {
    if (!isAdmin || !gotowe || zapisuje || !podglad) return;
    if(L.sprawdzSnapshot({moc:Number(podglad.moc)||null,liczba:Number(podglad.liczba)||null,gracze:podglad.gracze}).blokady.length){alert("Uzupełnij brakujące nicki i poziomy.");return;}
    setZapisuje(true);
    const istn = podglad.gangId !== "nowy" ? gangi[podglad.gangId] : null;
    const ts = L.dataNaTs(podglad.data);
    const snap = {
      data: podglad.data, ts, moc: Number(podglad.moc) || null, mocZLvl: kontrola.sumaLvl, dywizja: podglad.dywizja || null,
      liczba: Number(podglad.liczba) || podglad.gracze.length,
      gracze: podglad.gracze.map((g, i) => ({ m: i + 1, n: g.n.trim(), l: g.l })),
      zgodnaSuma: kontrola.zgodnaSuma === true,
    };
    const id = istn ? istn.id : `${L.normNazwa(podglad.nazwa).slice(0, 24) || "gang"}_${Date.now().toString(36)}`;
    const poprzednie = (istn?.snapshoty || []).filter((x) => x.data !== snap.data);
    const gang = { ...(istn||{}), id, nazwa: podglad.nazwa.trim(), nasz: istn ? !!istn.nasz : !!podglad.nasz, snapshoty: [...poprzednie, snap].sort((a, b) => a.ts - b.ts) };
    // tylko jeden gang może być "nasz"
    const ok = await withProtectedOperation(()=>zapiszGangPorownanie(gang, sezon, istn || null));
    setZapisuje(false);
    if (ok) { setPodglad(null); setOtwarty(id); } else alert("❌ Sezon lub dane zmieniły się albo zapis nie powiódł się. Sprawdź aktualne dane przed ponowieniem.");
  };

  const usunSnapshot = async (g, data) => {
    if(!isAdmin||!gotowe)return;
    if (!window.confirm(`Usunąć zdjęcie stanu z ${data} (${g.nazwa})?`)) return;
    const reszta = g.snapshoty.filter((x) => x.data !== data);
    const ok = await withProtectedOperation(()=>!reszta.length ? usunGangPorownanie(g.id,sezon,g) : zapiszGangPorownanie({...g,snapshoty:reszta},sezon,g));
    if (!ok) alert("Nie zapisano zmiany. Sprawdź aktualny sezon i dane.");
  };

  const usunGang = async (g) => {
    if(!isAdmin||!gotowe)return;
    if (!window.confirm(`Usunąć gang „${g.nazwa}” razem z całą historią (${g.snapshoty.length} zdjęć stanu)? Tego nie da się cofnąć.`)) return;
    const ok=await withProtectedOperation(()=>usunGangPorownanie(g.id,sezon,g));
    if(ok)setOtwarty(null);else alert("Nie usunięto gangu. Sprawdź aktualne dane.");
  };

  const oznaczNasz = async (g) => {
    if(!isAdmin||!gotowe)return;
    const ok=await withProtectedOperation(()=>zapiszGangPorownanie({...g,nasz:true},sezon,g));
    if(!ok)alert("Nie zapisano zmiany. Sprawdź aktualne dane.");
  };

  const zapiszDecyzje=(w,a,b,typ)=>{
    if(!canReview||!gotowe)throw Error("Brak uprawnień lub aktualnych danych.");
    return withProtectedOperation(()=>(subscriptions.decision||zapiszDecyzjeNickow)(w.g.id,sezon,archiwalny,w.g,a,b,typ));
  };
  const ustawOkres = (dni) => {
    if (!dni) { setOkresOd(""); return; }
    const t = new Date(najnowszyTs - dni * 86400000);
    const p = (x) => String(x).padStart(2, "0");
    setOkresOd(`${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`);
  };

  if(blad)return <div role="alert" style={karta}>{blad}</div>;
  if(!gotowe)return <div style={karta}>Ładowanie statystyk…</div>;
  return (
    <div>
      {archiwalny&&<div style={karta}>🔒 Zakończony sezon · tylko odczyt pomiarów{canReview?" (można zatwierdzać dopasowania nicków)":""}</div>}
      <div style={{ ...karta, background: "var(--family-surface,rgba(255,215,0,0.05))", border: "1px solid #b8860b55" }}>
        <div style={{ fontSize: 15, fontWeight: "bold", color: "var(--accent)", marginBottom: 4 }}>📈 Porównanie gangów</div>
        <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.6 }}>
          {archiwalny ? "Historyczne pomiary gangów. " : "Wgrywaj screeny listy członków (zakładka CZŁONKOWIE) top gangów oraz naszego, mniej więcej raz w tygodniu. "}Moc gangu to suma poziomów graczy —
          aplikacja sprawdza to przy każdym zdjęciu stanu i pokazuje, jak szybko rośniemy względem rywali.
        </div>
      </div>

      {isAdmin && !podglad && (
        <div style={karta}>
          <div style={{ fontSize: 13, fontWeight: "bold", color: "#4db8ff", marginBottom: 6 }}>📤 Nowe zdjęcie stanu gangu</div>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 8 }}>Wgraj 2–3 screeny jednego gangu (miejsca 1–20 w całości). Kolejność dowolna.</div>
          <input type="file" accept="image/*" multiple disabled={analizuje} onChange={(e) => {setPliki([...e.target.files]);setOdczytyCache([]);setBledyOcr([]);}}
            style={{ width: "100%", padding: 8, background: "var(--card-solid)", border: "1px solid var(--family-line,#333)", borderRadius: 6, color: "#fff", fontSize: 12, boxSizing: "border-box" }} />
          <button onClick={analizuj} disabled={!pliki.length || analizuje} style={{ ...przycisk("77,184,255", !pliki.length || analizuje), width: "100%", marginTop: 8 }}>
            {analizuje ? "⏳ Analizuję..." : bledyOcr.length ? "🔄 Ponów nieudane odczyty" : `🤖 Odczytaj ${pliki.length || ""} ${pliki.length === 1 ? "screen" : "screeny"}`}
          </button>
          {postep && <div role="status" style={{ fontSize: 11, color: "#4db8ff", marginTop: 6 }}>{postep}</div>}
          {bledyOcr.length>0&&<div role="alert" style={{fontSize:12,color:"#ff7777",marginTop:8}}>Zachowano {odczytyCache.filter(Boolean).length} z {pliki.length} odczytów. Ponów tylko nieudane screeny lub wybierz pliki od nowa.{bledyOcr.map((b,i)=><div key={i}>{b.i===null?"":("Screen "+(b.i+1)+": ")}{b.komunikat}</div>)}</div>}
        </div>
      )}

      {podglad && <PodgladStanu podglad={podglad} setPodglad={setPodglad} gangi={gangi} onZapisz={zapisz} onAnuluj={() => setPodglad(null)} zapisuje={zapisuje} />}

      {lista.length === 0 ? (
        <div style={{ textAlign: "center", padding: 30, color: "var(--family-muted,#666)", fontSize: 13 }}>{archiwalny ? "Brak zapisanych pomiarów w tym sezonie." : "Brak danych nowego sezonu. Wgraj pierwszy screen gangu (najlepiej od razu naszego i 2–3 gangów do porównania)."}</div>
      ) : (
        <>
          <div style={karta}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>Okres od:</span>
              <input type="date" value={okresOd} onChange={(e) => setOkresOd(e.target.value)} style={pole} />
              {[[0, "od początku"], [7, "7 dni"], [14, "14 dni"], [30, "30 dni"]].map(([d, t]) => (
                <button key={d} onClick={() => ustawOkres(d)} style={{ ...przycisk("150,150,150"), padding: "4px 10px" }}>{t}</button>
              ))}
            </div>
            {nasz&&<section className="gs-summary" aria-label="Podsumowanie FAMILY">
              <div className="gs-title">⭐ {nasz.g.nazwa}</div>
              <div className="gs-metrics">
                <div><small>Tempo wzrostu / tydz.</small><strong style={{color:"#ffd700"}}>{fmtPct(nasz.w?.pctNaTydzien)}</strong><small>{miejsceTempa?miejsceTempa+". z "+ranking.length+" gangów":"Potrzeba kolejnego pomiaru"}</small></div>
                <div><small>Wzrost w okresie</small><strong style={{color:kolorDelta(nasz.w?.pct)}}>{fmtPct(nasz.w?.pct)}</strong><small>{nasz.w?znak(nasz.w.delta)+fmt(Math.abs(nasz.w.delta))+" lvl":"—"}</small></div>
                <div><small>Aktualna moc</small><strong>{fmt(nasz.moc)}</strong><small>{wiersze.findIndex(w=>w.g.nasz)+1}. wg mocy</small></div>
                <div><small>Mediana / średnia lvl</small><strong>{fmtLvl(nasz.poziomy.mediana)}</strong><small>Średnia: {fmtLvl(nasz.poziomy.srednia)}</small></div>
                <div><small>Rzeczywista zmiana mocy</small><strong style={{color:kolorDelta(nasz.net?.delta)}}>{fmtZmiana(nasz.net?.delta)}</strong><small>{fmtPct(nasz.net?.pct)} · z rotacją</small></div>
              </div>
              {nasz.w&&sredniaRywali!=null&&<div className="gs-benchmark">Średnie tempo rywali: <b>{fmtPct(sredniaRywali)} / tydz.</b><br/>FAMILY {nasz.w.pctNaTydzien>=sredniaRywali?"szybciej":"wolniej"} o <b style={{color:kolorDelta(nasz.w.pctNaTydzien-sredniaRywali)}}>{Math.abs(nasz.w.pctNaTydzien-sredniaRywali).toLocaleString("pl-PL",{minimumFractionDigits:2,maximumFractionDigits:2})} p.p. tygodniowo</b></div>}
            </section>}
            <div className="gs-ranking-head">
              <div className="gs-title">🏆 Ranking obserwowanych gangów</div>
              <label>Sortuj według
                <select aria-label="Sortuj gangi" value={sortowanie} onChange={e=>setSortowanie(e.target.value)} style={pole}>
                  <option value="tempo">Tempa wzrostu (% / tydz.)</option>
                  <option value="moc">Aktualnej mocy</option>
                  <option value="mediana">Mediany poziomów</option>
                  <option value="srednia">Średniego poziomu</option>
                  <option value="przyrost">Przyrostu organicznego lvl</option>
                  <option value="zmianaMocy">Rzeczywistej zmiany mocy</option>
                </select>
              </label>
            </div>
            <div className="gs-view-switch" role="group" aria-label="Widok rankingu">
              <button type="button" aria-pressed={widokRankingu==="lista"} onClick={()=>setWidokRankingu("lista")}>☰ Lista</button>
              <button type="button" aria-pressed={widokRankingu==="karty"} onClick={()=>setWidokRankingu("karty")}>▦ Karty</button>
            </div>
            {widokRankingu==="lista"?<><div className="gs-view-switch gs-metric-switch" role="group" aria-label="Metryki listy">
              <button type="button" aria-pressed={metrykiListy==="rozwoj"} onClick={()=>setMetrykiListy("rozwoj")}>Rozwój</button>
              <button type="button" aria-pressed={metrykiListy==="moc"} onClick={()=>setMetrykiListy("moc")}>Moc i dystans</button>
            </div><div className="gs-quick" aria-label="Szybkie porównanie gangów">
              <div className="gs-quick-head gs-quick-grid" aria-hidden="true">
                <span>Gang</span>{metrykiListy==="rozwoj"?<><span>Tempo / tydz.<br/>Wzrost %</span><span>Moc<br/>Przyrost org.</span><span>Mediana<br/>Średnia lvl</span></>:<><span>Tempo / tydz.<br/>Przyrost org.</span><span>Moc<br/>Zmiana mocy</span><span>Strata FAMILY*<br/>Zysk dystansu</span></>}
              </div>
              {posortowane.map((w,i)=>{
                const open=otwarty===w.g.id,d=dystanse[w.g.id];
                return <div key={w.g.id} className={"gs-quick-item"+(w.g.nasz?" gs-quick-own":"")}>
                  <button type="button" className="gs-quick-grid gs-quick-row" aria-expanded={open} aria-label={"Szczegóły gangu "+w.g.nazwa} onClick={()=>setOtwarty(open?null:w.g.id)}>
                    <span className="gs-quick-name"><small>{miejsce(w,i)} <span className="gs-dot" style={{background:w.kolor}}/></small><strong>{w.g.nasz?"⭐ ":""}{w.g.nazwa}</strong></span>
                    <span className="gs-quick-values"><b aria-label="Tempo tygodniowe" style={{color:kolorDelta(w.w?.pctNaTydzien)}}>{fmtPct(w.w?.pctNaTydzien)}</b><span aria-label={metrykiListy==="rozwoj"?"Wzrost w okresie":"Przyrost organiczny"} style={{color:kolorDelta(metrykiListy==="rozwoj"?w.w?.pct:w.w?.delta)}}>{metrykiListy==="rozwoj"?fmtPct(w.w?.pct):fmtZmiana(w.w?.delta)}</span></span>
                    <span className="gs-quick-values"><b aria-label="Aktualna moc">{fmt(w.moc)}</b><span aria-label={metrykiListy==="rozwoj"?"Przyrost poziomów":"Rzeczywista zmiana mocy"} style={{color:kolorDelta(metrykiListy==="rozwoj"?w.w?.delta:w.net?.delta)}}>{fmtZmiana(metrykiListy==="rozwoj"?w.w?.delta:w.net?.delta)}</span></span>
                    {metrykiListy==="rozwoj"?<span className="gs-quick-values"><b aria-label="Mediana poziomów">{fmtLvl(w.poziomy.mediana)}</b><span aria-label="Średni poziom">{fmtLvl(w.poziomy.srednia)}</span></span>:<span className="gs-quick-values" title={d?d.od+" → "+d.do:"Brak wspólnych dat"}><b aria-label="Strata FAMILY do rywala">{w.g.nasz?"—":fmtZmiana(d?.aktualny)}</b><span aria-label="Zmiana dystansu na korzyść FAMILY" style={{color:kolorDelta(d?.poprawa)}}>{fmtZmiana(d?.poprawa)}</span></span>}
                  </button>
                  {open&&<div className="gs-quick-detail"><div className="gs-meta"><span>{w.poziomy.liczba} odczytanych poziomów · {w.zdjec} pomiarów</span><span>Ostatni: {w.ostTs?fmtData(w.ostTs):"—"}</span><span>Rotacja: {w.w?"+"+w.w.nowi+" / −"+w.w.odeszli:"—"}</span><span>Przyrost lvl / tydz.: {w.w?fmt(w.w.naTydzien):"—"}</span></div>
                    <DystansGangow d={d} own={w.g.nasz}/>
                    <SzczegolyGangu gang={w.g} odTs={odTs} isAdmin={isAdmin} onDecyzja={canReview?(a,b,typ)=>zapiszDecyzje(w,a,b,typ):undefined} onUsunSnapshot={data=>usunSnapshot(w.g,data)} onUsunGang={()=>usunGang(w.g)} onOznaczNasz={()=>oznaczNasz(w.g)}/>
                  </div>}
                </div>;
              })}
              <div className="gs-quick-note">Kliknij gang, aby rozwinąć szczegóły. Górna i dolna wartość odpowiadają etykietom w nagłówku.{metrykiListy==="moc"?" * Dodatnia strata = rywal prowadzi, ujemna = FAMILY prowadzi. Dystans tylko ze wspólnych dat pomiaru; dodatni zysk oznacza poprawę pozycji FAMILY. Daty w szczegółach.":""}</div>
            </div></>:<div className="gs-ranking">
              {posortowane.map((w,i)=>{
                const open=otwarty===w.g.id;
                const metric=[{label:"Tempo / tydz.",value:fmtPct(w.w?.pctNaTydzien),color:kolorDelta(w.w?.pctNaTydzien)},{label:"Wzrost w okresie",value:fmtPct(w.w?.pct),color:kolorDelta(w.w?.pct)},{label:"Aktualna moc",value:fmt(w.moc)},{label:"Przyrost lvl",value:w.w?znak(w.w.delta)+fmt(Math.abs(w.w.delta)):"—",color:kolorDelta(w.w?.delta)},{label:"Mediana lvl",value:fmtLvl(w.poziomy.mediana)},{label:"Średni lvl",value:fmtLvl(w.poziomy.srednia)},{label:"Zmiana mocy",value:fmtZmiana(w.net?.delta),color:kolorDelta(w.net?.delta)}];
                return <article key={w.g.id} className={"gs-gang"+(w.g.nasz?" gs-own":"")}>
                  <button type="button" className="gs-gang-toggle" aria-expanded={open} aria-label={"Szczegóły gangu "+w.g.nazwa} onClick={()=>setOtwarty(open?null:w.g.id)}>
                    <span className="gs-rank">{miejsce(w,i)}</span><span className="gs-dot" style={{background:w.kolor}}/><strong>{w.g.nasz?"⭐ ":""}{w.g.nazwa}</strong><span aria-hidden="true">{open?"−":"+"}</span>
                  </button>
                  <div className="gs-metrics">{metric.map(m=><div key={m.label}><small>{m.label}</small><strong style={{color:m.color}}>{m.value}</strong></div>)}</div>
                  <div className="gs-meta">
                    <span>{w.poziomy.liczba} odczytanych poziomów · {w.zdjec} pomiarów</span><span>Ostatni: {w.ostTs?fmtData(w.ostTs):"—"}</span>
                    <span>Rotacja: {w.w?"+"+w.w.nowi+" / −"+w.w.odeszli:"—"}</span>
                    <span>Przyrost lvl / tydz.: {w.w?fmt(w.w.naTydzien):"—"}</span>
                  </div>
                  {open&&<><DystansGangow d={dystanse[w.g.id]} own={w.g.nasz}/><SzczegolyGangu gang={w.g} odTs={odTs} isAdmin={isAdmin} onDecyzja={canReview?(a,b,typ)=>zapiszDecyzje(w,a,b,typ):undefined}
                    onUsunSnapshot={data=>usunSnapshot(w.g,data)} onUsunGang={()=>usunGang(w.g)} onOznaczNasz={()=>oznaczNasz(w.g)}/></>}
                </article>;
              })}
            </div>}
            <details className="gs-explain"><summary>Jak czytać statystyki?</summary>
              <p><b>Tempo / tydz.</b> to wzrost procentowy przeliczony na 7 dni; pozwala porównać różne odstępy między pomiarami.</p>
              <p><b>Wzrost w okresie</b> to skumulowany wzrost organiczny. <b>Przyrost lvl</b> sumuje udokumentowane przyrosty między kolejnymi pomiarami także u nowych i byłych graczy. Poziomy wniesione przy dołączeniu lub powrocie nie są wzrostem. Dopiski BOSS/CPT są pomijane przy identyfikacji, a niepewne zmiany nicku nie zwiększają wyniku. Rotacja oznacza zmiany widoczne w odczytach, nie zawsze rzeczywiste odejścia.</p>
              <p><b>Rzeczywista zmiana mocy</b> to różnica między pierwszą i ostatnią zmierzoną mocą w wybranym okresie, razem z transferami. <b>Dystans</b> porównuje moce FAMILY i rywala tylko w dniach wspólnych pomiarów, bez szacowania brakujących dni. Wyniki mogą dotyczyć krótszego okresu niż ranking.</p>
              <p><b>Mediana</b> to środkowy poziom (średnia dwóch środkowych przy parzystej liczbie graczy). <b>Średni lvl</b> to średnia arytmetyczna odczytanych poziomów. Obie dotyczą ostatniego pomiaru, nie całego okresu. Niepełna lista może zniekształcić wynik.</p>
              <p>Ranking obejmuje wyłącznie obserwowane gangi, nie wszystkie gangi w grze. Moc i poziomy pochodzą z ostatnich pomiarów, które mogą mieć różne daty.</p>
            </details>
          </div>

          <div style={karta}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
              <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--accent)" }}>Wzrost i moc w czasie</div>
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => setWzgledne(true)} style={{ ...przycisk("150,150,150", false), padding: "4px 10px", opacity: wzgledne ? 1 : 0.5 }}>Wzrost organiczny %</button>
                <button onClick={() => setWzgledne(false)} style={{ ...przycisk("150,150,150", false), padding: "4px 10px", opacity: wzgledne ? 0.5 : 1 }}>moc</button>
              </div>
            </div>
            <Wykres serie={serie} wzgledne={wzgledne} selected={selected} />
            <GangColorLegend series={serie} selected={selected} onSelect={setHighlight} colorState={colorState} isAdmin={isAdmin}/>
            <div style={{ fontSize: 10, color: "var(--family-muted,#555)", marginTop: 6 }}>{wzgledne ? "Wykres „wzrost %” pokazuje skumulowany wzrost organiczny od początku okresu (bez rotacji składu) — pozwala uczciwie porównać gangi o bardzo różnej mocy." : "Wykres „moc” pokazuje bezwzględną siłę gangów."}</div>
          </div>

          {nasz && lista.length > 1 && (
            <>
              <div style={{ ...karta, marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>Porównaj nasz gang 1:1 z: </span>
                <select aria-label="Porównaj nasz gang 1:1" value={rywalId} onChange={(e) => setRywalId(e.target.value)} style={{...pole,maxWidth:"100%"}}>
                  <option value="">— wybierz gang —</option>
                  {lista.filter((g) => !g.nasz).map((g) => <option key={g.id} value={g.id}>{g.nazwa}</option>)}
                </select>
              </div>
              {rywalId && gangi[rywalId] && <Pojedynki nasz={nasz.g} rywal={gangi[rywalId]} odTs={odTs} />}
            </>
          )}
          {nasz && <KrzywaDzwonowa gang={nasz.g} />}

        </>
      )}
    </div>
  );
}
