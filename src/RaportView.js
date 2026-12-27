import { useState, useMemo } from "react";
import {readWarStrategy} from "./warStrategy.mjs";
import { obliczPodsumowanieSezonu, obliczDaneKartowe } from "./WalkiView";
import * as R from "./raportLogika";
import IntelligenceView from "./IntelligenceView";
import { progressHistory, rollingProgressWalks, progressSeries, biggestProgress } from "./reportProgress";
import { ProgressAward, PlayerTrend, ReportGraphic } from "./ReportProgressView";
import "./family-report.css";

// Raport „jak komu idzie”: pochwały dla najlepszych i upomnienia dla tych, którzy odstają.
// Wszystkie dane pochodzą z zakładki Walki (poziomy i obrażenia graczy zapisane przy walkach).
// Tryb azja (lvlowanie): przyrost poziomów w okresie. Tryb europa (liga): obrażenia i obecność w walkach. Karty — w obu trybach, z uwzględnieniem kręgu.

const fmt = (n) => (n == null || Number.isNaN(n) ? "—" : Math.round(n).toLocaleString("pl-PL"));

function odczyt(klucz, domyslna) {
  try { return localStorage.getItem(klucz) || domyslna; } catch (e) { return domyslna; }
}
function zapis(klucz, v) {
  try { localStorage.setItem(klucz, v); } catch (e) { /* brak dostępu do pamięci przeglądarki — nic się nie dzieje */ }
}

// Karty członków: krąg + diamentowe (najważniejsze) i złote. Zwraca {karty, zlote}.
function zbierzKarty(czlonkowie, talie, posiadane, duplikaty) {
  const bazowe = obliczDaneKartowe(czlonkowie, talie, posiadane, duplikaty);
  const karty = {}, zlote = {};
  czlonkowie.forEach((c) => {
    const b = bazowe[c.nazwa || c.id];
    if (!b) return;
    let razem = 0, pos = 0, zRazem = 0, zPos = 0;
    talie.forEach((t) => (t.karty || []).forEach((k) => {
      const mam = !!posiadane[`${c.id}_${t.id}_${k.nazwa}`];
      if (k.typ === "diamentowa") { razem++; if (mam) pos++; }
      else if (k.typ === "złota") { zRazem++; if (mam) zPos++; }
    }));
    karty[c.nazwa || c.id] = razem > 0 ? { krag: b.krag, procent: Math.round((pos / razem) * 100), diamPos: pos, diamRazem: razem } : { krag: b.krag, procent: b.procent };
    if (zRazem > 0) zlote[c.nazwa || c.id] = { pos: zPos, razem: zRazem };
  });
  return { karty, zlote };
}

export default function RaportView({ strategyState, warStatistics, levelReady=true, czlonkowie = [], walki = [], archiwumWalk = [], talie = [], posiadane = {}, duplikaty = {}, initialIntelligenceOpen=false, intelligenceEnabled=false, intelligenceReady=false, historiaWymian=[], aktywnaWymiana=null, onOpenProfile }) {
  const [intelOpen,setIntelOpen]=useState(()=>intelligenceEnabled&&initialIntelligenceOpen);
  const selection=readWarStrategy(strategyState,Date.now(),levelReady);
  const defaultMode=selection.mode==="DMG"?"europa":selection.mode==="LVL"?"azja":null;
  const selectionKey=String(selection.from)+":"+String(selection.mode);
  const [reportChoice,setReportChoice]=useState(null);
  const tryb=reportChoice?.key===selectionKey?reportChoice.mode:defaultMode||odczyt("raport_tryb","azja");
  const [dni, setDni] = useState(() => Number(odczyt("raport_dni", "14")));
  const [skopiowano, setSkopiowano] = useState(false);
  const [heist, setHeist] = useState(() => Math.max(0, parseInt(odczyt("raport_heist_n", "0"), 10) || 0));
  const [wybranyCzlonek, setWybranyCzlonek] = useState("");
  const [skopiowanoInd, setSkopiowanoInd] = useState("");
  const [humor, setHumor] = useState(() => odczyt("raport_humor", "1") === "1");

  const ustawTryb = (t) => { setReportChoice({key:selectionKey,mode:t}); if(!defaultMode)zapis("raport_tryb", t); };

  const dane = useMemo(() => {
    const karty = zbierzKarty(czlonkowie, talie, posiadane, duplikaty).karty;
    const { wybrane, od, do: doTs } = R.walkiZOkresu(walki, dni);
    const okres = od != null ? { od, do: doTs } : null;
    if (tryb === "azja") {
      const { delty: przyrosty, szczegoly, observedDelty } = R.przyrostyZWalk(walki, czlonkowie, dni ? od : null,{ready:levelReady,statistics:dni?undefined:warStatistics});
      const ile = Object.keys(przyrosty).length;
      return { raport: R.zbudujRaport({ tryb, czlonkowie, przyrosty, karty, heist,provisional:Object.fromEntries(Object.entries(szczegoly).map(([n,s])=>[n,!s.verified])) }), szczegoly, observedDelty, okres, ileWalk: wybrane.length, brak: !walki.length ? "Brak zapisanych walk." : ile < 3 ? "Za mało zapisanych danych o poziomach graczy w tym okresie (co najmniej dwa odczyty na osobę). Wybierz dłuższy okres." : null };
    }
    const pod = wybrane.length ? obliczPodsumowanieSezonu(dni?wybrane:walki, czlonkowie,{ready:levelReady,statistics:dni?undefined:warStatistics}) : null;
    const obrazenia = {};
    (pod?.wszyscy || []).forEach((g) => { if(g.damageSamples)obrazenia[g.nazwa] = { lacznie: g.obrazeniaLacznie, uczestnictwa: g.damageSamples, srednia: g.obrazeniaLacznie / g.damageSamples }; });
    return { raport: R.zbudujRaport({ tryb, czlonkowie, obrazenia, lacznaWalka: wybrane.length, karty, heist }), okres, ileWalk: wybrane.length, brak: !wybrane.length ? "Brak walk w wybranym okresie." : null };
  }, [tryb, czlonkowie, talie, posiadane, duplikaty, walki, dni, heist,levelReady,warStatistics]);

  const indyw = useMemo(() => {
    const { karty, zlote } = zbierzKarty(czlonkowie, talie, posiadane, duplikaty);
    const { wybrane, od } = R.walkiZOkresu(walki, dni);
    const { delty: przyrosty, szczegoly: szczLvl } = R.przyrostyZWalk(walki, czlonkowie, dni ? od : null,{ready:levelReady,statistics:dni?undefined:warStatistics});
    const pod = wybrane.length ? obliczPodsumowanieSezonu(dni?wybrane:walki, czlonkowie,{ready:levelReady,statistics:dni?undefined:warStatistics}) : null;
    const obrazenia = {}, maxObr = {}, lacznieObr = {};
    (pod?.wszyscy || []).forEach((g) => {
      if(g.damageSamples)obrazenia[g.nazwa] = { lacznie: g.obrazeniaLacznie, uczestnictwa: g.damageSamples, srednia: g.obrazeniaLacznie / g.damageSamples };
      if(g.damageSamples){lacznieObr[g.nazwa] = g.obrazeniaLacznie;
       maxObr[g.nazwa] = g.historiaObr.reduce((m, h) => (h.obr > m ? h.obr : m), 0);}
    });
    const rA = R.zbudujRaport({ tryb: "azja", czlonkowie, przyrosty, karty, heist,provisional:Object.fromEntries(Object.entries(szczLvl).map(([n,s])=>[n,!s.verified])) });
    const rE = R.zbudujRaport({ tryb: "europa", czlonkowie, obrazenia, lacznaWalka: wybrane.length, karty, heist });
    const profile = R.zbudujProfile({ rA, rE, szczegolyLvl: szczLvl, dodatki: { maxObr, lacznieObr, zlote }, heist });
    return { profile, opisyInd: R.opisyIndywidualne(profile, rA, rE) };
  }, [czlonkowie, talie, posiadane, duplikaty, walki, dni, heist,levelReady,warStatistics]);

  const rolling = Boolean(dni);
  const history = useMemo(() => progressHistory(rolling ? rollingProgressWalks(walki, archiwumWalk) : walki, czlonkowie), [walki, archiwumWalk, czlonkowie, rolling]);
  const progress = useMemo(() => biggestProgress(history, tryb, dni), [history, tryb, dni]);
  const { raport, okres, brak } = dane;
  const szczegoly = dane.szczegoly || {};
  const wstepne = Object.entries(dane.observedDelty||{}).filter(([n])=>!szczegoly[n]?.verified);
  const wstepneMapa=Object.fromEntries(wstepne);
  const opis = okres ? `${new Date(okres.od).toLocaleDateString("pl-PL")} – ${new Date(okres.do).toLocaleDateString("pl-PL")}, ${dane.ileWalk} walk` : "";
  const opisy = useMemo(() => R.opisyHumoru(raport), [raport]);
  const tekst = humor ? R.tekstHumor(raport, opis) : R.tekstRaportu(raport, opis);

  const kopiuj = async () => {
    try { await navigator.clipboard.writeText(tekst); setSkopiowano(true); setTimeout(() => setSkopiowano(false), 2000); }
    catch (e) { window.prompt("Skopiuj raport (Ctrl+C):", tekst); }
  };

  const kopiujInd = async (klucz, tekstInd) => {
    try { await navigator.clipboard.writeText(tekstInd); setSkopiowanoInd(klucz); setTimeout(() => setSkopiowanoInd(""), 2000); }
    catch (e) { window.prompt("Skopiuj raport (Ctrl+C):", tekstInd); }
  };
  const tekstOsoby = (p) => R.tekstIndywidualny(p, indyw.opisyInd[p.nazwa], opis, humor);
  const profileLista = [...indyw.profile].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const wybraneProfile = wybranyCzlonek === "__wszyscy" ? profileLista : profileLista.filter((p) => p.nazwa === wybranyCzlonek);
  const kartaOsoby = (p) => (
    <article key={p.nazwa} className="fr-profile">
      <div className="fr-profile-head">
        <h3>{R.ikonaTier(p.tier)} {p.nazwa}<small>{R.etykietaTier(p.tier)}</small></h3>
        <button type="button" className="fr-copy fr-copy-small" onClick={() => kopiujInd(p.nazwa, tekstOsoby(p))}>{skopiowanoInd === p.nazwa ? "✅ Skopiowano" : "📋 Kopiuj"}</button>
      </div>
      <div className="fr-facts">
        {R.faktyProfilu(p).map((f, i) => <div key={i}>{f.ikona} {f.tekst}</div>)}
      </div>
      <PlayerTrend points={progressSeries(history, p.nazwa, tryb, dni)} mode={tryb} days={dni} />
      {humor && (indyw.opisyInd[p.nazwa] || []).length > 0 && (
        <div className="fr-comments">
          {indyw.opisyInd[p.nazwa].map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
    </article>
  );

  const wartosc = (w) => (w.glowna == null ? "—" : tryb === "azja" ? `+${fmt(w.glowna)}` : fmt(w.glowna));
  const procent = (w) => w.ratio == null ? "—" : `${Math.round(w.ratio * 100)}%`;
  const wiersze = [...raport.wiersze].sort((a, b) => (b.glowna ?? -1) - (a.glowna ?? -1));
  const kolorRatio = (r) => r == null ? "fr-neutral" : r >= 1.15 ? "fr-good" : r < 0.35 ? "fr-bad" : r < 0.6 ? "fr-warn" : "fr-neutral";
  const kartyTekst = (w) => w.karty ? `K${w.karty.krag} · ${w.karty.diamRazem ? `💎 ${w.karty.diamPos}/${w.karty.diamRazem}` : w.karty.procent + "%"}` : "—";
  const jednostka = tryb === "azja" ? "LVL" : "obr./walkę";
  const najlepszy = wiersze.find(w => w.glowna != null);
  const podium = raport.pochwaly.length === 3 ? [1, 0, 2] : raport.pochwaly.map((_, i) => i);

  return (
    <div>
      {intelligenceEnabled&&<section className="fi-launch"><button type="button" className="fi-open" aria-expanded={intelOpen} onClick={()=>setIntelOpen(x=>!x)}><span>♛ FAMILY INTELLIGENCE 1.0<small>Briefing lidera · ostatnie 14 dni</small></span><b aria-hidden="true">{intelOpen?"−":"+"}</b></button>{intelOpen&&<IntelligenceView strategyState={strategyState} roster={czlonkowie} walki={walki} history={historiaWymian} active={aktywnaWymiana} ready={intelligenceReady} onOpenProfile={onOpenProfile}/>}</section>}
      <div className="family-report">
        <header className="fr-hero">
          <span className="fr-crest" aria-hidden="true">♛</span>
          <h2>FAMILY REPORT 2.1.1</h2>
          <p>PROGRESS EDITION · Raport: jak komu idzie</p>
          {opis && <small>{opis}</small>}
        </header>
        <section className="fr-panel fr-config" aria-label="Ustawienia raportu">
          <h3>Ustawienia raportu</h3>
          {defaultMode&&<small>Priorytet COMMAND: {selection.mode}. Poniżej możesz zmienić tylko podgląd raportu.</small>}
          <div className="fr-mode" role="group" aria-label="Tryb raportu">
            <button type="button" className="fr-choice" aria-pressed={tryb === "azja"} onClick={() => ustawTryb("azja")}>LVL · rozwój</button>
            <button type="button" className="fr-choice fr-europe" aria-pressed={tryb === "europa"} onClick={() => ustawTryb("europa")}>DMG · walki</button>
          </div>
          <span className="fr-label">Okres od ostatniej walki wstecz</span>
          <div className="fr-period" role="group" aria-label="Okres">
            {[[7, "7 dni"], [14, "14 dni"], [30, "30 dni"], [0, "cały sezon"]].map(([d, t]) => (
              <button type="button" key={d} className="fr-choice" aria-pressed={dni === d} onClick={() => { setDni(d); zapis("raport_dni", String(d)); }}>{t}</button>
            ))}
          </div>
          <div className="fr-options">
            <div className="fr-stepper">
              <span>🔥 Card Heistów</span>
              <button type="button" aria-label="Zmniejsz liczbę Card Heistów" onClick={() => { const n = Math.max(0, heist - 1); setHeist(n); zapis("raport_heist_n", String(n)); }}>−</button>
              <output aria-label="Liczba Card Heistów">{heist}</output>
              <button type="button" aria-label="Zwiększ liczbę Card Heistów" onClick={() => { const n = Math.min(20, heist + 1); setHeist(n); zapis("raport_heist_n", String(n)); }}>+</button>
            </div>
            <label className="fr-humor"><input type="checkbox" checked={humor} onChange={(e) => { setHumor(e.target.checked); zapis("raport_humor", e.target.checked ? "1" : "0"); }} /> 😈 Opisy z humorem</label>
          </div>
        </section>

        {brak ? <div className="fr-panel fr-empty"><p role="status">{brak}</p>{tryb==="azja"&&wstepne.length>0&&<details><summary>Wstępne przyrosty ({wstepne.length})</summary><ul style={{overflowWrap:"anywhere",paddingInlineStart:20}}>{wstepne.map(([n,v])=><li key={n}>{n}: +{fmt(v)}*</li>)}</ul><p>* Zapisane wartości z ostrzeżeniem jakości.</p></details>}</div> : (
          <>
            <div className="fr-stats" aria-label="Podsumowanie raportu">
              <div><strong>{tryb === "azja" ? `+${fmt(raport.medGlowna)}` : fmt(raport.medGlowna)}</strong><small>Mediana · {jednostka}</small></div>
              <div><strong className="fr-good">{najlepszy ? wartosc(najlepszy) : "—"}</strong><small>Najlepszy wynik</small></div>
              <div><strong className={raport.upomnienia.length ? "fr-warn" : "fr-good"}>{raport.upomnienia.length}</strong><small>Do poprawy</small></div>
            </div>
            {raport.pochwaly.length > 0 && <section className="fr-panel fr-elite">
              <div className="fr-heading"><h3>🏆 Elita FAMILY</h3><span>{jednostka}</span></div>
              <div className="fr-podium" style={{gridTemplateColumns: raport.pochwaly.length === 3 ? "1fr 1.12fr 1fr" : `repeat(${raport.pochwaly.length}, minmax(0,1fr))`}}>
                {podium.map(i => {
                  const w = raport.pochwaly[i];
                  return <div key={w.nazwa} className={`fr-pod fr-pod-${i+1}`}>
                    <span className="fr-medal" aria-hidden="true">{["♛", "Ⅱ", "Ⅲ"][i]}</span>
                    <b>{w.nazwa}</b><strong>{wartosc(w)}</strong><small>{procent(w)} mediany</small>
                    <div className="fr-pedestal" aria-label={`Miejsce ${i+1}`}>{i+1}</div>
                  </div>;
                })}
              </div>
              {humor && <div className="fr-comments">{raport.pochwaly.map(w => <p key={w.nazwa}>{opisy.poch[w.nazwa]}</p>)}</div>}
            </section>}
            <ProgressAward result={progress} mode={tryb} days={dni} />
            {raport.kartyTop.length > 0 && <section className="fr-panel">
              <h3 className="fr-good">🃏 Karty — brawo</h3>
              {raport.kartyTop.map(w => <div className="fr-evaluation" key={w.nazwa}>
                <div><b>{w.nazwa}</b>{humor && <p className="fr-comment">{opisy.karty[w.nazwa]}</p>}</div>
                <span className="fr-card-count">{kartyTekst(w)}</span>
              </div>)}
            </section>}
            <section className={`fr-panel ${raport.upomnienia.length ? "fr-alert" : ""}`}>
              <div className="fr-heading">
                <h3 className={raport.upomnienia.length ? "fr-warn" : "fr-good"}>{raport.upomnienia.length ? "⚠️ Do poprawy" : wstepne.length?"Dane z ostrzeżeniami jakości":"✅ Nikt nie odstaje"}</h3>
              </div>
              {raport.upomnienia.map(w => <div className="fr-evaluation" key={w.nazwa}>
                <div><b>{w.nazwa}</b><small>{w.flagi.map(f => f.tekst).join("; ")}</small>{humor && <p className="fr-comment">{opisy.upom[w.nazwa]}</p>}</div>
                <div className="fr-eval-value"><strong>{wartosc(w)}</strong><small className={kolorRatio(w.ratio)}>{procent(w)}</small></div>
              </div>)}
            </section>
            <button type="button" onClick={kopiuj} className="fr-copy fr-copy-report">{skopiowano ? "✅ Skopiowano" : "📋 Kopiuj raport (tekst do czatu)"}</button>

            <ReportGraphic mode={tryb} period={okres ? new Date(okres.od).toLocaleDateString("pl-PL") + " – " + new Date(okres.do).toLocaleDateString("pl-PL") : "cały sezon"} medalists={raport.pochwaly} median={raport.medGlowna} winner={progress.winner} />
            <section className="fr-panel fr-ranking">
              <div className="fr-heading"><h3>⚔ Ranking FAMILY</h3><span>{wiersze.length} graczy</span></div>
              <div className="fr-legend"><span>{jednostka} · {dane.ileWalk} walk</span><span>│ 100% mediany</span></div>
              <ol className="fr-rows" aria-label="Wszyscy po kolei">
                {wiersze.map((w, i) => (
                  <li key={w.nazwa} className="fr-rank-row">
                    <span className="fr-rank-no">{i+1}</span><b className="fr-name">{w.nazwa}</b>
                    <strong className={`fr-value ${kolorRatio(w.ratio)}`}>{tryb==="azja"&&Object.prototype.hasOwnProperty.call(wstepneMapa,w.nazwa)?"+"+fmt(wstepneMapa[w.nazwa])+"*":wartosc(w)}</strong>
                    <span className="fr-detail">
                      {tryb === "azja" && szczegoly[w.nazwa] && <>{szczegoly[w.nazwa].od} → {szczegoly[w.nazwa].do} <span title="data ostatniego poziomu zapisanego przy walce">({new Date(szczegoly[w.nazwa].tDo).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" })})</span></>}
                      {tryb === "europa" && <>{w.udzial == null ? "—" : `${Math.round(w.udzial * raport.lacznaWalka)}/${raport.lacznaWalka}`} walk</>}
                    </span>
                    <span className={`fr-card-count ${w.karty && w.karty.odchylenie <= -0.75 ? "fr-warn" : ""}`}>{kartyTekst(w)}</span>
                    <span className="fr-meter" aria-hidden="true">{w.ratio != null && <i className={kolorRatio(w.ratio)} style={{width: `${Math.max(0, Math.min(100, w.ratio * 50))}%`}} />}</span>
                    <strong className={`fr-percent ${kolorRatio(w.ratio)}`}>{procent(w)}</strong>
                  </li>
                ))}
              </ol>
              <p className="fr-note">Złota kreska = 100% mediany gangu. Poniżej 60% = odstaje, poniżej 35% = mocno odstaje. Brak danych nie jest oceną. Paski kończą się na 200%; liczby pokazują pełny wynik.</p>
              {tryb==="azja"&&wstepne.length>0&&<p className="fr-note">* Zapisany przyrost z WALKI z ostrzeżeniem jakości — w rankingu, bez automatycznych wyróżnień i upomnień LVL.</p>}
              <p className="fr-note">Karty: ocena liczy zamknięte kręgi plus diamentowe karty w obecnym kręgu (złote zbierają się same), więc ktoś tuż po zamknięciu kręgu nie jest karany. Osoby bez danych (np. nowe) nie są oceniane.</p>
            </section>
          </>
        )}

        <section className="fr-panel fr-individual">
          <h3>👤 Raporty indywidualne</h3>
          <p className="fr-note">Poziomy, obrażenia, obecność, karty i miejsca w gangu. Okres i liczba Card Heistów jak w raporcie wyżej.</p>
          <label className="fr-label" htmlFor="fr-player-select">Wybierz gracza</label>
          <select id="fr-player-select" value={wybranyCzlonek} onChange={(e) => setWybranyCzlonek(e.target.value)}>
            <option value="">— wybierz osobę —</option>
            <option value="__wszyscy">👥 Wszyscy (od najlepszych)</option>
            {[...indyw.profile].sort((a, b) => a.nazwa.localeCompare(b.nazwa, "pl")).map((p) => <option key={p.nazwa} value={p.nazwa}>{p.nazwa}</option>)}
          </select>
          {wybranyCzlonek === "__wszyscy" && <button type="button" className="fr-copy fr-copy-all" onClick={() => kopiujInd("__wszyscy", profileLista.map(tekstOsoby).join("\n\n"))}>{skopiowanoInd === "__wszyscy" ? "✅ Skopiowano" : "📋 Kopiuj wszystkie raporty"}</button>}
          {wybraneProfile.map(kartaOsoby)}
        </section>
      </div>
    </div>
  );
}
