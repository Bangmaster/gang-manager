// Owner-approved exception to the frozen classic edition (2027-01-01): a similar nick with an impossible level change is another account;
// clean nicks, player recognition and "Kto to?" live in src/gangiNicki.mjs.
// Reversing these exact edits must still restore the historical bfe60a6 algorithm and view.
export const accountPatches = {
  "gangiClassicLogika.js": [
    [
      "const DZIEN = 86400000;",
      "import { kluczNicku, zdjeciaZNickami } from \"./gangiNicki.mjs\";\n\nconst DZIEN = 86400000;"
    ],
    [
      "// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], nowi:[{n,l,m}], odeszli:[{n,l,m}], deltaMoc }\nexport function porownaj(stare, nowe) {",
      "// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], konta:[{nick,nickPoprzedni,m,bylo,jest}], nowi:[{n,l,m,konto}], odeszli:[{n,l,m,konto}], deltaMoc }\n\n// Poziom w grze nie spada, a rośnie powoli. Podobny (nie identyczny) nick ze spadkiem albo skokiem ponad limit to inne konto.\n// Limit skoku: 250 lvl albo dziennie 60 lvl / 3% poziomu; gdy nicki różnią się cyfrą (typowe drugie konto), o połowę mniej.\n// Bez dat zdjęć sprawdzamy tylko spadek.\nconst cyfry = (n) => normNazwa(n).replace(/\\D/g, \"\");\nfunction inneKonto(a, b, dni) {\n  const tempo = cyfry(a.n) === cyfry(b.n) ? 1 : 0.5;\n  return b.l < a.l || (dni != null && b.l - a.l > Math.max(250, dni * tempo * Math.max(60, a.l * 0.03)));\n}\n\n// „Zmianę konta” podpowiadamy tylko przy naprawdę bliskim nicku: wspólny tag gangu zawyża podobieństwo.\nfunction bliskiNick(a, b) {\n  const x = normNazwa(a), y = normNazwa(b);\n  const rdzen = x.replace(/\\d+/g, \"\");\n  return odlegloscEdycyjna(x, y) <= 2 || (rdzen.length >= 4 && rdzen === y.replace(/\\d+/g, \"\"));\n}\n\nexport function porownaj(stare, nowe) {"
    ],
    [
      "  // przebieg 2: podobna nazwa (literówki OCR), pewne tylko gdy poziom nie spadł\n  const kandydaci = [];",
      "  // Osoby prowadzi już gangiNicki.mjs, więc to, czego tam nie połączono, może być tu najwyżej niepewne („?”).\n  // przebieg 2: podobna nazwa (literówki OCR), tylko gdy zmiana poziomu jest możliwa\n  const tsA = stare.ts || dataNaTs(stare.data), tsB = nowe.ts || dataNaTs(nowe.data);\n  const dni = tsA && tsB ? Math.max(0, (tsB - tsA) / DZIEN) : null;\n  const konta = [], innaOsoba = [];\n  const kandydaci = [];"
    ],
    [
      "    if (d <= 0.25) kandydaci.push({ a, b, d, gain: b.l - a.l });",
      "    if (d <= 0.25 && !b.osobny) (inneKonto(a, b, dni) ? innaOsoba : kandydaci).push({ a, b, d, gain: b.l - a.l });"
    ],
    [
      "  kandydaci.sort((x, y) => x.d - y.d || Math.abs(x.gain) - Math.abs(y.gain));\n  kandydaci.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, c.gain >= 0); });",
      "  const wgNicku = (x, y) => x.d - y.d || Math.abs(x.gain) - Math.abs(y.gain);\n  kandydaci.sort(wgNicku);\n  kandydaci.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, c.b.surowy == null); });\n  innaOsoba.sort(wgNicku);\n  innaOsoba.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty && bliskiNick(c.a.n, c.b.n)) {\n    c.a.uzyty = c.b.uzyty = true; c.a.konto = c.b.konto = true;\n    konta.push({ nick: c.b.n, nickPoprzedni: c.a.n, m: c.b.m, bylo: c.a.l, jest: c.b.l });\n  } });"
    ],
    [
      "B.filter((b) => !b.uzyty).map((b) => ({ n: b.n, l: b.l, m: b.m }));",
      "B.filter((b) => !b.uzyty || b.konto).map((b) => ({ n: b.n, l: b.l, m: b.m, konto: !!b.konto }));"
    ],
    [
      "A.filter((a) => !a.uzyty).map((a) => ({ n: a.n, l: a.l, m: a.m }));",
      "A.filter((a) => !a.uzyty || a.konto).map((a) => ({ n: a.n, l: a.l, m: a.m, konto: !!a.konto }));"
    ],
    [
      "return { zmiany, nowi, odeszli, deltaMoc",
      "return { zmiany, konta, nowi, odeszli, deltaMoc"
    ],
    [
      "prawdopodobnie błędny odczyt.`); }\n    });\n",
      "prawdopodobnie błędny odczyt.`); }\n    });\n    p.konta.forEach((z) => {\n      if (z.jest < z.bylo) { podejrzane.add(z.m); ostrzezenia.push(`${z.nick}: poziom spadł z ${z.bylo} (${z.nickPoprzedni}) do ${z.jest} — błędny odczyt albo zmiana konta.`); }\n    });\n"
    ],
    [
      "export function posortowane(gang) {\n  return [...(gang.snapshoty || [])].map((s) => ({ ...s, ts: s.ts || dataNaTs(s.data) })).filter((s) => s.ts).sort((a, b) => a.ts - b.ts);\n}\n",
      "// Zdjęcia w kolejności dat, z czystymi nickami i jedną pisownią dla każdej osoby (gangiNicki.mjs).\nexport const posortowane = zdjeciaZNickami;\n"
    ],
    [
      "const wiersz = { m, n: String(g.nazwa || \"\").trim(), l: Math.round(Number(g.poziom)) || 0 };",
      "const pelny = String(g.nazwa || g.nick || \"\").trim();\n    const wiersz = { m, n: String(g.nick || \"\").trim(), pelny, l: Math.round(Number(g.poziom)) || 0 };"
    ],
    [
      "normNazwa(stary.n) !== normNazwa(wiersz.n)) {\n      uwagi.push(`Miejsce ${m} odczytano różnie na dwóch screenach (${stary.n} ${stary.l} / ${wiersz.n} ${wiersz.l})",
      "kluczNicku(stary.n || stary.pelny) !== kluczNicku(wiersz.n || wiersz.pelny)) {\n      uwagi.push(`Miejsce ${m} odczytano różnie na dwóch screenach (${stary.n || stary.pelny} ${stary.l} / ${wiersz.n || wiersz.pelny} ${wiersz.l})"
    ],
    [
      "if (gain >= 0 && gain <= 250 && podob",
      "if (!b.osobny && gain >= 0 && gain <= 250 && podob"
    ]
  ],
  "GangiClassicView.js": [
    [
      "const roznica = ostatni && poprz ? L.porownaj(poprz, ostatni) : null;",
      "const roznica = ostatni && poprz ? L.porownaj(poprz, ostatni) : null;\n  const nowi = roznica ? roznica.nowi.filter((x) => !x.konto) : [], odeszli = roznica ? roznica.odeszli.filter((x) => !x.konto) : [];"
    ],
    [
      "{roznica.nowi.length > 0 && ",
      "{nowi.length > 0 && "
    ],
    [
      "➕ Nowi: {roznica.nowi.map(",
      "➕ Nowi: {nowi.map("
    ],
    [
      "{roznica.odeszli.length > 0 && ",
      "{odeszli.length > 0 && "
    ],
    [
      "➖ Odeszli: {roznica.odeszli.map((x) => `${x.n} (${fmt(x.l)})`).join(\", \")}</div>}",
      "➖ Odeszli: {odeszli.map((x) => `${x.n} (${fmt(x.l)})`).join(\", \")}</div>}\n          {roznica.konta.map((x) => <div key={x.m} style={{ color: \"#4db8ff\", marginBottom: 3, overflowWrap: \"anywhere\" }}>🔄 Prawdopodobnie zmiana konta: {x.nickPoprzedni} ({fmt(x.bylo)}) → {x.nick} ({fmt(x.jest)})</div>)}"
    ],
    [
      "  const nowi = roznica ? ",
      "  // każde „?” z kolejnych zdjęć i z wybranego okresu, które człowiek może rozstrzygnąć jednym stuknięciem\n  const niepewni = useMemo(() => {\n    const z = L.posortowane(gang), pary = z.slice(1).map((x, i) => [z[i], x]), widziane = new Map();\n    if (z.length > 1) pary.push([poprz || z[0], z[z.length - 1]]);\n    pary.forEach(([a, b]) => L.porownaj(a, b).zmiany.filter((x) => !x.pewne).forEach((x) => {\n      const k = x.nickPoprzedni + \"|\" + x.nick;\n      if (!widziane.has(k) && polaczGraczy(gang, x.nick, x.nickPoprzedni)) widziane.set(k, { stary: x.nickPoprzedni, nowy: x.nick, bylo: x.bylo, jest: x.jest });\n    }));\n    return [...widziane.values()];\n  }, [gang, poprz]);\n  // tabelka pokazuje cały obecny skład: nowy gracz i nowe konto mają przyrost od pierwszego zdjęcia, na którym je widać\n  const startKonta = (x) => {\n    const pierwsze = s.find((y) => y.ts > poprz.ts && (y.gracze || []).some((g) => L.normNazwa(g.n) === L.normNazwa(x.nick)));\n    const g = pierwsze && pierwsze.ts < ostatni.ts ? pierwsze.gracze.find((y) => L.normNazwa(y.n) === L.normNazwa(x.nick)) : null;\n    return g && g.l <= x.jest ? g.l : null;\n  };\n  const nowi = roznica ? "
    ],
    [
      "                </tr>\n              ))}\n            </tbody>\n          </table>\n        </div>\n      ) : <div",
      "                </tr>\n              ))}\n              {[...roznica.konta, ...nowi.map((x) => ({ nick: x.n, m: x.m, jest: x.l, nowy: true }))].sort((a, b) => b.jest - a.jest).map((x) => { const start = startKonta(x); return (\n                <tr key={\"dolaczyl\" + x.m}>\n                  <td style={{ padding: \"2px 0\" }}>{x.nick} <span title={x.nowy ? \"nowy gracz\" : \"nowe konto\"}>{x.nowy ? \"🆕\" : \"🔄\"}</span></td>\n                  <td>{start == null ? \"—\" : fmt(start)}</td><td>{fmt(x.jest)}</td>\n                  <td style={{ color: start == null ? \"#4db8ff\" : kolorDelta(x.jest - start), fontWeight: \"bold\" }}>{start == null ? (x.nowy ? \"nowy\" : \"nowe konto\") : `${znak(x.jest - start)}${fmt(x.jest - start)}`}</td>\n                </tr>\n              ); })}\n            </tbody>\n          </table>\n          {(nowi.length > 0 || roznica.konta.length > 0) && <div style={{ fontSize: 11, color: \"var(--muted)\", marginTop: 6, lineHeight: 1.5 }}>{[nowi.length > 0 && \"🆕 nowy gracz\", roznica.konta.length > 0 && \"🔄 nowe konto\"].filter(Boolean).join(\", \")}: „Było” to poziom z pierwszego zdjęcia po dołączeniu.</div>}\n        </div>\n      ) : <div"
    ],
    [
      "import * as L from \"./gangiClassicLogika\";",
      "import * as L from \"./gangiClassicLogika\";\nimport { ktoToJest, nickiZOdczytu, oddzielGracza, polaczGraczy, poprawNick, reczniePolaczeni, rozlaczGracza } from \"./gangiNicki.mjs\";"
    ],
    [
      "zapisz najlepiej jak potrafisz\nIgnoruj flagi, napisy BOSS / CPT,",
      "zapisz najlepiej jak potrafisz\n- nick: ta sama nazwa zapisana zwykłymi literami, BEZ przedrostka (tagu) gangu wspólnego dla większości graczy i bez ozdób, serc, gwiazdek i emoji. Ozdobne litery zamień na zwykłe, które przypominają, np. \"✨XY✨ ₳Đ₳₥ ✨\" → \"ADAM\", \"HeⓇ☠️Mαяεk☠️\" → \"Marek\", \"q77ⓉⓄⓂⒺⓀq\" → \"TOMEK\". Polskie litery (ą, ć, ę, ł, ń, ó, ś, ź, ż) i cyfry zostaw: \"Świerszcz\" to nie \"Swierszcz\"\n  Przekreślone i ozdobne znaki: ₮ Ŧ τ = T (nigdy F), ł ɨ ι w nicku z wielkich liter = I (nigdy L), ₱ = P, Ø σ = O, Ɽ Я = R, ₳ Λ α = A, Ɇ Σ ε = E, ₴ = S, ₦ И η = N, ₵ ¢ = C, Ʉ = U, ₭ = K, ℓ = l. Nick to zwykle imię, ksywka albo słowo, więc wybierz odczyt, który ma sens, np. \"₳₦ł₮₳\" → \"ANITA\", nie \"ANLFA\"\nIgnoruj flagi, napisy BOSS / CPT, napisy na ramkach avatarów (np. HACIENDA, CARTEL, CIRCUS),"
    ],
    [
      "\"nazwa\":\"SH2 giermek\",\"poziom\":2084}",
      "\"nazwa\":\"SH2 giermek\",\"nick\":\"giermek\",\"poziom\":2084}"
    ],
    [
      "  }, [wybrany, podglad.data]);\n",
      "  }, [wybrany, podglad.data]);\n  const kto = useMemo(() => ktoToJest(wybrany, podglad.data, podglad.gracze), [wybrany, podglad.data, podglad.gracze]);\n  // kontrola poziomów porównuje osoby, więc rozpoznany gracz występuje w niej pod dotychczasowym nickiem\n  const rozpoznani = useMemo(() => podglad.gracze.map((g, i) => (kto.wiersze[i]?.nazwa ? { ...g, n: kto.wiersze[i].nazwa } : g)), [podglad.gracze, kto]);\n  const doSprawdzenia = kto.wiersze.filter((w, i) => w && !w.nazwa && !podglad.gracze[i].nowy && kto.brakujacy.length > 0).length;\n"
    ],
    [
      "gracze: podglad.gracze }, poprzedni), [podglad.moc, podglad.liczba, podglad.gracze, poprzedni]);",
      "gracze: rozpoznani }, poprzedni), [podglad.moc, podglad.liczba, rozpoznani, poprzedni]);"
    ],
    [
      "      <div style={{ overflowX: \"auto\", marginTop: 8 }}>\n        <table style={{ width: \"100%\", borderCollapse: \"collapse\", fontSize: 12 }}>\n          <thead><tr style={{ color: \"var(--muted)\", textAlign: \"left\" }}><th style={{ padding: 4 }}>#</th>",
      "      {poprzedni && <div role=\"status\" style={{ fontSize: 12, marginTop: 8, color: doSprawdzenia ? \"#fa0\" : \"#0c6\" }}>\n        {`Rozpoznani gracze: ${kto.wiersze.filter((w) => w?.nazwa).length} z ${podglad.gracze.length}. `}{doSprawdzenia ? `Do sprawdzenia: ${doSprawdzenia}, patrz „Kto to?” pod nickiem.` : \"Nic do sprawdzenia.\"}\n      </div>}\n      <div style={{ overflowX: \"auto\", marginTop: 8 }}>\n        <table style={{ width: \"100%\", borderCollapse: \"collapse\", fontSize: 12 }}>\n          <thead><tr style={{ color: \"var(--muted)\", textAlign: \"left\" }}><th style={{ padding: 4 }}>#</th>"
    ],
    [
      "<td><input value={g.n} onChange={(e) => ustawGracza(i, { n: e.target.value })} style={{ ...pole, width: \"100%\", minWidth: 130 }} /></td>",
      "<td><input aria-label={`Nick, miejsce ${g.m}`} value={g.n} onChange={(e) => ustawGracza(i, { n: e.target.value, reczny: true })} style={{ ...pole, width: \"100%\", minWidth: 110 }} /><KtoTo gracz={g} wynik={kto.wiersze[i]} brakujacy={kto.brakujacy} onZmiana={(z) => ustawGracza(i, z)} /></td>"
    ],
    [
      "// ---------- podgląd i edycja odczytu przed zapisem ----------\n",
      "// ---------- „Kto to?” pod nickiem w podglądzie ----------\nfunction KtoTo({ gracz, wynik, brakujacy, onZmiana }) {\n  if (!wynik) return null;\n  const mala = { fontSize: 11, margin: \"3px 0 5px\", lineHeight: 1.5 };\n  const wybor = (e) => onZmiana(e.target.value === \"nowy\" ? { ten: undefined, nowy: true } : e.target.value ? { ten: e.target.value, nowy: undefined } : { ten: undefined, nowy: undefined });\n  const inny = wynik.nazwa && wynik.jak === \"nick\" ? null : wynik;\n  if (!inny) return null; // ten sam nick co ostatnio: nic nie pokazujemy\n  const rozpoznany = !!wynik.nazwa;\n  if (!rozpoznany && !gracz.nowy && !brakujacy.length) return <div style={{ ...mala, color: \"#4db8ff\" }}>➕ nowy gracz</div>;\n  const wartosc = gracz.nowy ? \"nowy\" : rozpoznany ? wynik.surowy : \"\";\n  return (\n    <div style={{ ...mala, color: rozpoznany ? \"#0c6\" : gracz.nowy ? \"#4db8ff\" : \"#fa0\" }}>\n      {!rozpoznany && !gracz.nowy && wynik.propozycja && <button type=\"button\" onClick={() => onZmiana({ ten: wynik.propozycja.surowy, nowy: undefined })} style={{ ...przycisk(\"0,200,100\"), padding: \"7px 10px\", marginBottom: 4, display: \"block\", width: \"100%\", textAlign: \"left\", overflowWrap: \"anywhere\" }}>✔ Tak, to {wynik.propozycja.nazwa} ({fmt(wynik.propozycja.l)})</button>}\n      <label>{rozpoznany ? \"✓ To \" : \"Kto to? \"}\n        <select aria-label={`Kto to, miejsce ${gracz.m}`} value={wartosc} onChange={wybor} style={{ ...pole, maxWidth: \"100%\", fontSize: 11 }}>\n          {!rozpoznany && !gracz.nowy && <option value=\"\">— wybierz —</option>}\n          {rozpoznany && <option value={wynik.surowy}>{wynik.nazwa} ({fmt(wynik.poprzednio)})</option>}\n          {brakujacy.map((b) => <option key={b.surowy} value={b.surowy}>{b.nazwa} ({fmt(b.l)})</option>)}\n          <option value=\"nowy\">➕ nowy gracz</option>\n        </select>\n      </label>\n    </div>\n  );\n}\n\n// ---------- podgląd i edycja odczytu przed zapisem ----------\n"
    ],
    [
      "gracze: podglad.gracze.map((g, i) => ({ m: i + 1, n: g.n.trim(), l: g.l })),",
      "gracze: podglad.gracze.map((g, i) => ({ m: i + 1, n: g.n.trim(), l: g.l, ...(g.ten ? { ten: g.ten } : {}), ...(g.nowy ? { nowy: true } : {}), ...(g.reczny ? { reczny: true } : {}) })),"
    ],
    [
      "gracze: scal.gracze, uwagi: [",
      "gracze: nickiZOdczytu(istn, scal.nazwa, scal.gracze), uwagi: ["
    ],
    [
      "onOznaczNasz }) {\n  const [tryb, setTryb] = useState(\"okres\");",
      "onOznaczNasz, onZapiszGang }) {\n  const [tryb, setTryb] = useState(\"okres\");"
    ],
    [
      "      {isAdmin && (\n        <div style={{ display: \"flex\", gap: 8, marginTop: 10, flexWrap: \"wrap\" }}>\n          {!gang.nasz",
      "      {isAdmin && onZapiszGang && ostatni && <LaczenieGraczy gang={gang} nowi={nowi} odeszli={odeszli} sklad={ostatni.gracze} niepewni={niepewni} onZapiszGang={onZapiszGang} />}\n      {isAdmin && (\n        <div style={{ display: \"flex\", gap: 8, marginTop: 10, flexWrap: \"wrap\" }}>\n          {!gang.nasz"
    ],
    [
      "// ---------- szczegóły jednego gangu ----------\n",
      "// ---------- ręczne łączenie w historii: ten „nowy” to tak naprawdę ten, który „odszedł” ----------\nfunction LaczenieGraczy({ gang, nowi, odeszli, sklad, niepewni, onZapiszGang }) {\n  const [nowy, setNowy] = useState(\"\"), [stary, setStary] = useState(\"\"), [zapis, setZapis] = useState(false);\n  const [kogo, setKogo] = useState(\"\"), [nick, setNick] = useState(\"\");\n  const polaczeni = reczniePolaczeni(gang);\n  const mozna = nowi.length > 0 && odeszli.length > 0;\n  const n = nowi.find((x) => x.n === nowy), s = odeszli.find((x) => x.n === stary);\n  const zapisz = async (nastepny) => {\n    if (!nastepny) { alert(\"Tych graczy nie da się połączyć: byli w gangu w tym samym czasie.\"); return; }\n    setZapis(true); await onZapiszGang(nastepny, gang); setZapis(false); setNowy(\"\"); setStary(\"\"); setKogo(\"\"); setNick(\"\");\n  };\n  const lista = { ...pole, width: \"100%\", minHeight: 40, marginTop: 4 }, naglowek = { fontWeight: \"bold\", marginTop: 12 };\n  return (\n    <details open={niepewni.length > 0} style={{ marginTop: 10, fontSize: 12 }}>\n      <summary style={{ cursor: \"pointer\", color: niepewni.length ? \"#fa0\" : \"#4db8ff\", padding: \"6px 0\" }}>✏️ Popraw graczy{niepewni.length ? ` (do potwierdzenia: ${niepewni.length})` : \"\"}</summary>\n      {niepewni.length > 0 && <div style={naglowek}>❓ Czy to ta sama osoba?</div>}\n      {niepewni.map((x) => <div key={x.stary + \"|\" + x.nowy} style={{ marginTop: 8, overflowWrap: \"anywhere\" }}>\n        <div>{x.stary} ({fmt(x.bylo)}) → {x.nowy} ({fmt(x.jest)})</div>\n        <div style={{ display: \"flex\", gap: 8, marginTop: 4 }}>\n          <button type=\"button\" disabled={zapis} aria-label={`Tak, ${x.nowy} to ${x.stary}`} onClick={() => zapisz(polaczGraczy(gang, x.nowy, x.stary))} style={{ ...przycisk(\"0,200,100\", zapis), flex: 1 }}>✔ Tak, ta sama</button>\n          <button type=\"button\" disabled={zapis} aria-label={`Nie, ${x.nowy} to ktoś inny`} onClick={() => zapisz(oddzielGracza(gang, x.nowy))} style={{ ...przycisk(\"150,150,150\", zapis), flex: 1 }}>✖ Ktoś inny</button>\n        </div>\n      </div>)}\n      {mozna && <div style={{ display: \"grid\", gap: 8 }}>\n        <div style={naglowek}>🔗 Połącz dwóch w jednego</div>\n        <label>Nowy gracz<select value={n ? nowy : \"\"} onChange={(e) => setNowy(e.target.value)} style={lista}><option value=\"\">— wybierz —</option>{nowi.map((x) => <option key={x.n} value={x.n}>{x.n} ({fmt(x.l)})</option>)}</select></label>\n        <label>To tak naprawdę<select value={s ? stary : \"\"} onChange={(e) => setStary(e.target.value)} style={lista}><option value=\"\">— wybierz —</option>{odeszli.map((x) => <option key={x.n} value={x.n}>{x.n} ({fmt(x.l)})</option>)}</select></label>\n        <button type=\"button\" disabled={!n || !s || zapis} onClick={() => zapisz(polaczGraczy(gang, nowy, stary))} style={przycisk(\"0,200,100\", !n || !s || zapis)}>{zapis ? \"⏳ Zapisuję...\" : \"🔗 Połącz\"}</button>\n      </div>}\n      <div style={{ display: \"grid\", gap: 8 }}>\n        <div style={naglowek}>✏️ Popraw nick</div>\n        <label>Gracz<select aria-label=\"Gracz do poprawy\" value={sklad.some((x) => x.n === kogo) ? kogo : \"\"} onChange={(e) => { setKogo(e.target.value); setNick(e.target.value); }} style={lista}><option value=\"\">— wybierz —</option>{sklad.map((x) => <option key={x.n} value={x.n}>{x.n} ({fmt(x.l)})</option>)}</select></label>\n        <label>Poprawny nick<input value={nick} maxLength={40} onChange={(e) => setNick(e.target.value)} style={lista} /></label>\n        <button type=\"button\" disabled={!kogo || !nick.trim() || nick.trim() === kogo || zapis} onClick={() => zapisz(poprawNick(gang, kogo, nick))} style={przycisk(\"0,200,100\", !kogo || !nick.trim() || nick.trim() === kogo || zapis)}>{zapis ? \"⏳ Zapisuję...\" : \"💾 Zapisz nick\"}</button>\n      </div>\n      {polaczeni.map((p) => <div key={p.data + p.m} style={{ display: \"flex\", gap: 8, alignItems: \"center\", marginTop: 8 }}>\n        <span style={{ flex: 1, minWidth: 0, overflowWrap: \"anywhere\" }}>{p.nazwa}: {p.inny ? \"oznaczono jako nowego gracza\" : \"połączono ręcznie\"} ({fmtData(Date.parse(`${p.data}T12:00:00`))})</span>\n        <button type=\"button\" disabled={zapis} onClick={() => zapisz(rozlaczGracza(gang, p.data, p.surowy, p.m))} style={{ ...przycisk(\"150,150,150\"), padding: \"6px 10px\" }}>Cofnij</button>\n      </div>)}\n    </details>\n  );\n}\n\n// ---------- szczegóły jednego gangu ----------\n"
    ],
    [
      "  const usunSnapshot = async (g, data) => {",
      "  const zapiszGang = async (nastepny, przed) => {\n    if(!isAdmin||!gotowe)return;\n    const ok = await withProtectedOperation(()=>subscriptions.save(nastepny,sezon,przed));\n    if (!ok) alert(\"Nie zapisano zmiany. Sprawdź aktualny sezon i dane.\");\n  };\n\n  const usunSnapshot = async (g, data) => {"
    ],
    [
      "onOznaczNasz={() => oznaczNasz(gangi[otwarty])} />",
      "onOznaczNasz={() => oznaczNasz(gangi[otwarty])} onZapiszGang={zapiszGang} />"
    ]
  ]
};
