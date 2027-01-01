import { useState, useEffect, useMemo, useLayoutEffect, useRef, useCallback } from "react";
import { gangiClassicStorage } from "./firebase";
import { withProtectedOperation, pendingConfirmationWrites } from "./versionGuard";
import { wolajGeminiObraz, nastepnyKlucz } from "./WalkiView";
import * as L from "./gangiClassicLogika";
import { ktoToJest, nickiZOdczytu, oddzielGracza, polaczGraczy, poprawNick, reczniePolaczeni, rozlaczGracza } from "./gangiNicki.mjs";
import { activeGangSelection, orderedGangSeries } from "./gangiColors";
import { useGangColors, GangColorLegend } from "./GangiColorControls";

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
- nick: ta sama nazwa zapisana zwykłymi literami, BEZ przedrostka (tagu) gangu wspólnego dla większości graczy i bez ozdób, serc, gwiazdek i emoji. Ozdobne litery zamień na zwykłe, które przypominają, np. "✨XY✨ ₳Đ₳₥ ✨" → "ADAM", "HeⓇ☠️Mαяεk☠️" → "Marek", "q77ⓉⓄⓂⒺⓀq" → "TOMEK". Polskie litery (ą, ć, ę, ł, ń, ó, ś, ź, ż) i cyfry zostaw: "Świerszcz" to nie "Swierszcz"
  Przekreślone i ozdobne znaki: ₮ Ŧ τ = T (nigdy F), ł ɨ ι w nicku z wielkich liter = I (nigdy L), ₱ = P, Ø σ = O, Ɽ Я = R, ₳ Λ α = A, Ɇ Σ ε = E, ₴ = S, ₦ И η = N, ₵ ¢ = C, Ʉ = U, ₭ = K, ℓ = l. Nick to zwykle imię, ksywka albo słowo, więc wybierz odczyt, który ma sens, np. "₳₦ł₮₳" → "ANITA", nie "ANLFA"
Ignoruj flagi, napisy BOSS / CPT, napisy na ramkach avatarów (np. HACIENDA, CARTEL, CIRCUS), czas ostatniej aktywności i grafiki postaci.

Jeśli na screenie widać tylko fragment listy, zwróć tylko widocznych graczy.

Zwróć WYŁĄCZNIE JSON (bez markdown), liczby bez spacji:
{"gang":{"nazwa":"Happy☆Trip Cartel","dywizja":1,"moc":25266,"czlonkow":20,"max":20},"gracze":[{"miejsce":1,"nazwa":"SH2 giermek","nick":"giermek","poziom":2084}]}`;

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
  const base64 = await plikDoBase64(plik);
  let blad = "";
  for (let proba = 0; proba < 3; proba++) {
    try {
      const odp = await wolajGeminiObraz(PROMPT_GANG, base64);
      if (!odp.ok) {
        const t = await odp.text();
        blad = `Błąd ${odp.status}: ${String(t).slice(0, 120)}`;
        nastepnyKlucz();
        if (proba < 2) { onProgress?.(`${blad} — ponawiam za 8 s...`); await czekaj(8000); }
        continue;
      }
      const dane = await odp.json();
      let tekst = (dane.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
      tekst = tekst.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
      const wynik = JSON.parse(tekst);
      nastepnyKlucz();
      return wynik;
    } catch (e) {
      blad = e.message;
      nastepnyKlucz();
      if (proba < 2) { onProgress?.(`Błąd odczytu (${blad}) — ponawiam za 8 s...`); await czekaj(8000); }
    }
  }
  throw new Error(blad || "Nie udało się odczytać screena");
}

const fmt = (n) => (n == null || Number.isNaN(n) ? "—" : Math.round(n).toLocaleString("pl-PL"));
const fmtData = (ts) => new Date(ts).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit", year: "2-digit" });
const znak = (n) => (n > 0 ? "+" : n < 0 ? "−" : "");
const kolorDelta = (n) => (n > 0 ? "#0c6" : n < 0 ? "#f55" : "#888");

const karta = { background: "rgba(0,0,0,0.25)", border: "1px solid var(--border)", borderRadius: 10, padding: 14, marginBottom: 14 };
const przycisk = (kolor, wyl) => ({ padding: "8px 14px", background: `rgba(${kolor},0.14)`, border: `1px solid rgba(${kolor},0.6)`, borderRadius: 8, color: `rgb(${kolor})`, fontWeight: "bold", cursor: wyl ? "default" : "pointer", fontSize: 12, opacity: wyl ? 0.5 : 1, ...(kolor === "255,215,0" ? { background: "var(--family-surface,rgba(255,215,0,0.14))", border: "1px solid var(--family-line,rgba(255,215,0,0.6))", color: "var(--family-tone,rgb(255,215,0))" } : {}) });
const pole = { padding: "6px 8px", background: "var(--card-solid)", border: "1px solid #333", borderRadius: 6, color: "var(--text)", fontSize: 12, boxSizing: "border-box" };

// ---------- wykres liniowy (SVG, bez bibliotek) ----------
function Wykres({ serie, wzgledne, selected }) {
  const W = 640, H = 300, L_ = 56, R_ = 14, T_ = 14, B_ = 34;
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
          <text x={L_ - 6} y={sy(v) + 4} fill="#888" fontSize="10" textAnchor="end">{fmtY(v)}</text>
        </g>
      ))}
      {wzgledne && y0 < 0 && y1 > 0 && <line x1={L_} x2={W - R_} y1={sy(0)} y2={sy(0)} stroke="#555" strokeWidth="1.5" strokeDasharray="4 3" />}
      {[x0, (x0 + x1) / 2, x1].map((t, i) => (
        <text key={i} x={sx(t)} y={H - 10} fill="#888" fontSize="10" textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>{fmtData(t)}</text>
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

// ---------- „Kto to?” pod nickiem w podglądzie ----------
function KtoTo({ gracz, wynik, brakujacy, onZmiana }) {
  if (!wynik) return null;
  const mala = { fontSize: 11, margin: "3px 0 5px", lineHeight: 1.5 };
  const wybor = (e) => onZmiana(e.target.value === "nowy" ? { ten: undefined, nowy: true } : e.target.value ? { ten: e.target.value, nowy: undefined } : { ten: undefined, nowy: undefined });
  const inny = wynik.nazwa && wynik.jak === "nick" ? null : wynik;
  if (!inny) return null; // ten sam nick co ostatnio: nic nie pokazujemy
  const rozpoznany = !!wynik.nazwa;
  if (!rozpoznany && !gracz.nowy && !brakujacy.length) return <div style={{ ...mala, color: "#4db8ff" }}>➕ nowy gracz</div>;
  const wartosc = gracz.nowy ? "nowy" : rozpoznany ? wynik.surowy : "";
  return (
    <div style={{ ...mala, color: rozpoznany ? "#0c6" : gracz.nowy ? "#4db8ff" : "#fa0" }}>
      {!rozpoznany && !gracz.nowy && wynik.propozycja && <button type="button" onClick={() => onZmiana({ ten: wynik.propozycja.surowy, nowy: undefined })} style={{ ...przycisk("0,200,100"), padding: "7px 10px", marginBottom: 4, display: "block", width: "100%", textAlign: "left", overflowWrap: "anywhere" }}>✔ Tak, to {wynik.propozycja.nazwa} ({fmt(wynik.propozycja.l)})</button>}
      <label>{rozpoznany ? "✓ To " : "Kto to? "}
        <select aria-label={`Kto to, miejsce ${gracz.m}`} value={wartosc} onChange={wybor} style={{ ...pole, maxWidth: "100%", fontSize: 11 }}>
          {!rozpoznany && !gracz.nowy && <option value="">— wybierz —</option>}
          {rozpoznany && <option value={wynik.surowy}>{wynik.nazwa} ({fmt(wynik.poprzednio)})</option>}
          {brakujacy.map((b) => <option key={b.surowy} value={b.surowy}>{b.nazwa} ({fmt(b.l)})</option>)}
          <option value="nowy">➕ nowy gracz</option>
        </select>
      </label>
    </div>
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
  const kto = useMemo(() => ktoToJest(wybrany, podglad.data, podglad.gracze), [wybrany, podglad.data, podglad.gracze]);
  // kontrola poziomów porównuje osoby, więc rozpoznany gracz występuje w niej pod dotychczasowym nickiem
  const rozpoznani = useMemo(() => podglad.gracze.map((g, i) => (kto.wiersze[i]?.nazwa ? { ...g, n: kto.wiersze[i].nazwa } : g)), [podglad.gracze, kto]);
  const doSprawdzenia = kto.wiersze.filter((w, i) => w && !w.nazwa && !podglad.gracze[i].nowy && kto.brakujacy.length > 0).length;
  const kontrola = useMemo(() => L.sprawdzSnapshot({ moc: Number(podglad.moc) || null, liczba: Number(podglad.liczba) || null, gracze: rozpoznani }, poprzedni), [podglad.moc, podglad.liczba, rozpoznani, poprzedni]);
  const ustaw = (zmiany) => setPodglad((p) => ({ ...p, ...zmiany }));
  const ustawGracza = (idx, zmiany) => ustaw({ gracze: podglad.gracze.map((g, i) => (i === idx ? { ...g, ...zmiany } : g)) });
  const mozeZapisac = podglad.nazwa.trim() && L.dataNaTs(podglad.data) && podglad.gracze.length > 0 && (kontrola.bledy.length === 0 || mimoBledow);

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
      {kontrola.bledy.map((b, i) => <div key={i} style={{ fontSize: 11, color: "#f55", marginBottom: 3 }}>❌ {b}</div>)}
      {kontrola.ostrzezenia.map((b, i) => <div key={i} style={{ fontSize: 11, color: "#fa0", marginBottom: 3 }}>⚠️ {b}</div>)}
      {poprzedni && <div role="status" style={{ fontSize: 12, marginTop: 8, color: doSprawdzenia ? "#fa0" : "#0c6" }}>
        {`Rozpoznani gracze: ${kto.wiersze.filter((w) => w?.nazwa).length} z ${podglad.gracze.length}. `}{doSprawdzenia ? `Do sprawdzenia: ${doSprawdzenia}, patrz „Kto to?” pod nickiem.` : "Nic do sprawdzenia."}
      </div>}
      <div style={{ overflowX: "auto", marginTop: 8 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead><tr style={{ color: "var(--muted)", textAlign: "left" }}><th style={{ padding: 4 }}>#</th><th>Nick</th><th>Poziom</th><th></th></tr></thead>
          <tbody>
            {podglad.gracze.map((g, i) => (
              <tr key={i} style={{ background: kontrola.podejrzane.has(g.m) ? "rgba(255,170,0,0.12)" : "transparent" }}>
                <td style={{ padding: 3, color: "var(--family-muted,#888)" }}>{g.m}</td>
                <td><input aria-label={`Nick, miejsce ${g.m}`} value={g.n} onChange={(e) => ustawGracza(i, { n: e.target.value, reczny: true })} style={{ ...pole, width: "100%", minWidth: 110 }} /><KtoTo gracz={g} wynik={kto.wiersze[i]} brakujacy={kto.brakujacy} onZmiana={(z) => ustawGracza(i, z)} /></td>
                <td><input type="number" value={g.l} onChange={(e) => ustawGracza(i, { l: parseInt(e.target.value) || 0 })} style={{ ...pole, width: 80 }} /></td>
                <td><button onClick={() => ustaw({ gracze: podglad.gracze.filter((_, k) => k !== i) })} style={{ background: "none", border: "none", color: "#f5544488", cursor: "pointer" }}>🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={() => ustaw({ gracze: [...podglad.gracze, { m: podglad.gracze.length + 1, n: "", l: 0 }] })} style={{ ...przycisk("150,150,150"), marginTop: 6, padding: "4px 10px" }}>+ dodaj gracza</button>
      {kontrola.bledy.length > 0 && (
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

// ---------- ręczne łączenie w historii: ten „nowy” to tak naprawdę ten, który „odszedł” ----------
function LaczenieGraczy({ gang, nowi, odeszli, sklad, niepewni, onZapiszGang }) {
  const [nowy, setNowy] = useState(""), [stary, setStary] = useState(""), [zapis, setZapis] = useState(false);
  const [kogo, setKogo] = useState(""), [nick, setNick] = useState("");
  const polaczeni = reczniePolaczeni(gang);
  const mozna = nowi.length > 0 && odeszli.length > 0;
  const n = nowi.find((x) => x.n === nowy), s = odeszli.find((x) => x.n === stary);
  const zapisz = async (nastepny) => {
    if (!nastepny) { alert("Tych graczy nie da się połączyć: byli w gangu w tym samym czasie."); return; }
    setZapis(true); await onZapiszGang(nastepny, gang); setZapis(false); setNowy(""); setStary(""); setKogo(""); setNick("");
  };
  const lista = { ...pole, width: "100%", minHeight: 40, marginTop: 4 }, naglowek = { fontWeight: "bold", marginTop: 12 };
  return (
    <details open={niepewni.length > 0} style={{ marginTop: 10, fontSize: 12 }}>
      <summary style={{ cursor: "pointer", color: niepewni.length ? "#fa0" : "#4db8ff", padding: "6px 0" }}>✏️ Popraw graczy{niepewni.length ? ` (do potwierdzenia: ${niepewni.length})` : ""}</summary>
      {niepewni.length > 0 && <div style={naglowek}>❓ Czy to ta sama osoba?</div>}
      {niepewni.map((x) => <div key={x.stary + "|" + x.nowy} style={{ marginTop: 8, overflowWrap: "anywhere" }}>
        <div>{x.stary} ({fmt(x.bylo)}) → {x.nowy} ({fmt(x.jest)})</div>
        <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
          <button type="button" disabled={zapis} aria-label={`Tak, ${x.nowy} to ${x.stary}`} onClick={() => zapisz(polaczGraczy(gang, x.nowy, x.stary))} style={{ ...przycisk("0,200,100", zapis), flex: 1 }}>✔ Tak, ta sama</button>
          <button type="button" disabled={zapis} aria-label={`Nie, ${x.nowy} to ktoś inny`} onClick={() => zapisz(oddzielGracza(gang, x.nowy))} style={{ ...przycisk("150,150,150", zapis), flex: 1 }}>✖ Ktoś inny</button>
        </div>
      </div>)}
      {mozna && <div style={{ display: "grid", gap: 8 }}>
        <div style={naglowek}>🔗 Połącz dwóch w jednego</div>
        <label>Nowy gracz<select value={n ? nowy : ""} onChange={(e) => setNowy(e.target.value)} style={lista}><option value="">— wybierz —</option>{nowi.map((x) => <option key={x.n} value={x.n}>{x.n} ({fmt(x.l)})</option>)}</select></label>
        <label>To tak naprawdę<select value={s ? stary : ""} onChange={(e) => setStary(e.target.value)} style={lista}><option value="">— wybierz —</option>{odeszli.map((x) => <option key={x.n} value={x.n}>{x.n} ({fmt(x.l)})</option>)}</select></label>
        <button type="button" disabled={!n || !s || zapis} onClick={() => zapisz(polaczGraczy(gang, nowy, stary))} style={przycisk("0,200,100", !n || !s || zapis)}>{zapis ? "⏳ Zapisuję..." : "🔗 Połącz"}</button>
      </div>}
      <div style={{ display: "grid", gap: 8 }}>
        <div style={naglowek}>✏️ Popraw nick</div>
        <label>Gracz<select aria-label="Gracz do poprawy" value={sklad.some((x) => x.n === kogo) ? kogo : ""} onChange={(e) => { setKogo(e.target.value); setNick(e.target.value); }} style={lista}><option value="">— wybierz —</option>{sklad.map((x) => <option key={x.n} value={x.n}>{x.n} ({fmt(x.l)})</option>)}</select></label>
        <label>Poprawny nick<input value={nick} maxLength={40} onChange={(e) => setNick(e.target.value)} style={lista} /></label>
        <button type="button" disabled={!kogo || !nick.trim() || nick.trim() === kogo || zapis} onClick={() => zapisz(poprawNick(gang, kogo, nick))} style={przycisk("0,200,100", !kogo || !nick.trim() || nick.trim() === kogo || zapis)}>{zapis ? "⏳ Zapisuję..." : "💾 Zapisz nick"}</button>
      </div>
      {polaczeni.map((p) => <div key={p.data + p.m} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
        <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{p.nazwa}: {p.inny ? "oznaczono jako nowego gracza" : "połączono ręcznie"} ({fmtData(Date.parse(`${p.data}T12:00:00`))})</span>
        <button type="button" disabled={zapis} onClick={() => zapisz(rozlaczGracza(gang, p.data, p.surowy, p.m))} style={{ ...przycisk("150,150,150"), padding: "6px 10px" }}>Cofnij</button>
      </div>)}
    </details>
  );
}

// ---------- szczegóły jednego gangu ----------
function SzczegolyGangu({ gang, odTs, isAdmin, onUsunSnapshot, onUsunGang, onOznaczNasz, onZapiszGang }) {
  const [tryb, setTryb] = useState("okres");
  const s = L.posortowane(gang);
  const ostatni = s[s.length - 1];
  const wOkresie = s.filter((x) => odTs == null || x.ts >= odTs);
  // „okres”: od pierwszego zdjęcia w wybranym okresie do ostatniego; „ostatni”: tylko dwa ostatnie zdjęcia
  const poprz = tryb === "okres" && wOkresie.length > 1 ? wOkresie[0] : s.length > 1 ? s[s.length - 2] : null;
  const roznica = ostatni && poprz ? L.porownaj(poprz, ostatni) : null;
  // każde „?” z kolejnych zdjęć i z wybranego okresu, które człowiek może rozstrzygnąć jednym stuknięciem
  const niepewni = useMemo(() => {
    const z = L.posortowane(gang), pary = z.slice(1).map((x, i) => [z[i], x]), widziane = new Map();
    if (z.length > 1) pary.push([poprz || z[0], z[z.length - 1]]);
    pary.forEach(([a, b]) => L.porownaj(a, b).zmiany.filter((x) => !x.pewne).forEach((x) => {
      const k = x.nickPoprzedni + "|" + x.nick;
      if (!widziane.has(k) && polaczGraczy(gang, x.nick, x.nickPoprzedni)) widziane.set(k, { stary: x.nickPoprzedni, nowy: x.nick, bylo: x.bylo, jest: x.jest });
    }));
    return [...widziane.values()];
  }, [gang, poprz]);
  // tabelka pokazuje cały obecny skład: nowy gracz i nowe konto mają przyrost od pierwszego zdjęcia, na którym je widać
  const startKonta = (x) => {
    const pierwsze = s.find((y) => y.ts > poprz.ts && (y.gracze || []).some((g) => L.normNazwa(g.n) === L.normNazwa(x.nick)));
    const g = pierwsze && pierwsze.ts < ostatni.ts ? pierwsze.gracze.find((y) => L.normNazwa(y.n) === L.normNazwa(x.nick)) : null;
    return g && g.l <= x.jest ? g.l : null;
  };
  const nowi = roznica ? roznica.nowi.filter((x) => !x.konto) : [], odeszli = roznica ? roznica.odeszli.filter((x) => !x.konto) : [];
  return (
    <div style={{ background: "rgba(0,0,0,0.2)", borderRadius: 8, padding: 10, marginTop: 8 }}>
      {roznica ? (
        <div style={{ fontSize: 12, marginBottom: 10 }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            <button onClick={() => setTryb("okres")} style={{ ...przycisk("150,150,150"), padding: "4px 10px", opacity: tryb === "okres" ? 1 : 0.5 }}>cały okres</button>
            <button onClick={() => setTryb("ostatni")} style={{ ...przycisk("150,150,150"), padding: "4px 10px", opacity: tryb === "ostatni" ? 1 : 0.5 }}>ostatni krok</button>
          </div>
          <div style={{ marginBottom: 6 }}>
            Zmiana {fmtData(poprz.ts)} → {fmtData(ostatni.ts)}: moc <b style={{ color: kolorDelta(roznica.deltaMoc) }}>{znak(roznica.deltaMoc)}{fmt(Math.abs(roznica.deltaMoc))}</b>
          </div>
          {nowi.length > 0 && <div style={{ color: "#0c6", marginBottom: 3 }}>➕ Nowi: {nowi.map((x) => `${x.n} (${fmt(x.l)})`).join(", ")}</div>}
          {odeszli.length > 0 && <div style={{ color: "#f55", marginBottom: 3 }}>➖ Odeszli: {odeszli.map((x) => `${x.n} (${fmt(x.l)})`).join(", ")}</div>}
          {roznica.konta.map((x) => <div key={x.m} style={{ color: "#4db8ff", marginBottom: 3, overflowWrap: "anywhere" }}>🔄 Prawdopodobnie zmiana konta: {x.nickPoprzedni} ({fmt(x.bylo)}) → {x.nick} ({fmt(x.jest)})</div>)}
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginTop: 6 }}>
            <thead><tr style={{ color: "var(--muted)", textAlign: "left" }}><th>Gracz</th><th>Było</th><th>Jest</th><th>Przyrost</th></tr></thead>
            <tbody>
              {[...roznica.zmiany].sort((a, b) => b.delta - a.delta).map((z, i) => (
                <tr key={i}>
                  <td style={{ padding: "2px 0" }}>{z.nick}{!z.pewne && <span title="dopasowanie niepewne (inna pisownia nicku)" style={{ color: "#fa0" }}> ?</span>}</td>
                  <td>{fmt(z.bylo)}</td><td>{fmt(z.jest)}</td>
                  <td style={{ color: kolorDelta(z.delta), fontWeight: "bold" }}>{znak(z.delta)}{fmt(Math.abs(z.delta))}</td>
                </tr>
              ))}
              {[...roznica.konta, ...nowi.map((x) => ({ nick: x.n, m: x.m, jest: x.l, nowy: true }))].sort((a, b) => b.jest - a.jest).map((x) => { const start = startKonta(x); return (
                <tr key={"dolaczyl" + x.m}>
                  <td style={{ padding: "2px 0" }}>{x.nick} <span title={x.nowy ? "nowy gracz" : "nowe konto"}>{x.nowy ? "🆕" : "🔄"}</span></td>
                  <td>{start == null ? "—" : fmt(start)}</td><td>{fmt(x.jest)}</td>
                  <td style={{ color: start == null ? "#4db8ff" : kolorDelta(x.jest - start), fontWeight: "bold" }}>{start == null ? (x.nowy ? "nowy" : "nowe konto") : `${znak(x.jest - start)}${fmt(x.jest - start)}`}</td>
                </tr>
              ); })}
            </tbody>
          </table>
          {(nowi.length > 0 || roznica.konta.length > 0) && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6, lineHeight: 1.5 }}>{[nowi.length > 0 && "🆕 nowy gracz", roznica.konta.length > 0 && "🔄 nowe konto"].filter(Boolean).join(", ")}: „Było” to poziom z pierwszego zdjęcia po dołączeniu.</div>}
        </div>
      ) : <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>Jedno zdjęcie stanu — po kolejnym wgraniu zobaczysz zmiany.</div>}
      <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>Historia zdjęć stanu:</div>
      {[...s].reverse().map((x, i, arr) => {
        const nastepny = arr[i + 1];
        const d = nastepny ? L.mocSnapshotu(x) - L.mocSnapshotu(nastepny) : null;
        return (
          <div key={x.data} style={{ display: "flex", gap: 10, fontSize: 12, padding: "2px 0", alignItems: "center" }}>
            <span style={{ width: 70 }}>{fmtData(x.ts)}</span>
            <span style={{ width: 80 }}>{fmt(L.mocSnapshotu(x))}</span>
            <span style={{ width: 70, color: d == null ? "var(--family-muted,#555)" : kolorDelta(d) }}>{d == null ? "" : `${znak(d)}${fmt(Math.abs(d))}`}</span>
            <span style={{ color: "var(--family-muted,#555)", fontSize: 10 }}>{(x.gracze || []).length} graczy</span>
            {isAdmin && <button onClick={() => onUsunSnapshot(x.data)} style={{ marginLeft: "auto", background: "none", border: "none", color: "#f5544488", cursor: "pointer" }}>🗑</button>}
          </div>
        );
      })}
      {isAdmin && onZapiszGang && ostatni && <LaczenieGraczy gang={gang} nowi={nowi} odeszli={odeszli} sklad={ostatni.gracze} niepewni={niepewni} onZapiszGang={onZapiszGang} />}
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
    const k = L.normNazwa(g.n);
    const m = pr.mapa[k];
    if (m) return { delta: m.delta, ruch: 0, miejsceStart: m.miejsceStart, nowy: false, pewne: m.pewne };
    return { delta: null, ruch: 0, nowy: pr.nowi.includes(k), pewne: true };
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
    if (ii.nowy) return <span style={{ color: "#4db8ff" }}>nowy</span>;
    if (ii.delta == null) return null;
    return <span style={{ color: kolorDelta(ii.delta) }}>{znak(ii.delta)}{fmt(Math.abs(ii.delta))}{ii.pewne ? "" : " ?"}</span>;
  };
  const ruch = (ii) => (ii && ii.ruch > 0 ? <span title={`awans o ${ii.ruch} w rankingu od początku okresu`} style={{ color: "#0c6" }}> ▲{ii.ruch}</span> : ii && ii.ruch < 0 ? <span title={`spadek o ${-ii.ruch} w rankingu od początku okresu`} style={{ color: "#f55" }}> ▼{-ii.ruch}</span> : null);
  const maDane = (prN && prN.od < ostN.ts) || (prR && prR.od < ostR.ts);
  return (
    <div style={karta}>
      <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--accent)", marginBottom: 4 }}>⚔️ Pojedynki: miejsce do miejsca</div>
      <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 8 }}>
        {nasz.nazwa} ({fmtData(ostN.ts)}) vs {rywal.nazwa} ({fmtData(ostR.ts)}). Wyżej u nas: <b style={{ color: "#0c6" }}>{wygrane}</b>, wyżej u nich: <b style={{ color: "#f55" }}>{przegrane}</b>.
        {maDane ? " „Δ” to przyrost danej osoby od początku okresu (nowi gracze: „nowy”; „?” = niepewne dopasowanie nicku), ▲▼ to zmiana jej miejsca w rankingu." : " Przyrost pojawi się po kolejnym zdjęciu stanu."}
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
          <thead><tr style={{ color: "var(--muted)", textAlign: "left" }}><th>#</th><th>My</th><th>Lvl</th><th>Δ</th><th>Oni</th><th>Lvl</th><th>Δ</th><th>Różnica</th></tr></thead>
          <tbody>
            {wiersze.map((w) => {
              const r = w.x && w.y ? w.x.l - w.y.l : null;
              return (
                <tr key={w.i} style={{ borderTop: "1px solid #12122a" }}>
                  <td style={{ padding: "3px 0", color: "var(--family-muted,#888)" }}>{w.i}</td>
                  <td>{w.x ? w.x.n : "—"}{ruch(w.ix)}</td><td>{w.x ? fmt(w.x.l) : ""}</td>
                  <td>{komorka(w.ix)}</td>
                  <td>{w.y ? w.y.n : "—"}{ruch(w.iy)}</td><td>{w.y ? fmt(w.y.l) : ""}</td>
                  <td>{komorka(w.iy)}</td>
                  <td style={{ color: r == null ? "var(--family-muted,#555)" : kolorDelta(r), fontWeight: "bold" }}>{r == null ? "" : znak(r) + fmt(Math.abs(r))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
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

const liveSubscriptions = gangiClassicStorage;
export default function GangiView({ isAdmin, subscriptions=liveSubscriptions, onEditionState }) {
  const [index, setIndex] = useState(null);
  const [wybrany, setWybrany] = useState("");
  const [blad, setBlad] = useState("");
  const [kopiaBusy,setKopiaBusy] = useState(false);
  const [kopiaInfo,setKopiaInfo] = useState("");
  useLayoutEffect(()=>{onEditionState?.("backup",kopiaBusy,false);return ()=>onEditionState?.("backup",false,false);},[onEditionState,kopiaBusy]);
  useEffect(()=>subscriptions.seasons(x=>{setIndex(x);setBlad("");},e=>{setIndex(null);setBlad(e.message);}),[subscriptions]);
  const seasonActivity=useRef({busy:false,dirty:false});
  const reportSeason=useCallback((area,busy,dirty)=>{seasonActivity.current={busy,dirty};onEditionState?.(area,busy,dirty);},[onEditionState]);
  const archiwum = index?.historia.find(s=>s.id===wybrany);
  const sezon = archiwum?.id || index?.aktywny;
  const resetuj = async () => {
    if(seasonActivity.current.busy||seasonActivity.current.dirty||pendingConfirmationWrites()>0){window.alert("Zakończ lub anuluj bieżący odczyt przed resetem sezonu.");return;}
    if(!isAdmin||!index||kopiaBusy||!window.confirm("Zakończyć wyłącznie sezon STAREJ WERSJI? Jej pomiary trafią do historii. Nowa wersja i inne moduły pozostaną bez zmian."))return;
    setKopiaBusy(true);setKopiaInfo("");
    try{await withProtectedOperation(()=>subscriptions.reset(index.aktywny));setWybrany("");setKopiaInfo("Rozpoczęto nowy sezon starej wersji.");}
    catch(e){setKopiaInfo("Nie zakończono sezonu: "+e.message);}
    finally{setKopiaBusy(false);}
  };
  const eksportuj = async () => {
    if(kopiaBusy)return;
    setKopiaBusy(true);setKopiaInfo("");
    try {
      const kopia=await subscriptions.export();
      const url=URL.createObjectURL(new Blob([JSON.stringify(kopia,null,2)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download="family-gangi-classic-"+new Date(kopia.data).toISOString().slice(0,10)+".json";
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
      const n=await withProtectedOperation(()=>subscriptions.import(kopia));
      setKopiaInfo(n ? "Odzyskano sezonów: "+n : "Brak nowych sezonów w kopii.");
    } catch(e){setKopiaInfo("Nie przywrócono kopii: "+e.message);}
    finally{setKopiaBusy(false);}
  };
  return <div>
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
      <p style={{fontSize:12,color:"var(--muted)"}}>Kopia tylko starej wersji. Przywracanie dodaje odzyskane dane do jej historii, nie nadpisuje aktywnego sezonu ani nowej wersji.</p>
      <button disabled={kopiaBusy} onClick={eksportuj} style={{...przycisk("77,184,255",kopiaBusy),minHeight:44,width:"100%"}}>Pobierz kopię JSON</button>
      <label style={{display:"block",fontSize:12,marginTop:10}}>Odzyskaj do historii z pliku JSON
        <input aria-label="Odzyskaj kopię GANGI do historii" type="file" accept=".json,application/json" disabled={kopiaBusy} onChange={importuj} style={{...pole,display:"block",width:"100%",boxSizing:"border-box",marginTop:5}}/>
      </label>
      <button disabled={kopiaBusy} onClick={resetuj} style={{...przycisk("255,85,85",kopiaBusy),minHeight:44,width:"100%",marginTop:10}}>Zakończ sezon starej wersji</button>
      {kopiaBusy&&<div role="status">Przetwarzanie…</div>}
      {kopiaInfo&&<div role="status" style={{fontSize:12,marginTop:8}}>{kopiaInfo}</div>}
    </details>}
    {blad ? <div role="alert">{blad}</div> : !index ? <div>Ładowanie sezonów…</div> :
      wybrany && !archiwum ? <div style={karta}>Brak zakończonych sezonów lub wybierz sezon z listy.</div> :
      <GangiSezon key={(archiwum?"archive:":"active:")+sezon} sezon={sezon} archiwalny={!!archiwum} isAdmin={isAdmin&&!archiwum} subscriptions={subscriptions} onEditionState={reportSeason}/>}
  </div>;
}

function GangiSezon({ isAdmin, sezon, archiwalny, subscriptions, onEditionState }) {
  const [gangi, setGangi] = useState({});
  const [gotowe, setGotowe] = useState(false);
  const [blad, setBlad] = useState("");
  const [pliki, setPliki] = useState([]);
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

  useEffect(() => subscriptions.season(sezon, archiwalny, x=>{setGangi(x);setGotowe(true);setBlad("");}, e=>{setGotowe(false);setBlad(e.message);}), [sezon,archiwalny,subscriptions]);

  const lista = useMemo(() => Object.values(gangi), [gangi]);
  const colorState=useGangColors(lista,"classic",sezon);
  const colors=colorState.colors;
  const [highlight,setHighlight]=useState(null);
  const odTs = okresOd ? L.dataNaTs(okresOd) : null;
  const najnowszyTs = useMemo(() => Math.max(0, ...lista.flatMap((g) => L.posortowane(g).map((s) => s.ts))), [lista]);

  const wiersze = useMemo(() => lista.map((g) => {
    const s = L.posortowane(g);
    const ost = s[s.length - 1];
    return { g, kolor: colors.get(g.id), moc: ost ? L.mocSnapshotu(ost) : null, ostTs: ost?.ts, zdjec: s.length, w: L.wzrostOrganiczny(g, odTs), czlonkow: ost ? (ost.gracze || []).length : 0 };
  }).sort((a, b) => (b.moc || 0) - (a.moc || 0)), [lista, odTs, colors]);

  const serie = useMemo(() => wiersze.map((w) => ({ id: w.g.id, nasz: w.g.nasz, kolor: w.kolor, nazwa: w.g.nazwa, punkty: wzgledne ? L.serieOrganiczna(w.g, odTs) : L.serieDoWykresu(w.g, odTs, false) })).filter((s) => s.punkty.length > 0), [wiersze, odTs, wzgledne]);

  const selected=activeGangSelection(serie,highlight);
  const nasz = wiersze.find((w) => w.g.nasz);
  const rywale = wiersze.filter((w) => !w.g.nasz && w.w);
  const sredniaRywali = rywale.length ? rywale.reduce((s, w) => s + w.w.pctNaTydzien, 0) / rywale.length : null;
  const ranking = nasz?.w ? [...wiersze].filter((w) => w.w).sort((a, b) => b.w.pctNaTydzien - a.w.pctNaTydzien) : [];
  const miejsceTempa = nasz?.w ? ranking.findIndex((w) => w.g.nasz) + 1 : null;

  const analizuj = async () => {
    if (!isAdmin || !gotowe || !pliki.length) return;
    setAnalizuje(true);
    const odczyty = [];
    const uwagi = [];
    for (let i = 0; i < pliki.length; i++) {
      setPostep(`🤖 Czytam screen ${i + 1} z ${pliki.length}...`);
      try { odczyty.push(await odczytajScreen(pliki[i], setPostep)); }
      catch (e) { uwagi.push(`Nie udało się odczytać screena ${i + 1} (${pliki[i].name}): ${e.message}`); }
    }
    setPostep("");
    setAnalizuje(false);
    if (!odczyty.length) { alert("❌ Nie udało się odczytać żadnego screena.\n" + uwagi.join("\n")); return; }
    const scal = L.scalOdczyty(odczyty);
    const istn = L.znajdzGang(gangi, scal.nazwa);
    setPodglad({
      gangId: istn ? istn.id : "nowy", nazwa: istn ? istn.nazwa : scal.nazwa, nasz: false,
      data: L.dzisiajISO(), moc: scal.moc, liczba: scal.liczba, dywizja: scal.dywizja,
      gracze: nickiZOdczytu(istn, scal.nazwa, scal.gracze), uwagi: [...uwagi, ...scal.uwagi],
    });
    setPliki([]);
  };

  const zapisz = async (kontrola) => {
    if (!isAdmin || !gotowe || zapisuje) return;
    setZapisuje(true);
    const istn = podglad.gangId !== "nowy" ? gangi[podglad.gangId] : null;
    const ts = L.dataNaTs(podglad.data);
    const snap = {
      data: podglad.data, ts, moc: Number(podglad.moc) || null, mocZLvl: kontrola.sumaLvl, dywizja: podglad.dywizja || null,
      liczba: Number(podglad.liczba) || podglad.gracze.length,
      gracze: podglad.gracze.map((g, i) => ({ m: i + 1, n: g.n.trim(), l: g.l, ...(g.ten ? { ten: g.ten } : {}), ...(g.nowy ? { nowy: true } : {}), ...(g.reczny ? { reczny: true } : {}) })),
      zgodnaSuma: kontrola.zgodnaSuma === true,
    };
    const id = istn ? istn.id : `${L.normNazwa(podglad.nazwa).slice(0, 24) || "gang"}_${Date.now().toString(36)}`;
    const poprzednie = (istn?.snapshoty || []).filter((x) => x.data !== snap.data);
    const gang = { ...(istn||{}), id, nazwa: podglad.nazwa.trim(), nasz: istn ? !!istn.nasz : !!podglad.nasz, snapshoty: [...poprzednie, snap].sort((a, b) => a.ts - b.ts) };
    // tylko jeden gang może być "nasz"
    const ok = await withProtectedOperation(()=>subscriptions.save(gang, sezon, istn || null));
    setZapisuje(false);
    if (ok) { setPodglad(null); setOtwarty(id); } else alert("❌ Sezon lub dane zmieniły się albo zapis nie powiódł się. Sprawdź aktualne dane przed ponowieniem.");
  };

  const zapiszGang = async (nastepny, przed) => {
    if(!isAdmin||!gotowe)return;
    const ok = await withProtectedOperation(()=>subscriptions.save(nastepny,sezon,przed));
    if (!ok) alert("Nie zapisano zmiany. Sprawdź aktualny sezon i dane.");
  };

  const usunSnapshot = async (g, data) => {
    if(!isAdmin||!gotowe)return;
    if (!window.confirm(`Usunąć zdjęcie stanu z ${data} (${g.nazwa})?`)) return;
    const reszta = g.snapshoty.filter((x) => x.data !== data);
    const ok = await withProtectedOperation(()=>!reszta.length ? subscriptions.remove(g.id,sezon,g) : subscriptions.save({...g,snapshoty:reszta},sezon,g));
    if (!ok) alert("Nie zapisano zmiany. Sprawdź aktualny sezon i dane.");
  };

  const usunGang = async (g) => {
    if(!isAdmin||!gotowe)return;
    if (!window.confirm(`Usunąć gang „${g.nazwa}” razem z całą historią (${g.snapshoty.length} zdjęć stanu)? Tego nie da się cofnąć.`)) return;
    const ok=await withProtectedOperation(()=>subscriptions.remove(g.id,sezon,g));
    if(ok)setOtwarty(null);else alert("Nie usunięto gangu. Sprawdź aktualne dane.");
  };

  const oznaczNasz = async (g) => {
    if(!isAdmin||!gotowe)return;
    const ok=await withProtectedOperation(()=>subscriptions.save({...g,nasz:true},sezon,g));
    if(!ok)alert("Nie zapisano zmiany. Sprawdź aktualne dane.");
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
      {archiwalny&&<div style={karta}>🔒 Zakończony sezon · tylko odczyt</div>}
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
          <input type="file" accept="image/*" multiple disabled={analizuje} onChange={(e) => setPliki([...e.target.files])}
            style={{ width: "100%", padding: 8, background: "var(--card-solid)", border: "1px solid var(--family-line,#333)", borderRadius: 6, color: "#fff", fontSize: 12, boxSizing: "border-box" }} />
          <button onClick={analizuj} disabled={!pliki.length || analizuje} style={{ ...przycisk("77,184,255", !pliki.length || analizuje), width: "100%", marginTop: 8 }}>
            {analizuje ? "⏳ Analizuję..." : `🤖 Odczytaj ${pliki.length || ""} ${pliki.length === 1 ? "screen" : "screeny"}`}
          </button>
          {postep && <div style={{ fontSize: 11, color: "#4db8ff", marginTop: 6 }}>{postep}</div>}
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
            {nasz?.w && (
              <div style={{ fontSize: 12, lineHeight: 1.7, marginBottom: 10, padding: 10, background: "var(--family-surface,rgba(255,215,0,0.07))", borderRadius: 8 }}>
                ⭐ <b>My:</b> {znak(nasz.w.delta)}{fmt(Math.abs(nasz.w.delta))} lvl od graczy, którzy są w gangu cały czas ({znak(nasz.w.pct)}{Math.abs(nasz.w.pct).toFixed(2)}%), ok. {fmt(nasz.w.naTydzien)} na tydzień ({nasz.w.pctNaTydzien.toFixed(2)}% / tydz.)
                {sredniaRywali != null && <> · średnia rywali: {sredniaRywali.toFixed(2)}% / tydz. ({nasz.w.pctNaTydzien >= sredniaRywali ? "rośniemy szybciej o " : "rośniemy wolniej o "}<b style={{ color: nasz.w.pctNaTydzien >= sredniaRywali ? "#0c6" : "#f55" }}>{Math.abs(nasz.w.pctNaTydzien - sredniaRywali).toFixed(2)} p.p. tygodniowo</b>)</>}
                {miejsceTempa ? <> · tempo wzrostu: miejsce <b>{miejsceTempa}</b> z {ranking.length}</> : null}
              </div>
            )}
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ color: "var(--muted)", textAlign: "left", fontSize: 11 }}>
                    <th style={{ padding: "4px 0" }}>Gang</th><th>Moc</th><th>Przyrost</th><th>%</th><th>/ tydz.</th><th>Rotacja</th><th>Zdjęć</th><th>Ostatnie</th>
                  </tr>
                </thead>
                <tbody>
                  {wiersze.map((w) => (
                    <tr key={w.g.id} onClick={() => setOtwarty(otwarty === w.g.id ? null : w.g.id)} style={{ cursor: "pointer", background: w.g.nasz ? "var(--family-surface,rgba(255,215,0,0.07))" : "transparent", borderTop: "1px solid #12122a" }}>
                      <td style={{ padding: "6px 0" }}><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: w.kolor, marginRight: 6 }} />{w.g.nasz ? "⭐ " : ""}{w.g.nazwa}</td>
                      <td>{fmt(w.moc)}</td>
                      <td style={{ color: w.w ? kolorDelta(w.w.delta) : "var(--family-muted,#555)" }}>{w.w ? `${znak(w.w.delta)}${fmt(Math.abs(w.w.delta))}` : "—"}</td>
                      <td style={{ color: w.w ? kolorDelta(w.w.pct) : "var(--family-muted,#555)" }}>{w.w ? `${znak(w.w.pct)}${Math.abs(w.w.pct).toFixed(2)}%` : "—"}</td>
                      <td>{w.w ? fmt(w.w.naTydzien) : "—"}</td>
                      <td title={w.w ? `Nowi: ${w.w.nowi} (łącznie ${fmt(w.w.mocNowych)} lvl), odeszli: ${w.w.odeszli} (${fmt(w.w.mocOdeszlych)} lvl). Zmiana całkowitej mocy: ${znak(w.w.deltaMoc)}${fmt(Math.abs(w.w.deltaMoc))}` : ""} style={{ color: "var(--family-muted,#888)" }}>{w.w ? (w.w.nowi || w.w.odeszli ? `+${w.w.nowi}/−${w.w.odeszli}` : "—") : "—"}</td>
                      <td>{w.zdjec}</td>
                      <td style={{ color: "var(--family-muted,#888)" }}>{w.ostTs ? fmtData(w.ostTs) : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ fontSize: 10, color: "var(--family-muted,#555)", marginTop: 6 }}>Przyrost to suma wzrostu poziomów graczy, których aplikacja pewnie rozpoznaje między kolejnymi zdjęciami (po nicku) — nowi i odchodzący gracze NIE są liczeni jako wzrost, widać ich w kolumnie „Rotacja” (najedź/kliknij, by zobaczyć szczegóły). Okres liczy się od pierwszego zdjęcia z wybranej daty. „/ tydz.” przelicza różne odstępy między zdjęciami na wspólną skalę, a porównanie z rywalami używa % tygodniowo.</div>
          </div>

          <div style={karta}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
              <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--accent)" }}>Siła gangów w czasie</div>
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => setWzgledne(true)} style={{ ...przycisk("150,150,150", false), padding: "4px 10px", opacity: wzgledne ? 1 : 0.5 }}>wzrost %</button>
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
                <select value={rywalId} onChange={(e) => setRywalId(e.target.value)} style={{...pole,maxWidth:"100%"}}>
                  <option value="">— wybierz gang —</option>
                  {lista.filter((g) => !g.nasz).map((g) => <option key={g.id} value={g.id}>{g.nazwa}</option>)}
                </select>
              </div>
              {rywalId && gangi[rywalId] && <Pojedynki nasz={nasz.g} rywal={gangi[rywalId]} odTs={odTs} />}
            </>
          )}
          {nasz && <KrzywaDzwonowa gang={nasz.g} />}

          {otwarty && gangi[otwarty] && (
            <div style={karta}>
              <div style={{ fontSize: 13, fontWeight: "bold", color: "var(--accent)" }}>{gangi[otwarty].nasz ? "⭐ " : ""}{gangi[otwarty].nazwa}</div>
              <SzczegolyGangu gang={gangi[otwarty]} odTs={odTs} isAdmin={isAdmin}
                onUsunSnapshot={(data) => usunSnapshot(gangi[otwarty], data)}
                onUsunGang={() => usunGang(gangi[otwarty])}
                onOznaczNasz={() => oznaczNasz(gangi[otwarty])} onZapiszGang={zapiszGang} />
            </div>
          )}
          {!otwarty && <div style={{ fontSize: 11, color: "var(--family-muted,#555)", textAlign: "center" }}>Kliknij gang w tabeli, żeby zobaczyć zmiany graczy i historię.</div>}
        </>
      )}
    </div>
  );
}
