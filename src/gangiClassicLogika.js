// Logika porównania gangów — czyste funkcje (bez Reacta i Firebase), łatwe do przetestowania.
// Dane: gang = { id, nazwa, nasz, snapshoty:[{ data:"2026-11-05", ts, moc, mocZLvl, dywizja, liczba, gracze:[{m,n,l}] }] }

const DZIEN = 86400000;

export function dataNaTs(data) {
  const t = Date.parse(`${data}T12:00:00`);
  return Number.isFinite(t) ? t : null;
}

export function dzisiajISO() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Normalizacja nazw: bez wielkości liter, diakrytyków, spacji i ozdobników (☆, ★, ™ itp.), zostają litery i cyfry
export function normNazwa(s) {
  return String(s || "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/ł/gi, "l")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function odlegloscEdycyjna(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let poprz = Array.from({ length: n + 1 }, (_, k) => k);
  for (let x = 1; x <= m; x++) {
    const biez = [x];
    for (let y = 1; y <= n; y++) {
      biez[y] = Math.min(poprz[y] + 1, biez[y - 1] + 1, poprz[y - 1] + (a[x - 1] === b[y - 1] ? 0 : 1));
    }
    poprz = biez;
  }
  return poprz[n];
}

function podobienstwo(a, b) {
  const x = normNazwa(a), y = normNazwa(b);
  const dl = Math.max(x.length, y.length);
  if (!dl) return 1;                       // obie puste: brak informacji
  return odlegloscEdycyjna(x, y) / dl;     // 0 = identyczne, 1 = zupełnie różne
}

// ---------- scalanie odczytów z kilku screenów ----------
// Wejście: tablica odczytów { gang:{nazwa,dywizja,moc,czlonkow,max}, gracze:[{miejsce,nazwa,poziom}] }
export function scalOdczyty(odczyty) {
  const ok = odczyty.filter(Boolean);
  const naglowki = ok.map((o) => o.gang || {});
  const nazwy = naglowki.map((g) => g.nazwa).filter(Boolean);
  const mocs = naglowki.map((g) => Number(g.moc)).filter((x) => Number.isFinite(x) && x > 0);
  const mocPopularna = mocs.sort((a, b) => a - b)[Math.floor(mocs.length / 2)] || null;
  const uwagi = [];
  if (new Set(mocs).size > 1) uwagi.push(`Na screenach odczytano różne wartości mocy gangu: ${[...new Set(mocs)].join(", ")}. Sprawdź nagłówek.`);
  const poMiejscu = new Map();
  ok.forEach((o) => (o.gracze || []).forEach((g) => {
    const m = Number(g.miejsce);
    if (!Number.isInteger(m) || m < 1) return;
    const wiersz = { m, n: String(g.nazwa || "").trim(), l: Math.round(Number(g.poziom)) || 0 };
    const stary = poMiejscu.get(m);
    if (!stary) poMiejscu.set(m, wiersz);
    else if (stary.l !== wiersz.l || normNazwa(stary.n) !== normNazwa(wiersz.n)) {
      uwagi.push(`Miejsce ${m} odczytano różnie na dwóch screenach (${stary.n} ${stary.l} / ${wiersz.n} ${wiersz.l}). Wybrano pierwszy odczyt.`);
    }
  }));
  const gracze = [...poMiejscu.values()].sort((a, b) => a.m - b.m);
  const g0 = naglowki.find((g) => g.nazwa) || {};
  return {
    nazwa: nazwy[0] || "",
    dywizja: Number(g0.dywizja) || null,
    moc: mocPopularna,
    liczba: Number(g0.czlonkow) || null,
    max: Number(g0.max) || null,
    gracze, uwagi,
  };
}

// ---------- kontrola poprawności zdjęcia stanu ----------
// Zwraca { bledy:[], ostrzezenia:[], podejrzane:Set<miejsce>, sumaLvl, zgodnaSuma }
export function sprawdzSnapshot(sn, poprzedni = null) {
  const bledy = [], ostrzezenia = [];
  const podejrzane = new Set();
  const g = [...(sn.gracze || [])].sort((a, b) => a.m - b.m);
  const sumaLvl = g.reduce((s, x) => s + (Number(x.l) || 0), 0);
  // 1. kolejne miejsca 1..N bez dziur
  g.forEach((x, i) => { if (x.m !== i + 1) { bledy.push(`Brak miejsca ${i + 1} (są miejsca: ${g.map((y) => y.m).join(", ")}). Wgraj brakujący screen.`); } });
  const dziury = bledy.length > 0;
  // 2. liczba graczy zgodna z nagłówkiem
  if (sn.liczba && g.length !== sn.liczba) bledy.push(`Odczytano ${g.length} graczy, a gang ma ${sn.liczba}.`);
  // 3. poziomy nie rosną wraz z miejscem (ranking jest po poziomie malejąco)
  for (let i = 1; i < g.length; i++) {
    if (g[i].l > g[i - 1].l) {
      podejrzane.add(g[i].m); podejrzane.add(g[i - 1].m);
      ostrzezenia.push(`Poziom na miejscu ${g[i].m} (${g[i].l}) jest wyższy niż na miejscu ${g[i - 1].m} (${g[i - 1].l}) — któryś odczyt jest błędny.`);
    }
  }
  // 4. suma poziomów = moc gangu
  let zgodnaSuma = null;
  const niepelne = dziury || (sn.liczba && g.length !== sn.liczba);
  if (sn.moc) {
    zgodnaSuma = sumaLvl === sn.moc;
    if (!zgodnaSuma) {
      const roz = sumaLvl - sn.moc;
      (niepelne ? ostrzezenia : bledy).push(`Suma poziomów (${sumaLvl}) nie zgadza się z mocą gangu (${sn.moc}), różnica ${roz > 0 ? "+" : ""}${roz}. Najpewniej źle odczytany jeden poziom.`);
    }
  } else {
    ostrzezenia.push("Nie odczytano mocy gangu z nagłówka — nie da się sprawdzić sumy poziomów.");
  }
  // 5. względem poprzedniego zdjęcia stanu: poziom gracza nie może spaść
  if (poprzedni) {
    const p = porownaj(poprzedni, sn);
    p.zmiany.forEach((z) => {
      if (z.delta < 0) { podejrzane.add(z.m); ostrzezenia.push(`${z.nick}: poziom spadł z ${z.bylo} do ${z.jest} — prawdopodobnie błędny odczyt.`); }
    });
    p.konta.forEach((z) => {
      if (z.jest < z.bylo) { podejrzane.add(z.m); ostrzezenia.push(`${z.nick}: poziom spadł z ${z.bylo} (${z.nickPoprzedni}) do ${z.jest} — błędny odczyt albo zmiana konta.`); }
    });
  }
  return { bledy, ostrzezenia, podejrzane, sumaLvl, zgodnaSuma };
}

// ---------- porównanie dwóch zdjęć stanu tego samego gangu ----------
// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], konta:[{nick,nickPoprzedni,m,bylo,jest}], nowi:[{n,l,m,konto}], odeszli:[{n,l,m,konto}], deltaMoc }

// Poziom w grze nie spada, a rośnie powoli. Podobny (nie identyczny) nick ze spadkiem albo skokiem ponad limit to inne konto.
// Limit skoku: 250 lvl albo dziennie 60 lvl / 3% poziomu; gdy nicki różnią się cyfrą (typowe drugie konto), o połowę mniej.
// Bez dat zdjęć sprawdzamy tylko spadek.
const cyfry = (n) => normNazwa(n).replace(/\D/g, "");
function inneKonto(a, b, dni) {
  const tempo = cyfry(a.n) === cyfry(b.n) ? 1 : 0.5;
  return b.l < a.l || (dni != null && b.l - a.l > Math.max(250, dni * tempo * Math.max(60, a.l * 0.03)));
}

// „Zmianę konta” podpowiadamy tylko przy naprawdę bliskim nicku: wspólny tag gangu zawyża podobieństwo.
function bliskiNick(a, b) {
  const x = normNazwa(a), y = normNazwa(b);
  const rdzen = x.replace(/\d+/g, "");
  return odlegloscEdycyjna(x, y) <= 2 || (rdzen.length >= 4 && rdzen === y.replace(/\d+/g, ""));
}

// Odczyt zdjęcia potrafi przekręcić wspólny tag całego gangu (SpaⓇ → SpaⓅ, SpaⓅtans), dlatego porównujemy też sam rdzeń nicku.
// Ozdobne litery sprowadzamy do zwykłych tylko w tym porównaniu.
const PODOBNE = { "ƶ": "z", "ŧ": "t", "ʒ": "e", "3": "e", "ɇ": "e", "η": "n", "β": "b", "σ": "s", "ς": "s", "ħ": "h", "ҥ": "h", "ⱨ": "h", "ø": "o", "ο": "o", "0": "o", "¢": "c", "₵": "c", "α": "a", "ı": "i", "1": "i" };
function szkielet(n) {
  const zwykle = [...String(n || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()].map((z) => PODOBNE[z] || z).join("");
  return normNazwa(zwykle);
}

// Tag = początek nicku (min. 3 znaki) wspólny dla co najmniej 3 graczy i 25% składu; najdłuższy z tak samo częstych.
function tagiGangu(gracze) {
  const szkielety = gracze.map((g) => szkielet(g.n)), ile = new Map();
  szkielety.forEach((x) => { for (let i = 3; i <= x.length - 3; i++) ile.set(x.slice(0, i), (ile.get(x.slice(0, i)) || 0) + 1); });
  const czeste = [...ile].filter(([, n]) => n >= 3 && n >= szkielety.length * 0.25);
  return czeste.filter(([t, n]) => !czeste.some(([u, m]) => u !== t && u.startsWith(t) && m === n)).map(([t]) => t);
}

function rdzenie(nick, tagi) {
  const x = szkielet(nick);
  const bez = tagi.filter((t) => x.startsWith(t) && x.length - t.length >= 3).map((t) => x.slice(t.length));
  return { lista: bez.length ? bez : [x], tag: bez.length > 0 };
}

// Zwraca { d, pewne } dla najbliższych rdzeni albo null; gdy żaden nick nie ma tagu, to nie ten przypadek.
function zgodnyRdzen(a, b) {
  if (!a.tag && !b.tag) return null;
  let naj = null;
  a.lista.forEach((x) => b.lista.forEach((y) => {
    const dl = Math.max(x.length, y.length), d = odlegloscEdycyjna(x, y) / dl;
    if (d <= 0.25 && (!naj || d < naj.d)) naj = { d, pewne: dl >= (d ? 5 : 4) };
  }));
  return naj;
}

export function porownaj(stare, nowe) {
  const A = (stare.gracze || []).map((x, i) => ({ ...x, i, uzyty: false }));
  const B = (nowe.gracze || []).map((x, i) => ({ ...x, i, uzyty: false }));
  const pary = [];
  const polacz = (a, b, pewne) => { a.uzyty = b.uzyty = true; pary.push({ a, b, pewne }); };

  // przebieg 1: identyczna znormalizowana nazwa (przy kilku takich samych — najbliższy poziom)
  B.forEach((b) => {
    if (b.uzyty) return;
    const nb = normNazwa(b.n);
    if (!nb) return;
    const kand = A.filter((a) => !a.uzyty && normNazwa(a.n) === nb).sort((x, y) => Math.abs(x.l - b.l) - Math.abs(y.l - b.l));
    if (kand.length) polacz(kand[0], b, true);
  });
  // przebieg 2: podobna nazwa (literówki OCR), tylko gdy zmiana poziomu jest możliwa
  const tsA = stare.ts || dataNaTs(stare.data), tsB = nowe.ts || dataNaTs(nowe.data);
  const dni = tsA && tsB ? Math.max(0, (tsB - tsA) / DZIEN) : null;
  const konta = [], innaOsoba = [];
  const kandydaci = [];
  B.forEach((b) => { if (!b.uzyty) A.forEach((a) => { if (!a.uzyty) {
    const d = podobienstwo(a.n, b.n);
    if (d <= 0.25) (inneKonto(a, b, dni) ? innaOsoba : kandydaci).push({ a, b, d, gain: b.l - a.l });
  } }); });
  const wgNicku = (x, y) => x.d - y.d || Math.abs(x.gain) - Math.abs(y.gain);
  kandydaci.sort(wgNicku);
  kandydaci.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, true); });
  // przebieg 2b: ten sam rdzeń nicku po obcięciu tagu gangu; przy dwóch pasujących graczach nie zgadujemy
  const tagiA = tagiGangu(A), tagiB = tagiGangu(B);
  if (tagiA.length || tagiB.length) {
    const wolneA = A.filter((a) => !a.uzyty), wolneB = B.filter((b) => !b.uzyty);
    const rA = new Map(wolneA.map((a) => [a, rdzenie(a.n, tagiA)])), rB = new Map(wolneB.map((b) => [b, rdzenie(b.n, tagiB)]));
    const rdzen = [];
    wolneB.forEach((b) => wolneA.forEach((a) => {
      const z = zgodnyRdzen(rA.get(a), rB.get(b));
      if (!z) return;
      if (inneKonto(a, b, dni)) { if (z.pewne) innaOsoba.push({ a, b, d: z.d, gain: b.l - a.l, rdzen: true }); }
      else rdzen.push({ a, b, ...z });
    }));
    [(c) => c.d === 0, () => true].forEach((etap) => {
      const c = rdzen.filter((x) => etap(x) && !x.a.uzyty && !x.b.uzyty);
      c.filter((x) => c.every((y) => y === x || (y.a !== x.a && y.b !== x.b))).forEach((x) => polacz(x.a, x.b, x.pewne));
    });
  }
  innaOsoba.sort(wgNicku);
  innaOsoba.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty && (c.rdzen || bliskiNick(c.a.n, c.b.n))) {
    c.a.uzyty = c.b.uzyty = true; c.a.konto = c.b.konto = true;
    konta.push({ nick: c.b.n, nickPoprzedni: c.a.n, m: c.b.m, bylo: c.a.l, jest: c.b.l });
  } });
  // przebieg 3: nazwy niepodobne, ale poziom zgodny (wzrost 0..250) — pozostałe pary, oznaczone jako niepewne
  const kand3 = [];
  B.forEach((b) => { if (!b.uzyty) A.forEach((a) => { if (!a.uzyty) {
    const gain = b.l - a.l;
    if (gain >= 0 && gain <= 250 && podobienstwo(a.n, b.n) <= 0.6) kand3.push({ a, b, gain });
  } }); });
  kand3.sort((x, y) => x.gain - y.gain);
  kand3.forEach((c) => { if (!c.a.uzyty && !c.b.uzyty) polacz(c.a, c.b, false); });

  const zmiany = pary.map(({ a, b, pewne }) => ({ nick: b.n, nickPoprzedni: a.n, m: b.m, bylo: a.l, jest: b.l, delta: b.l - a.l, pewne })).sort((x, y) => x.m - y.m);
  const nowi = B.filter((b) => !b.uzyty || b.konto).map((b) => ({ n: b.n, l: b.l, m: b.m, konto: !!b.konto }));
  const odeszli = A.filter((a) => !a.uzyty || a.konto).map((a) => ({ n: a.n, l: a.l, m: a.m, konto: !!a.konto }));
  const moc = (s) => s.moc || (s.gracze || []).reduce((t, x) => t + x.l, 0);
  return { zmiany, konta, nowi, odeszli, deltaMoc: moc(nowe) - moc(stare) };
}

// ---------- seria czasowa i wzrost w okresie ----------
export function mocSnapshotu(sn) {
  return sn.moc || sn.mocZLvl || (sn.gracze || []).reduce((t, x) => t + x.l, 0);
}

// Odczyt zdjęcia myli znaczek w kółku w tagu (SpaⓅ zamiast SpaⓇ). Wzorem jest zapisana nazwa gangu, np. „SpaⓇtans”.
// Poprawiamy tylko ten znaczek i końcówkę nazwy doklejoną do nicku (gdy te same nicki widać gdzieś bez niej).
// Zwraca nową listę graczy; zapisanych zdjęć nie zmienia.
export function poprawNicki(gang, gracze) {
  const KOLKO = "(?:[\\u24B6-\\u24E9®©℗]\\uFE0F?)";
  const wzor = String(gang.nazwa || "").match(new RegExp(`^(.*?)(${KOLKO})(.*)$`, "u"));
  const poczatek = wzor ? wzor[1].trimStart() : "";
  if ([...poczatek].length < 2) return gracze;
  const koniec = wzor[3].trim().toLowerCase();
  const rozbij = (n) => {
    const s = String(n || "").trimStart();
    if (s.slice(0, poczatek.length).toLowerCase() !== poczatek.toLowerCase()) return null;
    const z = s.slice(poczatek.length).match(new RegExp(`^${KOLKO}(.*)$`, "u"));
    if (!z || !z[1].trim()) return null;
    const reszta = z[1], doklejona = koniec.length > 0 && reszta.toLowerCase().startsWith(koniec) && /^\s+\S/.test(reszta.slice(koniec.length));
    return { reszta, rdzen: doklejona ? reszta.slice(koniec.length).trim() : reszta, doklejona };
  };
  const wszystkie = [...(gang.snapshoty || []).flatMap((s) => s.gracze || []), ...gracze].map((g) => rozbij(g.n)).filter(Boolean);
  const bezKonca = new Set(wszystkie.filter((x) => !x.doklejona).map((x) => szkielet(x.rdzen)));
  const dowody = new Set(wszystkie.filter((x) => x.doklejona).map((x) => szkielet(x.rdzen)).filter((x) => bezKonca.has(x)));
  return gracze.map((g) => {
    const x = rozbij(g.n);
    return x ? { ...g, n: poczatek + wzor[2] + (dowody.size >= 2 ? x.rdzen : x.reszta) } : g;
  });
}

export function posortowane(gang) {
  return [...(gang.snapshoty || [])].map((s) => ({ ...s, gracze: poprawNicki(gang, s.gracze || []), ts: s.ts || dataNaTs(s.data) })).filter((s) => s.ts).sort((a, b) => a.ts - b.ts);
}

// moc w danym momencie (interpolacja liniowa); poza zakresem zwraca null
export function mocNaDzien(gang, ts) {
  const s = posortowane(gang);
  if (!s.length) return null;
  if (ts < s[0].ts || ts > s[s.length - 1].ts) return null;
  for (let i = 0; i < s.length; i++) {
    if (s[i].ts === ts) return mocSnapshotu(s[i]);
    if (s[i].ts > ts) {
      const a = s[i - 1], b = s[i];
      const t = (ts - a.ts) / (b.ts - a.ts);
      return mocSnapshotu(a) + (mocSnapshotu(b) - mocSnapshotu(a)) * t;
    }
  }
  return mocSnapshotu(s[s.length - 1]);
}

// wzrost od momentu odTs do ostatniego zdjęcia; gdy odTs jest przed pierwszym zdjęciem, liczy od pierwszego
export function wzrostOkresu(gang, odTs) {
  const s = posortowane(gang);
  if (s.length < 2) return null;
  const pierwszy = s[0], ostatni = s[s.length - 1];
  const start = odTs == null || odTs <= pierwszy.ts ? pierwszy.ts : odTs;
  if (start >= ostatni.ts) return null;
  const m0 = start === pierwszy.ts ? mocSnapshotu(pierwszy) : mocNaDzien(gang, start);
  const m1 = mocSnapshotu(ostatni);
  if (m0 == null || !m0) return null;
  const dni = (ostatni.ts - start) / DZIEN;
  return { od: start, do: ostatni.ts, dni, m0, m1, delta: m1 - m0, pct: (m1 - m0) / m0 * 100, naTydzien: dni > 0 ? (m1 - m0) / dni * 7 : 0 };
}

// punkty do wykresu: [{ts, wartosc}] — absolutne albo względne (% względem startu okresu)
export function serieDoWykresu(gang, odTs, wzgledne) {
  const s = posortowane(gang).filter((x) => odTs == null || x.ts >= odTs);
  if (!s.length) return [];
  let baza = mocSnapshotu(s[0]);
  const punkty = [];
  if (odTs != null) {
    const m = mocNaDzien(gang, odTs);
    if (m != null) { baza = m; punkty.push({ ts: odTs, wartosc: 0 }); }
  }
  s.forEach((x) => { if (!punkty.length || punkty[punkty.length - 1].ts !== x.ts) punkty.push({ ts: x.ts, wartosc: mocSnapshotu(x) }); });
  if (!wzgledne) return punkty.map((p, i) => (i === 0 && p.wartosc === 0 ? { ts: p.ts, wartosc: Math.round(baza) } : p));
  return punkty.map((p, i) => ({ ts: p.ts, wartosc: i === 0 && p.wartosc === 0 ? 0 : (p.wartosc - baza) / baza * 100 }));
}

// ---------- wzrost "organiczny" (odporny na rotację i zmiany miejsc) ----------
// Liczony wyłącznie z przyrostów poziomów graczy, których da się PEWNIE dopasować między kolejnymi
// zdjęciami stanu (po nicku). Nowi i odchodzący gracze nie są wzrostem — pokazujemy ich osobno jako rotację.
// Wzrost procentowy składa się krok po kroku (każdy krok względem mocy na jego początku), więc zmiany składu
// gangu nie zniekształcają wyniku.
function odKtorego(gang, odTs) {
  const s = posortowane(gang);
  if (odTs == null) return s;
  const i = s.findIndex((x) => x.ts >= odTs);
  return i < 0 ? [] : s.slice(i);
}

export function krokiOrganiczne(gang, odTs) {
  const s = odKtorego(gang, odTs);
  const kroki = [];
  for (let i = 1; i < s.length; i++) {
    const r = porownaj(s[i - 1], s[i]);
    const pewne = r.zmiany.filter((z) => z.pewne && z.delta >= 0);
    const org = pewne.reduce((t, z) => t + z.delta, 0);
    const baza = mocSnapshotu(s[i - 1]);
    kroki.push({
      od: s[i - 1].ts, do: s[i].ts, org, baza, pct: baza ? org / baza * 100 : 0,
      nowi: r.nowi.length, odeszli: r.odeszli.length,
      mocNowych: r.nowi.reduce((t, x) => t + x.l, 0), mocOdeszlych: r.odeszli.reduce((t, x) => t + x.l, 0),
      deltaMoc: r.deltaMoc,
    });
  }
  return kroki;
}

export function wzrostOrganiczny(gang, odTs) {
  const kroki = krokiOrganiczne(gang, odTs);
  if (!kroki.length) return null;
  const od = kroki[0].od, do_ = kroki[kroki.length - 1].do;
  const dni = (do_ - od) / DZIEN;
  const delta = kroki.reduce((t, k) => t + k.org, 0);
  const wspolczynnik = kroki.reduce((t, k) => t * (1 + k.pct / 100), 1);
  const pct = (wspolczynnik - 1) * 100;
  return {
    od, do: do_, dni, delta, pct, naTydzien: dni > 0 ? delta / dni * 7 : 0,
    pctNaTydzien: dni > 0 ? (Math.pow(wspolczynnik, 7 / dni) - 1) * 100 : 0,
    nowi: kroki.reduce((t, k) => t + k.nowi, 0), odeszli: kroki.reduce((t, k) => t + k.odeszli, 0),
    mocNowych: kroki.reduce((t, k) => t + k.mocNowych, 0), mocOdeszlych: kroki.reduce((t, k) => t + k.mocOdeszlych, 0),
    deltaMoc: kroki.reduce((t, k) => t + k.deltaMoc, 0),
  };
}

// wykres wzrostu organicznego: skumulowany % od początku okresu
export function serieOrganiczna(gang, odTs) {
  const kroki = krokiOrganiczne(gang, odTs);
  if (!kroki.length) return [];
  let wsp = 1;
  const punkty = [{ ts: kroki[0].od, wartosc: 0 }];
  kroki.forEach((k) => { wsp *= 1 + k.pct / 100; punkty.push({ ts: k.do, wartosc: (wsp - 1) * 100 }); });
  return punkty;
}

// przyrost każdego gracza (po tożsamości, nie po miejscu) między początkiem okresu a ostatnim zdjęciem
// zwraca mapę znormalizowany nick -> {delta, pewne, miejsceStart}
export function przyrostyGraczy(gang, odTs) {
  const s = odKtorego(gang, odTs);
  if (s.length < 2) return null;
  const pierwszy = s[0], ostatni = s[s.length - 1];
  const r = porownaj(pierwszy, ostatni);
  const mapa = {};
  r.zmiany.forEach((z) => { mapa[normNazwa(z.nick)] = { delta: z.delta, pewne: z.pewne, bylo: z.bylo }; });
  const poz = {};
  [...(pierwszy.gracze || [])].sort((a, b) => b.l - a.l).forEach((g, i) => { poz[normNazwa(g.n)] = i + 1; });
  r.zmiany.forEach((z) => { const k = normNazwa(z.nick); const p = poz[normNazwa(z.nickPoprzedni)]; if (mapa[k]) mapa[k].miejsceStart = p; });
  return { mapa, od: pierwszy.ts, do: ostatni.ts, nowi: r.nowi.map((x) => normNazwa(x.n)) };
}

// dopasowanie gangu po nazwie (do wskazania istniejącego gangu przy nowym screenie)
export function znajdzGang(gangi, nazwa) {
  const lista = Object.values(gangi || {});
  const nn = normNazwa(nazwa);
  if (!nn) return null;
  let naj = null, d = 1;
  lista.forEach((g) => { const x = podobienstwo(g.nazwa, nazwa); if (x < d) { d = x; naj = g; } });
  return naj && d <= 0.2 ? naj : null;
}
