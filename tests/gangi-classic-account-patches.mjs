// Owner-approved exception to the frozen classic edition (2027-01-01): a similar nick with an impossible level change is another account.
// Reversing these exact edits must still restore the historical bfe60a6 algorithm and view.
export const accountPatches = {
  "gangiClassicLogika.js": [
    [
      "// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], nowi:[{n,l,m}], odeszli:[{n,l,m}], deltaMoc }\nexport function porownaj(stare, nowe) {",
      "// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], konta:[{nick,nickPoprzedni,m,bylo,jest}], nowi:[{n,l,m,konto}], odeszli:[{n,l,m,konto}], deltaMoc }\n\n// Poziom w grze nie spada, a rośnie powoli. Podobny (nie identyczny) nick ze spadkiem albo skokiem ponad limit to inne konto.\n// Limit skoku: 250 lvl albo dziennie 30 lvl / 1,5% poziomu; bez dat zdjęć sprawdzamy tylko spadek.\nfunction inneKonto(a, b, dni) {\n  return b.l < a.l || (dni != null && b.l - a.l > Math.max(250, dni * Math.max(30, a.l * 0.015)));\n}\n\n// „Zmianę konta” podpowiadamy tylko przy naprawdę bliskim nicku: wspólny tag gangu zawyża podobieństwo.\nfunction bliskiNick(a, b) {\n  const x = normNazwa(a), y = normNazwa(b);\n  const rdzen = x.replace(/\\d+/g, \"\");\n  return odlegloscEdycyjna(x, y) <= 2 || (rdzen.length >= 4 && rdzen === y.replace(/\\d+/g, \"\"));\n}\n\nexport function porownaj(stare, nowe) {"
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
      "  const wgNicku = (x, y) => x.d - y.d || Math.abs(x.gain) - Math.abs(y.gain);\n  kandydaci.sort(wgNicku);\n  kandydaci.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, true); });\n  innaOsoba.sort(wgNicku);\n  innaOsoba.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty && bliskiNick(c.a.n, c.b.n)) {\n    c.a.uzyty = c.b.uzyty = true; c.a.konto = c.b.konto = true;\n    konta.push({ nick: c.b.n, nickPoprzedni: c.a.n, m: c.b.m, bylo: c.a.l, jest: c.b.l });\n  } });"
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
    ]
  ]
};
