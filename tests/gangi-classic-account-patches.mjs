// Owner-approved exception to the frozen classic edition (2027-01-01): a similar nick with an impossible level change is another account.
// Reversing these exact edits must still restore the historical bfe60a6 algorithm and view.
export const accountPatches = {
  "gangiClassicLogika.js": [
    [
      "// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], nowi:[{n,l,m}], odeszli:[{n,l,m}], deltaMoc }\nexport function porownaj(stare, nowe) {",
      "// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], konta:[{nick,nickPoprzedni,m,bylo,jest}], nowi:[{n,l,m,konto}], odeszli:[{n,l,m,konto}], deltaMoc }\n\n// Poziom w grze nie spada, a rośnie powoli. Podobny (nie identyczny) nick ze spadkiem albo skokiem ponad limit to inne konto.\n// Limit skoku: 250 lvl albo dziennie 60 lvl / 3% poziomu; gdy nicki różnią się cyfrą (typowe drugie konto), o połowę mniej.\n// Bez dat zdjęć sprawdzamy tylko spadek.\nconst cyfry = (n) => normNazwa(n).replace(/\\D/g, \"\");\nfunction inneKonto(a, b, dni) {\n  const tempo = cyfry(a.n) === cyfry(b.n) ? 1 : 0.5;\n  return b.l < a.l || (dni != null && b.l - a.l > Math.max(250, dni * tempo * Math.max(60, a.l * 0.03)));\n}\n\n// „Zmianę konta” podpowiadamy tylko przy naprawdę bliskim nicku: wspólny tag gangu zawyża podobieństwo.\nfunction bliskiNick(a, b) {\n  const x = normNazwa(a), y = normNazwa(b);\n  const rdzen = x.replace(/\\d+/g, \"\");\n  return odlegloscEdycyjna(x, y) <= 2 || (rdzen.length >= 4 && rdzen === y.replace(/\\d+/g, \"\"));\n}\n\n// Odczyt zdjęcia potrafi przekręcić wspólny tag całego gangu (SpaⓇ → SpaⓅ, SpaⓅtans), dlatego porównujemy też sam rdzeń nicku.\n// Ozdobne litery sprowadzamy do zwykłych tylko w tym porównaniu.\nconst PODOBNE = { \"ƶ\": \"z\", \"ŧ\": \"t\", \"ʒ\": \"e\", \"3\": \"e\", \"ɇ\": \"e\", \"η\": \"n\", \"β\": \"b\", \"σ\": \"s\", \"ς\": \"s\", \"ħ\": \"h\", \"ҥ\": \"h\", \"ⱨ\": \"h\", \"ø\": \"o\", \"ο\": \"o\", \"0\": \"o\", \"¢\": \"c\", \"₵\": \"c\", \"α\": \"a\", \"ı\": \"i\", \"1\": \"i\" };\nfunction szkielet(n) {\n  const zwykle = [...String(n || \"\").normalize(\"NFKD\").replace(/[\\u0300-\\u036f]/g, \"\").toLowerCase()].map((z) => PODOBNE[z] || z).join(\"\");\n  return normNazwa(zwykle);\n}\n\n// Tag = początek nicku (min. 3 znaki) wspólny dla co najmniej 3 graczy i 25% składu; najdłuższy z tak samo częstych.\nfunction tagiGangu(gracze) {\n  const szkielety = gracze.map((g) => szkielet(g.n)), ile = new Map();\n  szkielety.forEach((x) => { for (let i = 3; i <= x.length - 3; i++) ile.set(x.slice(0, i), (ile.get(x.slice(0, i)) || 0) + 1); });\n  const czeste = [...ile].filter(([, n]) => n >= 3 && n >= szkielety.length * 0.25);\n  return czeste.filter(([t, n]) => !czeste.some(([u, m]) => u !== t && u.startsWith(t) && m === n)).map(([t]) => t);\n}\n\nfunction rdzenie(nick, tagi) {\n  const x = szkielet(nick);\n  const bez = tagi.filter((t) => x.startsWith(t) && x.length - t.length >= 3).map((t) => x.slice(t.length));\n  return { lista: bez.length ? bez : [x], tag: bez.length > 0 };\n}\n\n// Zwraca { d, pewne } dla najbliższych rdzeni albo null; gdy żaden nick nie ma tagu, to nie ten przypadek.\nfunction zgodnyRdzen(a, b) {\n  if (!a.tag && !b.tag) return null;\n  let naj = null;\n  a.lista.forEach((x) => b.lista.forEach((y) => {\n    const dl = Math.max(x.length, y.length), d = odlegloscEdycyjna(x, y) / dl;\n    if (d <= 0.25 && (!naj || d < naj.d)) naj = { d, pewne: dl >= (d ? 5 : 4) };\n  }));\n  return naj;\n}\n\nexport function porownaj(stare, nowe) {"
    ],
    [
      "  // przebieg 2: podobna nazwa (literówki OCR), pewne tylko gdy poziom nie spadł\n  const kandydaci = [];",
      "  // przebieg 2: podobna nazwa (literówki OCR), tylko gdy zmiana poziomu jest możliwa\n  const tsA = stare.ts || dataNaTs(stare.data), tsB = nowe.ts || dataNaTs(nowe.data);\n  const dni = tsA && tsB ? Math.max(0, (tsB - tsA) / DZIEN) : null;\n  const konta = [], innaOsoba = [];\n  const kandydaci = [];"
    ],
    [
      "    if (d <= 0.25) kandydaci.push({ a, b, d, gain: b.l - a.l });",
      "    if (d <= 0.25) (inneKonto(a, b, dni) ? innaOsoba : kandydaci).push({ a, b, d, gain: b.l - a.l });"
    ],
    [
      "  kandydaci.sort((x, y) => x.d - y.d || Math.abs(x.gain) - Math.abs(y.gain));\n  kandydaci.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, c.gain >= 0); });",
      "  const wgNicku = (x, y) => x.d - y.d || Math.abs(x.gain) - Math.abs(y.gain);\n  kandydaci.sort(wgNicku);\n  kandydaci.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, true); });\n  // przebieg 2b: ten sam rdzeń nicku po obcięciu tagu gangu; przy dwóch pasujących graczach nie zgadujemy\n  const tagiA = tagiGangu(A), tagiB = tagiGangu(B);\n  if (tagiA.length || tagiB.length) {\n    const wolneA = A.filter((a) => !a.uzyty), wolneB = B.filter((b) => !b.uzyty);\n    const rA = new Map(wolneA.map((a) => [a, rdzenie(a.n, tagiA)])), rB = new Map(wolneB.map((b) => [b, rdzenie(b.n, tagiB)]));\n    const rdzen = [];\n    wolneB.forEach((b) => wolneA.forEach((a) => {\n      const z = zgodnyRdzen(rA.get(a), rB.get(b));\n      if (!z) return;\n      if (inneKonto(a, b, dni)) { if (z.pewne) innaOsoba.push({ a, b, d: z.d, gain: b.l - a.l, rdzen: true }); }\n      else rdzen.push({ a, b, ...z });\n    }));\n    [(c) => c.d === 0, () => true].forEach((etap) => {\n      const c = rdzen.filter((x) => etap(x) && !x.a.uzyty && !x.b.uzyty);\n      c.filter((x) => c.every((y) => y === x || (y.a !== x.a && y.b !== x.b))).forEach((x) => polacz(x.a, x.b, x.pewne));\n    });\n  }\n  innaOsoba.sort(wgNicku);\n  innaOsoba.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty && (c.rdzen || bliskiNick(c.a.n, c.b.n))) {\n    c.a.uzyty = c.b.uzyty = true; c.a.konto = c.b.konto = true;\n    konta.push({ nick: c.b.n, nickPoprzedni: c.a.n, m: c.b.m, bylo: c.a.l, jest: c.b.l });\n  } });"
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
      "export function posortowane(gang) {\n  return [...(gang.snapshoty || [])].map((s) => ({ ...s, ts: s.ts || dataNaTs(s.data) }))",
      "// Odczyt zdjęcia myli znaczek w kółku w tagu (SpaⓅ zamiast SpaⓇ). Wzorem jest zapisana nazwa gangu, np. „SpaⓇtans”.\n// Poprawiamy tylko ten znaczek i końcówkę nazwy doklejoną do nicku (gdy te same nicki widać gdzieś bez niej).\n// Zwraca nową listę graczy; zapisanych zdjęć nie zmienia.\nexport function poprawNicki(gang, gracze) {\n  const KOLKO = \"(?:[\\\\u24B6-\\\\u24E9®©℗]\\\\uFE0F?)\";\n  const wzor = String(gang.nazwa || \"\").match(new RegExp(`^(.*?)(${KOLKO})(.*)$`, \"u\"));\n  const poczatek = wzor ? wzor[1].trimStart() : \"\";\n  if ([...poczatek].length < 2) return gracze;\n  const koniec = wzor[3].trim().toLowerCase();\n  const rozbij = (n) => {\n    const s = String(n || \"\").trimStart();\n    if (s.slice(0, poczatek.length).toLowerCase() !== poczatek.toLowerCase()) return null;\n    const z = s.slice(poczatek.length).match(new RegExp(`^${KOLKO}(.*)$`, \"u\"));\n    if (!z || !z[1].trim()) return null;\n    const reszta = z[1], doklejona = koniec.length > 0 && reszta.toLowerCase().startsWith(koniec) && /^\\s+\\S/.test(reszta.slice(koniec.length));\n    return { reszta, rdzen: doklejona ? reszta.slice(koniec.length).trim() : reszta, doklejona };\n  };\n  const wszystkie = [...(gang.snapshoty || []).flatMap((s) => s.gracze || []), ...gracze].map((g) => rozbij(g.n)).filter(Boolean);\n  const bezKonca = new Set(wszystkie.filter((x) => !x.doklejona).map((x) => szkielet(x.rdzen)));\n  const dowody = new Set(wszystkie.filter((x) => x.doklejona).map((x) => szkielet(x.rdzen)).filter((x) => bezKonca.has(x)));\n  return gracze.map((g) => {\n    const x = rozbij(g.n);\n    return x ? { ...g, n: poczatek + wzor[2] + (dowody.size >= 2 ? x.rdzen : x.reszta) } : g;\n  });\n}\n\nexport function posortowane(gang) {\n  return [...(gang.snapshoty || [])].map((s) => ({ ...s, gracze: poprawNicki(gang, s.gracze || []), ts: s.ts || dataNaTs(s.data) }))"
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
      "  // gracz po zmianie konta: przyrost od pierwszego zdjęcia, na którym widać nowe konto (nigdy względem starego)\n  const startKonta = (x) => {\n    const pierwsze = s.find((y) => y.ts > poprz.ts && (y.gracze || []).some((g) => L.normNazwa(g.n) === L.normNazwa(x.nick)));\n    const g = pierwsze && pierwsze.ts < ostatni.ts ? pierwsze.gracze.find((y) => L.normNazwa(y.n) === L.normNazwa(x.nick)) : null;\n    return g && g.l <= x.jest ? g.l : null;\n  };\n  const nowi = roznica ? "
    ],
    [
      "                </tr>\n              ))}\n            </tbody>\n          </table>\n        </div>\n      ) : <div",
      "                </tr>\n              ))}\n              {roznica.konta.map((x) => { const start = startKonta(x); return (\n                <tr key={\"konto\" + x.m}>\n                  <td style={{ padding: \"2px 0\" }}>{x.nick} <span title=\"nowe konto, przyrost od pierwszego zdjęcia z tym kontem\">🔄</span></td>\n                  <td>{start == null ? \"—\" : fmt(start)}</td><td>{fmt(x.jest)}</td>\n                  <td style={{ color: start == null ? \"#4db8ff\" : kolorDelta(x.jest - start), fontWeight: \"bold\" }}>{start == null ? \"nowe konto\" : `${znak(x.jest - start)}${fmt(x.jest - start)}`}</td>\n                </tr>\n              ); })}\n            </tbody>\n          </table>\n        </div>\n      ) : <div"
    ],
    [
      "gracze: scal.gracze, uwagi: [",
      "gracze: istn ? L.poprawNicki(istn, scal.gracze) : scal.gracze, uwagi: ["
    ]
  ]
};
