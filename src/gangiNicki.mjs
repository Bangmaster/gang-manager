// Czyste nicki i rozpoznawanie graczy między zdjęciami stanu (stara wersja GANGÓW). Bez Reacta i Firebase.
// Odczyt AI za każdym razem inaczej widzi ozdobne litery i tag gangu, dlatego nick sprowadzamy do zwykłych liter,
// a gracza prowadzimy zdjęcie po zdjęciu: nick + możliwa zmiana poziomu. Zapisanych zdjęć tu nie zmieniamy.
// Wpis gracza w zdjęciu: { m, n, l } oraz opcjonalnie decyzje człowieka:
// ten (surowy nick tej samej osoby), nowy (inna osoba), reczny (n wpisany ręcznie), nick (poprawiony nick do wyświetlania).

const DZIEN = 86400000;
const DIAKRYTYKI = /[\u0300-\u036f]/g;
const ZOSTAJA = "ąćęłńóśźżäöüčžšđ";
// ozdobna litera -> [klucz porównania, wygląd]
const LITERY = new Map();
const wpisz = (znaki, litera) => [...znaki].forEach((z) => LITERY.set(z, litera));
wpisz("αΑАаΛλᴀ₳Ⱥ", "A"); wpisz("βΒВвʙɓ฿Ƀ", "B"); wpisz("СсᴄϹ¢₵ȻϚʗ", "C"); wpisz("ᴅÐðĐđ", "D"); wpisz("εΕЕеєЄᴇΞξƎǝЭэɆɇƷʒӠӡ€əƏɛƐɘɜ", "E");
wpisz("ғƒ₣Ғ", "F"); wpisz("ɢ₲Ǥǥ", "G"); wpisz("ΗНнʜҤҥҢңĦħⱧⱨ", "H"); wpisz("ιΙІіɪıƗɨ", "I"); wpisz("Јјᴊ", "J"); wpisz("κΚКкᴋ₭", "K");
wpisz("ʟȽⱠ₤", "L"); wpisz("ΜМмᴍ", "M"); wpisz("ηΝИиɴ₦Ŋŋ", "N"); wpisz("σοΟОоᴏØøθΘδ", "O"); wpisz("ρΡРрᴘ₱", "P"); wpisz("ЯяʀɌɍⱤⱽ®Ʀᖇ", "R");
wpisz("ςЅѕꜱ₴ƧƨϨ", "S"); wpisz("τΤТтᴛŦŧ₮Ⱦ", "T"); wpisz("υЦцᴜɄʉ", "U"); wpisz("νᴠѴѵ", "V"); wpisz("ωШшᴡ₩Ϣ", "W"); wpisz("χΧХхϰ", "X");
wpisz("γΥУуʏ¥Ɏɏ", "Y"); wpisz("ζΖᴢƵƶⱫⱬ", "Z"); LITERY.set("©", "C"); LITERY.set("℗", "P");
const CYFRY = new Map();
["❶❷❸❹❺❻❼❽❾", "➊➋➌➍➎➏➐➑➒"].forEach((r) => [...r].forEach((z, i) => CYFRY.set(z, String(i + 1))));
const RAMKI = /^(HACIENDA|CARTEL|CIRCUS)[\s_-]+(?=\S)/;
const ROLE = /[^\p{L}\p{N}]+(?:CPT|BOSS)\s*$/u;

// Każdy znak -> { k: klucz a-z0-9 albo "", d: znak do wyświetlenia, obcy: litera spoza łacińskich }
function znaki(nick) {
  return [...String(nick || "").normalize("NFC")].map((z) => {
    if (z === "™" || z === "℠") return { k: "", d: "", przerwa: true };
    if (/[\uFE0E\uFE0F\u200B-\u200D\u2060]|\p{M}/u.test(z)) return { k: "", d: "" };
    if (CYFRY.has(z)) return { k: CYFRY.get(z), d: CYFRY.get(z) };
    if (z === "Σ") return { k: "s", d: "Σ", obcy: true, o: z };
    const kod = z.codePointAt(0);
    for (const start of [0x1F130, 0x1F150, 0x1F170]) if (kod >= start && kod < start + 26) return { k: String.fromCharCode(97 + kod - start), d: String.fromCharCode(65 + kod - start) };
    if (ZOSTAJA.includes(z.toLowerCase())) return { k: z.toLowerCase() === "ł" ? "l" : z.toLowerCase() === "đ" ? "d" : z.normalize("NFD")[0].toLowerCase(), d: z };
    const baza = z.normalize("NFKD").replace(DIAKRYTYKI, "");
    if (/^[A-Za-z0-9]{1,3}$/.test(baza) && /[\p{L}\p{N}\p{So}]/u.test(z)) return { k: baza.toLowerCase(), d: baza };
    const wzor = LITERY.get(z) || LITERY.get(baza);
    if (wzor) { const male = baza.toLowerCase() === baza && baza.toUpperCase() !== baza && !/[ᴀ-ᴢɪʀʏʜʟɢɴʙꜱ]/u.test(baza); return { k: wzor.toLowerCase(), d: male ? wzor.toLowerCase() : wzor, obcy: true, o: z }; }
    if (/[\p{L}\p{N}]/u.test(z)) return { k: "", d: z, inny: true, o: z };
    return { k: "", d: "", przerwa: true, podkreslenie: z === "_" };
  });
}

export const kluczNicku = (nick) => znaki(nick).map((z) => z.k).join("");
// i/l/1 oraz o/0 są w odczycie wymienne
const porownawczy = (klucz) => klucz.replace(/[l1]/g, "i").replace(/0/g, "o");

function odleglosc(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let x = 1; x <= a.length; x++) {
    const n = [x];
    for (let y = 1; y <= b.length; y++) n[y] = Math.min(p[y] + 1, n[y - 1] + 1, p[y - 1] + (a[x - 1] === b[y - 1] ? 0 : 1));
    p = n;
  }
  return p[b.length];
}

function granice(z) { // po ilu znakach klucza stoi przerwa
  const g = new Set(); let n = 0;
  z.forEach((x) => { if (x.k) n += x.k.length; else if (x.przerwa && n) g.add(n); });
  return g;
}

// Wspólny początek nicków w jednym zdjęciu: min. 3 graczy i 40% składu.
// Ozdobny „x” przed tagiem (x13Kvbx) pomijamy tylko wtedy, gdy bez niego tag pasuje do większej liczby graczy.
export function tagZdjecia(nicki) {
  const zwykly = szukajTagu(nicki, false), bezX = szukajTagu(nicki, true);
  return bezX.ile > zwykly.ile ? bezX.tag : zwykly.tag;
}
function szukajTagu(nicki, pominX) {
  const wiersze = nicki.map((n) => { const z = znaki(n), k = z.map((x) => x.k).join(""), x = pominX && k[0] === "x" ? 1 : 0; return { k: k.slice(x), granice: new Set([...granice(z)].map((g) => g - x)) }; });
  const ile = (t) => wiersze.filter((w) => w.k.startsWith(t) && w.k.length >= t.length + 2).length;
  const start = [...new Set(wiersze.map((w) => w.k.slice(0, 2)))].filter((t) => t.length === 2).map((t) => [t, ile(t)]).sort((a, b) => b[1] - a[1])[0];
  if (!start || start[1] < 3 || start[1] < nicki.length * 0.4) return { tag: "", ile: 0 };
  const dluzszy = (t) => wiersze.filter((w) => w.k.startsWith(t) && w.k.length > t.length).map((w) => w.k.slice(0, t.length + 1)).find((d) => ile(d) >= start[1] * 0.8);
  let tag = start[0];
  for (let d = dluzszy(tag); d && tag.length < 12; d = dluzszy(tag)) tag = d;
  const z = wiersze.filter((w) => w.k.startsWith(tag));
  for (let g = tag.length; g >= 2; g--) if (z.filter((w) => w.granice.has(g)).length >= z.length / 2) return { tag: tag.slice(0, g), ile: start[1] };
  return { tag, ile: start[1] };
}

const KOLKO = "(?:[\\u24B6-\\u24E9®©℗]\\uFE0F?)";
// Znaczek w kółku w tagu bierzemy z nazwy gangu (HeⓅWorma w gangu HeⓇnes -> HeⓇWorma).
function znaczekZNazwy(nazwa, nick) {
  const w = String(nazwa || "").match(new RegExp(`^(.*?)(${KOLKO})`, "u"));
  const poczatek = w ? w[1].trimStart() : "";
  if ([...poczatek].length < 2) return nick;
  const s = String(nick || "").trimStart();
  if (!s.toLowerCase().startsWith(poczatek.toLowerCase())) return nick;
  return poczatek + s.slice(poczatek.length).replace(new RegExp(`^${KOLKO}`, "u"), w[2]);
}

function ladny(z) {
  const litery = z.filter((x) => x.k || x.inny);
  if (!litery.length) return "";
  // nick w całości w obcym alfabecie (np. Κώστας, デー) zostaje w oryginale
  const obce = litery.every((x) => x.obcy || x.inny);
  const wielkie = litery.filter((x) => /[A-Z]/.test(x.d)).length > litery.length / 2;
  const ozdobne = litery.filter((x) => x.obcy).length > 1, ozdobny = litery.some((x) => x.obcy || x.d === "ł");
  const slowa = [""];
  z.forEach((x) => {
    if (x.podkreslenie) { slowa[slowa.length - 1] += "_"; return; }
    if (x.przerwa) { if (slowa[slowa.length - 1]) slowa.push(""); return; }
    if (x.inny && !obce) return;
    slowa[slowa.length - 1] += obce ? x.o : x.d === "Σ" ? (ozdobne ? "E" : "S") : x.d === "ł" && wielkie ? "I" : x.d === "f" && wielkie && ozdobny ? "T" : x.d; // ₮ bywa czytane jako f
  });
  const s = slowa.map((x) => x.replace(/^_+|_+$/g, "")).filter(Boolean);
  return s.length > 1 && s.every((x) => [...x].length === 1) ? s.join("") : s.join(" ");
}

// Sam nick: bez tagu gangu, ozdobników, ról i napisów z ramki avatara.
function oczysc(nick, { nazwa = "", tag = "", tm = false, inneTagi = [], koncowyX = false } = {}) {
  const wejscie = znaczekZNazwy(nazwa, (tm ? bezTM(nick) : String(nick || "")).trim().replace(ROLE, "").replace(RAMKI, ""));
  let z = znaki(wejscie);
  const caly = z;
  const utnij = (t, wymagajPrzerwy) => {
    const k = z.map((x) => x.k).join(""), x0 = k[0] === "x" && !k.startsWith(t) ? 1 : 0;
    if (!t || !k.slice(x0).startsWith(t) || z.reduce((n, x) => n + (x.inny ? 1 : x.k.length), 0) - x0 - t.length < 2) return false;
    let n = 0, i = 0;
    while (n < x0 + t.length) { n += z[i].k.length; i++; }
    if (n !== x0 + t.length) return false;
    const przerwa = z[i]?.przerwa || z[i]?.inny, cyfraLitera = /\d$/.test(t) && !/\d/.test(z[i]?.k || "0");
    const dzielony = z.slice(0, i).some((y, j) => y.przerwa && z.slice(0, j).some((q) => q.k)); // tag z ozdobą w środku, np. B☆R
    if ((wymagajPrzerwy || t.length < 3) && !przerwa && !cyfraLitera && !dzielony) return false;
    z = z.slice(i); return true;
  };
  const uciety = utnij(tag, false) || inneTagi.some((t) => utnij(t, !(t.length >= 3 && tag.startsWith(t))));
  if (uciety) {
    // końcówka nazwy gangu doklejona przez odczyt: „HeⓇnes Worma”
    const reszta = [tag, ...inneTagi].filter((t) => t && kluczNicku(nazwa).startsWith(t)).map((t) => kluczNicku(nazwa).slice(t.length)).find((r) => r.length >= 2);
    if (reszta) utnij(reszta, true);
  }
  if (koncowyX) {
    if (!uciety && z.find((x) => x.k)?.k === "x") z = z.slice(z.findIndex((x) => x.k) + 1); // xNICKx bez tagu
    const ost = z.map((x) => x.k).join("");
    if (ost.endsWith("x") && ost.length > 2) { let i = z.length - 1; while (!z[i].k) i--; z = z.slice(0, i); }
  }
  return ladny(z) || ladny(caly) || String(nick || "").trim();
}

const bezTM = (n) => String(n || "").replace(/TM/g, "™");
function ustawieniaZdjecia(nazwa, nicki, inneTagi = []) {
  const tm = nicki.filter((n) => String(n).includes("™")).length >= 3; // „TMFAMTMb4stek” w gangu z ™FAM™
  const poprawione = nicki.map((n) => znaczekZNazwy(nazwa, tm ? bezTM(n) : n));
  const tag = tagZdjecia(poprawione), klucze = poprawione.map(kluczNicku);
  const koncowyX = klucze.length >= 3 && klucze.filter((k) => k.endsWith("x")).length >= klucze.length / 2;
  return { nazwa, tag, tm, koncowyX, inneTagi: [...new Set(inneTagi)].filter((t) => t && t !== tag) };
}

const tsZdjecia = (s) => s.ts || Date.parse(`${s.data}T12:00:00`) || null;
const cyfry = (k) => k.replace(/\D/g, "");

// Poziom nie spada i nie rośnie dowolnie szybko. Przy różnicy cyfr w nicku (drugie konto) limit o połowę mniejszy.
function mozliwy(od, do_, dni, tenSamNick, podloga) {
  return do_ >= od && do_ - od <= Math.max(podloga, dni * (tenSamNick ? 1 : 0.5) * Math.max(60, od * 0.03));
}
const dozwoloneBledy = (n) => (n < 4 ? 0 : n < 6 ? 1 : n < 10 ? 2 : 3);

// Łączy wpisy wszystkich zdjęć w osoby. Zwraca { osoby, wiersze } gdzie wiersze[i][j] = { osoba, jak, czysty }.
function osobyGangu(nazwa, zdjecia) {
  const tagi = zdjecia.map((s) => ustawieniaZdjecia(nazwa, s.gracze.map((g) => g.n)).tag).filter(Boolean);
  const osoby = [], wiersze = [];
  zdjecia.forEach((s, nr) => {
    const u = ustawieniaZdjecia(nazwa, s.gracze.map((g) => g.n), tagi);
    const w = s.gracze.map((g) => { const czysty = oczysc(g.n, u); return { g, czysty, klucz: porownawczy(kluczNicku(czysty)) || czysty.toLowerCase(), osoba: null, jak: null }; });
    const zajete = new Set();
    const przypisz = (x, o, jak) => { x.osoba = o; x.jak = jak; zajete.add(o); };
    const dni = (o) => Math.max(0, (s.ts - o.ts) / DZIEN);
    const podobny = (x, o) => Math.min(...[...o.klucze].map((k) => odleglosc(k, x.klucz)));
    const teCyfry = (x, o) => [...o.klucze].some((k) => cyfry(k) === cyfry(x.klucz));
    // 1. decyzja człowieka
    w.forEach((x) => { if (!x.g.ten) return; const o = osoby.find((y) => !zajete.has(y) && y.surowe.has(x.g.ten)); if (o) przypisz(x, o, "reczny"); });
    const wolne = () => w.filter((x) => !x.osoba && !x.g.nowy);
    // 2. ten sam nick, także po przerwie; przy kilku takich samych najmniejsza zmiana poziomu
    const te = [];
    wolne().forEach((x) => osoby.forEach((o) => { if (!zajete.has(o) && o.klucze.has(x.klucz) && mozliwy(o.l, x.g.l, dni(o), true, 250)) te.push({ x, o, r: x.g.l - o.l }); }));
    te.sort((a, b) => a.r - b.r).forEach((c) => { if (!c.x.osoba && !zajete.has(c.o)) przypisz(c.x, c.o, "nick"); });
    // 3. podobny nick u kogoś z poprzedniego zdjęcia; musi być jednoznacznie najlepszy dla obu stron
    const kand = [];
    wolne().forEach((x) => osoby.forEach((o) => {
      if (zajete.has(o)) return;
      const d = podobny(x, o);
      // kogo nie było na poprzednim zdjęciu, rozpoznajemy tylko przy różnicy jednego znaku
      if (o.zdjecie !== nr - 1 && (d > 1 || x.klucz.length < 5)) return;
      const dl = Math.max(x.klucz.length, Math.min(...[...o.klucze].map((k) => k.length)));
      // zdjęcia co kilka dni i mały przyrost to mocny dowód, więc nick może się różnić o jeden znak więcej
      const blisko = dl >= 5 && dni(o) <= 7 && x.g.l - o.l <= Math.max(60, dni(o) * 40) ? 1 : 0;
      if (d <= dozwoloneBledy(dl) + blisko && mozliwy(o.l, x.g.l, dni(o), teCyfry(x, o), 150)) kand.push({ x, o, d });
    }));
    kand.filter((c) => kand.every((k) => k === c || (k.x !== c.x && k.o !== c.o) || k.d > c.d)).forEach((c) => przypisz(c.x, c.o, "podobny"));
    w.forEach((x) => {
      if (!x.osoba) { x.osoba = { id: osoby.length, klucze: new Set(), surowe: new Set(), nazwy: [], osobny: !!x.g.nowy }; osoby.push(x.osoba); }
      const o = x.osoba;
      x.poprzedni = o.zdjecie == null ? null : { l: o.l, ts: o.ts };
      o.klucze.add(x.klucz); o.surowe.add(x.g.n); o.nazwy.push({ n: x.g.nick || x.czysty, k: x.klucz, zwykly: x.czysty === x.g.n, reczny: !!(x.g.nick || x.g.reczny) });
      if (x.g.nick) o.klucze.add(porownawczy(kluczNicku(x.g.nick)) || x.g.nick.toLowerCase());
      o.l = x.g.l; o.ts = s.ts; o.zdjecie = nr;
    });
    wiersze.push(w);
  });
  const wchloniete = polaczLuki(osoby, wiersze);
  const uzyte = new Map();
  osoby.filter((o) => !wchloniete.has(o)).forEach((o) => {
    const n = nazwaOsoby(o), k = n.toLowerCase(), ile = (uzyte.get(k) || 0) + 1;
    uzyte.set(k, ile); o.nazwa = ile > 1 ? `${n} (${ile})` : n;
  });
  return { osoby: osoby.filter((o) => !wchloniete.has(o)), wiersze };
}

// Gracz znika na jednym zdjęciu, a dokładnie wtedy pojawia się ktoś „jednorazowy” z poziomem pomiędzy jego poziomami:
// to ten sam gracz ze źle odczytanym nickiem. Łączymy tylko, gdy pasuje wyłącznie jedna osoba.
function polaczLuki(osoby, wiersze) {
  const gdzie = new Map(osoby.map((o) => [o, new Map()]));
  wiersze.forEach((w, i) => w.forEach((x) => gdzie.get(x.osoba).set(i, x)));
  const wchloniete = new Set();
  for (let i = 1; i < wiersze.length - 1; i++) {
    const jednorazowi = wiersze[i].filter((x) => gdzie.get(x.osoba).size === 1 && !x.g.nowy && !x.g.ten);
    const luki = osoby.filter((o) => { const g = gdzie.get(o); return g.has(i - 1) && g.has(i + 1) && !g.has(i); });
    const pary = jednorazowi.flatMap((x) => luki.filter((o) => gdzie.get(o).get(i - 1).g.l <= x.g.l && x.g.l <= gdzie.get(o).get(i + 1).g.l).map((o) => ({ x, o })));
    pary.filter((p) => pary.every((q) => q === p || (q.x !== p.x && q.o !== p.o))).forEach(({ x, o }) => {
      wchloniete.add(x.osoba); gdzie.get(o).set(i, x);
      o.klucze.add(x.klucz); o.surowe.add(x.g.n); x.osoba = o; x.jak = "luka";
    });
  }
  return wchloniete;
}

const POLSKIE = /[ąćęłńóśźż]/i;
// Jedna pisownia: ostatnia wpisana ręcznie, potem najczęstsza zwykła, a z samych ozdobnych odczytów najnowsza.
function nazwaOsoby(o) {
  const reczna = o.nazwy.filter((x) => x.reczny).pop();
  if (reczna) return reczna.n;
  const zwykle = o.nazwy.filter((x) => x.zwykly);
  if (!zwykle.length) return o.nazwy[o.nazwy.length - 1].n;
  const ile = (x) => zwykle.filter((y) => y.n === x.n).length;
  const naj = zwykle.reduce((a, b) => (ile(b) > ile(a) ? b : a));
  // „Swistaczek” ustępuje pisowni „Świstaczek”, jeśli taka była w którymś odczycie
  return (o.nazwy.find((x) => x.k === naj.k && POLSKIE.test(x.n)) || naj).n;
}

// „Mob” to puste miejsce w gangu, a nie gracz.
const czyMob = (g) => /^\s*mob\s*$/i.test(g.pelny || g.n || "") && Number(g.l) < 100;
const przygotuj = (gang) => [...(gang?.snapshoty || [])].map((s) => ({ ...s, gracze: (s.gracze || []).filter((g) => !czyMob(g)), ts: tsZdjecia(s) })).filter((s) => s.ts).sort((a, b) => a.ts - b.ts);
const pamiec = new WeakMap();

// Zdjęcia w kolejności dat, z jedną pisownią nicku dla każdej osoby. surowy = nick dokładnie tak, jak zapisano,
// osobny = człowiek potwierdził, że to nowy gracz.
export function zdjeciaZNickami(gang) {
  const stare = gang && pamiec.get(gang);
  if (stare && stare.zrodlo === gang.snapshoty && stare.nazwa === gang.nazwa) return [...stare.wynik];
  const z = przygotuj(gang), { wiersze } = osobyGangu(gang?.nazwa, z);
  const wynik = z.map((s, i) => ({ ...s, gracze: wiersze[i].map((x) => ({ ...x.g, n: x.osoba.nazwa, surowy: x.g.n, ...(x.osoba.osobny ? { osobny: true } : {}) })) }));
  if (gang) pamiec.set(gang, { zrodlo: gang.snapshoty, nazwa: gang.nazwa, wynik });
  return [...wynik];
}

// Nicki z nowego odczytu: „nick” od AI, a gdy go brak, oczyszczona pełna nazwa.
export function nickiZOdczytu(gang, nazwaGangu, odczyt) {
  const gracze = odczyt.filter((g) => !czyMob(g));
  const nazwa = gang?.nazwa || nazwaGangu;
  const tagi = przygotuj(gang).map((s) => ustawieniaZdjecia(nazwa, s.gracze.map((g) => g.n)).tag);
  const u = ustawieniaZdjecia(nazwa, gracze.map((g) => g.pelny || g.n), tagi);
  return gracze.map(({ pelny, ...g }) => {
    const zNazwy = oczysc(pelny || g.n, u);
    if (!pelny || !g.n) return { ...g, n: zNazwy };
    const odAI = oczysc(g.n, { ...u, tag: "", inneTagi: [u.tag, ...u.inneTagi].filter(Boolean), koncowyX: false });
    // ten sam nick w obu odczytach: wygrywa pisownia z polskimi literami albo z poprawionymi I/T („₳₦ł₮₳” czytane jako „ANLFA” -> „ANITA”)
    const luzny = (n) => porownawczy(kluczNicku(n)).replace(/f/g, "t");
    const lepszyKod = luzny(zNazwy) === luzny(odAI) && (POLSKIE.test(zNazwy) || (kluczNicku(zNazwy) !== kluczNicku(odAI) && /[IT]/.test(zNazwy) && zNazwy === zNazwy.toUpperCase()));
    return { ...g, n: lepszyKod ? zNazwy : odAI };
  });
}

// Podpowiedzi „kto to” do podglądu nowego zdjęcia.
// wiersze[i]: { nazwa, poprzednio, jak } albo { nazwa: null, propozycja }; brakujacy: kto był na poprzednim zdjęciu, a teraz go nie ma.
export function ktoToJest(gang, data, gracze) {
  const ts = Date.parse(`${data}T12:00:00`), z = przygotuj(gang).filter((s) => s.data !== data && s.ts < ts);
  if (!z.length || !ts) return { wiersze: gracze.map(() => null), brakujacy: [] };
  const { osoby, wiersze } = osobyGangu(gang.nazwa, [...z, { ts, gracze }]);
  const teraz = wiersze[wiersze.length - 1], obecni = new Set(teraz.map((x) => x.osoba));
  // nazwa sprzed tego odczytu, żeby podpowiedź mówiła, jak gracz nazywał się dotąd
  const dotad = new Map(osobyGangu(gang.nazwa, z).osoby.map((o) => [o.id, o]));
  const brakujacy = osoby.filter((o) => !obecni.has(o) && o.zdjecie === z.length - 1).map((o) => ({ nazwa: dotad.get(o.id).nazwa, l: o.l, surowy: [...o.surowe].pop(), klucze: [...o.klucze], ts: o.ts })).sort((a, b) => b.l - a.l);
  return {
    brakujacy,
    wiersze: teraz.map((x) => {
      const o = dotad.get(x.osoba.id);
      if (x.poprzedni && o) return { nazwa: o.nazwa, poprzednio: x.poprzedni.l, jak: x.jak, surowy: [...o.surowe].pop() };
      const oceny = x.g.nowy ? [] : brakujacy.filter((b) => mozliwy(b.l, x.g.l, Math.max(0, (ts - b.ts) / DZIEN), true, 150)).map((b) => ({ b, d: Math.min(...b.klucze.map((k) => {
        let w = 0; while (w < k.length && k[w] === x.klucz[w]) w++;
        return w >= 3 ? 0.4 : odleglosc(k, x.klucz) / Math.max(k.length, x.klucz.length, 1);
      })) })).filter((c) => c.d <= 0.6).sort((a, b) => a.d - b.d);
      return { nazwa: null, propozycja: oceny.length && (oceny.length < 2 || oceny[1].d > oceny[0].d) ? oceny[0].b : null };
    }),
  };
}

// Ręczne połączenie w historii: dopisuje tylko znacznik przy pierwszym zdjęciu nowego nicku. Zwraca nowy gang albo null.
export function polaczGraczy(gang, nowyNick, staryNick) {
  const z = zdjeciaZNickami(gang);
  const gdzie = z.findIndex((s) => s.gracze.some((g) => g.n === nowyNick));
  const stary = z.slice(0, Math.max(gdzie, 0)).reverse().map((s) => s.gracze.find((g) => g.n === staryNick)).find(Boolean);
  if (gdzie < 1 || !stary || z.slice(gdzie).some((s) => s.gracze.some((g) => g.n === staryNick))) return null;
  const wpis = z[gdzie].gracze.find((g) => g.n === nowyNick);
  return zmienWpis(gang, z[gdzie].data, wpis.surowy, wpis.m, ({ nowy, ...g }) => ({ ...g, ten: stary.surowy }));
}
export const rozlaczGracza = (gang, data, surowy, m) => zmienWpis(gang, data, surowy, m, ({ ten, nowy, ...g }) => g);
// „Nie, to ktoś inny”: znacznik przy pierwszym zdjęciu tej osoby.
export function oddzielGracza(gang, nick) {
  const s = zdjeciaZNickami(gang).find((y) => y.gracze.some((g) => g.n === nick)), w = s?.gracze.find((g) => g.n === nick);
  return w ? zmienWpis(gang, s.data, w.surowy, w.m, ({ ten, ...g }) => ({ ...g, nowy: true })) : null;
}
// Poprawiony nick dopisujemy przy najnowszym zdjęciu gracza; pusty usuwa wcześniejszą poprawkę. Odczytany nick zostaje w zapisie.
export function poprawNick(gang, teraz, nowyNick) {
  const nick = String(nowyNick || "").trim().slice(0, 40), z = zdjeciaZNickami(gang);
  const jego = z.flatMap((s) => s.gracze.filter((g) => g.n === teraz).map((g) => ({ data: s.data, surowy: g.surowy, m: g.m })));
  if (!jego.length) return null;
  const bez = jego.reduce((g, w) => zmienWpis(g, w.data, w.surowy, w.m, ({ nick: stary, ...x }) => x), gang), ost = jego[jego.length - 1];
  return nick ? zmienWpis(bez, ost.data, ost.surowy, ost.m, (x) => ({ ...x, nick })) : bez;
}
function zmienWpis(gang, data, surowy, m, zmiana) {
  return { ...gang, snapshoty: gang.snapshoty.map((s) => (s.data !== data ? s : { ...s, gracze: s.gracze.map((g) => (g.n === surowy && g.m === m ? zmiana(g) : g)) })) };
}
export const reczniePolaczeni = (gang) => zdjeciaZNickami(gang).flatMap((s) => s.gracze.filter((g) => g.ten || g.nowy).map((g) => ({ data: s.data, m: g.m, surowy: g.surowy, nazwa: g.n, inny: !g.ten })));
