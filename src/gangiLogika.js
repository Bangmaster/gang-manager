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

// "Mob" is a reserved vacant-slot label in the game, not a real gang member.
// Do not match nicknames containing Mob, prefixes or suffixes.
export const czyMob=g=>typeof g?.n==="string"&&g.n.trim().toLowerCase()==="mob";
const graczeBezMobow=sn=>(sn?.gracze||[]).filter(g=>!czyMob(g));
function bezMobow(sn){
 const gracze=graczeBezMobow(sn);
 if(gracze.length===(sn.gracze||[]).length)return sn;
 // Historical records remain untouched; only derive a clean analytical view.
 return {...sn,gracze,mocZLvl:gracze.reduce((s,g)=>s+(Number(g.l)||0),0)};
}
function potwierdzoneMoby(gracze,liczba,moc){
 if(!Number.isSafeInteger(liczba)||liczba<1||liczba>=20||!Number.isSafeInteger(moc)||moc<=0)return false;
 const real=gracze.filter(g=>!czyMob(g)),moby=gracze.filter(czyMob);
 return moby.length>0&&real.length===liczba&&real.every((g,i)=>g.m===i+1&&Number.isSafeInteger(g.l)&&g.l>0)
  &&moby.every(g=>g.m>liczba&&g.m<=20)
  &&real.reduce((s,g)=>s+g.l,0)===moc;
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
    else if(stary.l===wiersz.l&&!stary.n&&wiersz.n)poMiejscu.set(m,wiersz);
    else if(stary.l===wiersz.l&&stary.n&&!wiersz.n){/* Zachowaj czytelny nick z nakładającego się screena. */}
    else if (stary.l !== wiersz.l || normNazwa(stary.n) !== normNazwa(wiersz.n)) {
      uwagi.push(`Miejsce ${m} odczytano różnie na dwóch screenach (${stary.n} ${stary.l} / ${wiersz.n} ${wiersz.l}). Wybrano pierwszy odczyt.`);
    }
  }));
  let gracze = [...poMiejscu.values()].sort((a, b) => a.m - b.m);
  const g0 = naglowki.find((g) => g.nazwa) || {};
  const liczby=[...new Set(naglowki.map(h=>Number(h.czlonkow)).filter(n=>Number.isSafeInteger(n)&&n>0))];
  const liczba=liczby.length===1?liczby[0]:Number(g0.czlonkow)||null;
  if(liczby.length===1&&new Set(mocs).size===1&&potwierdzoneMoby(gracze,liczba,mocPopularna)){
    const ile=gracze.filter(czyMob).length;
    gracze=gracze.filter(g=>!czyMob(g));
    uwagi.push("Pominięto puste miejsca Mob: "+ile+". Liczba członków i suma poziomów są zgodne.");
  }
  return {
    nazwa: nazwy[0] || "",
    dywizja: Number(g0.dywizja) || null,
    moc: mocPopularna,
    liczba,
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
  }
  const blokady=[];
  for(const x of g){
    if(czyMob(x)){blokady.push("Mob na miejscu "+x.m+" to puste miejsce. Zweryfikuj nagłówek i usuń ten wiersz przed zapisem.");podejrzane.add(x.m);}
    if(typeof x.n!=="string"||!x.n.trim()){blokady.push("Brak nicku na miejscu "+x.m+". Uzupełnij go ze screena.");podejrzane.add(x.m);}
    if(!Number.isSafeInteger(x.l)||x.l<=0){blokady.push("Brak poprawnego poziomu na miejscu "+x.m+".");podejrzane.add(x.m);}
  }
  return { bledy, ostrzezenia, blokady, podejrzane, sumaLvl, zgodnaSuma };
}

// ---------- porównanie dwóch zdjęć stanu tego samego gangu ----------
// Zwraca { zmiany:[{nick,m,bylo,jest,delta,pewne}], nowi:[{n,l,m}], odeszli:[{n,l,m}], deltaMoc }
// Funkcje są osobnym, końcowym tokenem interfejsu gry, nie częścią nicku.
// Nie zmieniamy normNazwa używanej do nazw gangów ani oryginalnego tekstu OCR.
export function normGracza(nick) {
  const raw=String(nick||"").replace(/[\u{1F130}-\u{1F149}\u{1F150}-\u{1F169}\u{1F170}-\u{1F189}]/gu,c=>{
    const n=c.codePointAt(0),start=n>=0x1F170?0x1F170:n>=0x1F150?0x1F150:0x1F130;
    return String.fromCharCode(65+n-start);
  }).normalize("NFKC").trim();
  return normNazwa(raw.replace(/[\s\p{P}\p{S}]+(?:CPT|BOSS)[\s\p{P}\p{S}]*$/iu,""));
}
// Suggestion-only skeleton: NEVER use this for saved identity keys or automatic joins.
// OCR confusables are intentionally lossy; human confirmation remains mandatory.
const OCR_ZNAKI=Object.freeze({"я":"r","р":"p","а":"a","в":"b","е":"e","к":"k","м":"m","н":"h","о":"o","с":"c","т":"t","у":"y","х":"x","і":"i","ѕ":"s","ј":"j","ɪ":"i","ı":"i","ʀ":"r","ᴇ":"e","ø":"o","đ":"d","β":"b","0":"o","1":"l","5":"s","8":"b"});
const szkieletOCR=n=>Array.from(normGracza(n),c=>OCR_ZNAKI[c]??c).join("");
const ocenaSugestii=(a,b,x,y,dni)=>{
  if(!x||!y||x===y)return null;
  const min=Math.min(x.length,y.length),max=Math.max(x.length,y.length),d=odlegloscEdycyjna(x,y);
  const legacy=min>=5&&d>0&&d<=(min>=8?2:1)&&d/max<=0.25;
  const u=szkieletOCR(a.n),v=szkieletOCR(b.n),dl=Math.min(u.length,v.length),dm=Math.max(u.length,v.length);
  const dist=odlegloscEdycyjna(u,v),similar=dm?1-dist/dm:0;
  const gain=b.l-a.l,limit=Math.max(15,Math.min(600,Math.max(1,dni)*Math.max(12,a.l*0.025)));
  const close=gain<=limit;
  // No suggestions based on levels/rank alone; short names require a stronger textual match.
  const textOK=dl>=4&&(dist===0||(dl>=6&&dist<=3&&similar>=0.60));
  if(!legacy&&!(close&&textOK))return null;
  const rank=Math.abs(Number(a.m)-Number(b.m));
  const score=similar*60+(close?25*(1-gain/(limit+1)):0)+(Number.isFinite(rank)?Math.max(0,5-rank):0)+(legacy?8:0);
  return {score,powod:dist===0?"podobne znaki OCR":legacy?"możliwa literówka":"podobny nick i poziom"};
};
const poprawnyLvl=g=>typeof g?.l==="number"&&Number.isFinite(g.l)&&g.l>0;
const grupyGraczy=(rows,keyOf=normGracza)=>{
  const map=new Map();
  rows.forEach((g,i)=>{const k=keyOf(g.n);if(k){if(!map.has(k))map.set(k,[]);map.get(k).push(i);}});
  return map;
};
export function porownaj(stare, nowe, plan=planDopasowan({})) {
  const A=graczeBezMobow(stare),B=graczeBezMobow(nowe),ga=grupyGraczy(A,plan.klucz),gb=grupyGraczy(B,plan.klucz);
  const ua=new Set(),ub=new Set(),zmiany=[],niepewne=[];
  for(const [key,ai] of ga){
    const bi=gb.get(key);
    if(!bi)continue;
    if(ai.length!==1||bi.length!==1){
      niepewne.push({typ:"kolizja",a:ai.map(i=>A[i].n),b:bi.map(i=>B[i].n),ai,bi});continue;
    }
    const i=ai[0],j=bi[0],a=A[i],b=B[j];
    ua.add(i);ub.add(j);
    const valid=poprawnyLvl(a)&&poprawnyLvl(b);
    zmiany.push({nick:b.n,nickPoprzedni:a.n,m:b.m,bylo:a.l,jest:b.l,delta:valid?b.l-a.l:0,pewne:valid,ai:i,bi:j});
  }
  // Rank candidates only among unmatched players with valid nondecreasing levels.
  // Existing decisions, historical co-occurrence and duplicate keys veto proposals.
  const cand=[],dni=Math.max(1,(Number(nowe.ts)-Number(stare.ts))/DZIEN||1);
  A.forEach((a,i)=>{if(ua.has(i)||!poprawnyLvl(a))return;
    B.forEach((b,j)=>{if(ub.has(j)||!poprawnyLvl(b)||b.l<a.l)return;
      const x=plan.klucz(a.n),y=plan.klucz(b.n);
      if(plan.rozne(a.n,b.n)||plan.wspolwystepuja?.(a.n,b.n)||ga.get(x)?.length!==1||gb.get(y)?.length!==1)return;
      const ocena=ocenaSugestii(a,b,x,y,dni);
      if(ocena)cand.push({i,j,...ocena});
    });
  });
  const jednoznaczny=(c,rows)=>{
    const ranked=[...rows].sort((a,b)=>b.score-a.score);
    return ranked[0]===c&&(ranked.length===1||c.score-ranked[1].score>=10);
  };
  for(const c of cand){
    const {i,j,powod}=c;
    if(jednoznaczny(c,cand.filter(x=>x.i===i))&&jednoznaczny(c,cand.filter(x=>x.j===j)))niepewne.push({typ:"nick",a:[A[i].n],b:[B[j].n],ai:[i],bi:[j],lvlA:A[i].l,lvlB:B[j].l,powod});
  }
  const nowi=B.flatMap((b,i)=>ub.has(i)?[]:[{...b,i}]);
  const odeszli=A.flatMap((a,i)=>ua.has(i)?[]:[{...a,i}]);
  return {zmiany:zmiany.sort((a,b)=>a.m-b.m),nowi,odeszli,niepewne,deltaMoc:mocSnapshotu(nowe)-mocSnapshotu(stare)};
}

// ---------- seria czasowa i wzrost w okresie ----------
export function mocSnapshotu(sn) {
  const s=bezMobow(sn);
  return s.moc || s.mocZLvl || (s.gracze || []).reduce((t, x) => t + x.l, 0);
}

export function posortowane(gang) {
  return [...(gang.snapshoty || [])].map((s) => ({ ...bezMobow(s), ts: s.ts || dataNaTs(s.data) })).filter((s) => s.ts).sort((a, b) => a.ts - b.ts);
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

// Jedno źródło prawdy: obserwacje w kolejności, bez zaliczania poziomów
// wniesionych przy wejściu/powrocie. Nie szacujemy wzrostu w nieobserwowanych lukach.
export function sledzGraczy(gang,odTs){
  const s=odKtorego(gang,odTs),wiersze=[],kroki=[],nowi=[],odeszli=[],niepewne=[];
  if(!s.length)return {wiersze,kroki,nowi,odeszli,niepewne,deltaMoc:0};
  const plan=planDopasowan(gang);
  const known=new Map();let active=new Map();
  const start=(g,sn,first,collision)=>{
    const key=plan.klucz(g.n);
    let r=!collision&&key?known.get(key):null;
    if(r&&r.aktywny)r=null;
    if(!r){
      r={id:wiersze.length,nick:g.n,bylo:poprawnyLvl(g)?g.l:null,jest:poprawnyLvl(g)?g.l:null,delta:0,od:sn.ts,do:sn.ts,aktywny:true,dolaczyl:!first,powroty:0,pewne:!collision&&!!key,liczbaKrokow:0,szczyt:poprawnyLvl(g)?g.l:null,m:g.m,miejsceStart:first?g.m:null};
      wiersze.push(r);
      if(!collision&&key)known.set(key,r);
    }else{
      r.powroty++;r.aktywny=true;r.nick=g.n;r.jest=poprawnyLvl(g)?g.l:null;r.do=sn.ts;r.m=g.m;r.szczyt=r.jest;
    }
    if(collision){r.pewne=false;if(key)known.delete(key);}
    return r;
  };
  const initial=s[0].gracze||[],g0=grupyGraczy(initial,plan.klucz);
  initial.forEach((g,i)=>active.set(i,start(g,s[0],true,(g0.get(plan.klucz(g.n))||[]).length!==1)));
  for(let i=1;i<s.length;i++){
    const prev=s[i-1],next=s[i],B=next.gracze||[],groups=grupyGraczy(B,plan.klucz),p=porownaj(prev,next,plan),current=new Map();
    const flagsA=new Set(p.niepewne.flatMap(x=>x.ai)),flagsB=new Set(p.niepewne.flatMap(x=>x.bi));
    p.niepewne.forEach(x=>niepewne.push({...x,od:prev.ts,do:next.ts}));
    let org=0;
    for(const z of p.zmiany){
      const r=active.get(z.ai),g=B[z.bi];if(!r)throw Error("Brak ścieżki gracza");
      r.nick=g.n;r.jest=poprawnyLvl(g)?g.l:null;r.do=next.ts;r.m=g.m;r.aktywny=true;
      if(z.pewne&&r.szczyt!==null){
        // Po spadku odczytu nie doliczamy ponownie odzyskania tej samej wartości.
        const gain=Math.max(0,g.l-r.szczyt);
        r.delta+=gain;org+=gain;r.liczbaKrokow++;
        if(z.delta<0||g.l<r.szczyt)r.pewne=false;
        r.szczyt=Math.max(r.szczyt,g.l);
      }else{
        r.pewne=false;
        if(poprawnyLvl(g))r.szczyt=Math.max(r.szczyt??g.l,g.l);
      }
      current.set(z.bi,r);
    }
    for(const g of p.odeszli){
      const r=active.get(g.i);if(r){r.aktywny=false;if(flagsA.has(g.i))r.pewne=false;}
      odeszli.push({...g,ts:next.ts,niepewny:flagsA.has(g.i)});
    }
    // Kolizja w poprzednim lub aktualnym pomiarze nie może scalić dwóch ścieżek.
    for(const hint of p.niepewne)if(hint.typ==="kolizja")for(const name of [...hint.a,...hint.b])known.delete(plan.klucz(name));
    for(const g of p.nowi){
      const key=plan.klucz(g.n),collision=(groups.get(key)||[]).length!==1;
      const r=start(g,next,false,collision);
      if(flagsB.has(g.i))r.pewne=false;
      current.set(g.i,r);nowi.push({...g,ts:next.ts,niepewny:flagsB.has(g.i)});
    }
    active=current;
    const baza=mocSnapshotu(prev);
    kroki.push({od:prev.ts,do:next.ts,org,baza,pct:baza?org/baza*100:0,nowi:p.nowi.length,odeszli:p.odeszli.length,mocNowych:p.nowi.reduce((t,x)=>t+(poprawnyLvl(x)?x.l:0),0),mocOdeszlych:p.odeszli.reduce((t,x)=>t+(poprawnyLvl(x)?x.l:0),0),deltaMoc:p.deltaMoc,niepewne:p.niepewne.length});
  }
  return {wiersze,kroki,nowi,odeszli,niepewne,deltaMoc:mocSnapshotu(s[s.length-1])-mocSnapshotu(s[0])};
}
export function krokiOrganiczne(gang,odTs){return sledzGraczy(gang,odTs).kroki;}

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

// Pojedynki 1:1: aktualni gracze, ta sama suma co w tabeli i rankingu.
// Klucz aktualnego miejsca jest lokalny dla ostatniego snapshotu, nie identyfikuje osoby w czasie.
export function przyrostyGraczy(gang,odTs){
  const s=odKtorego(gang,odTs);if(s.length<2)return null;
  const {wiersze}=sledzGraczy(gang,odTs),mapaPoMiejscu=Object.create(null);
  for(const r of wiersze.filter(r=>r.aktywny)){
    const k=String(r.m);
    if(Object.prototype.hasOwnProperty.call(mapaPoMiejscu,k))mapaPoMiejscu[k]=null;
    else mapaPoMiejscu[k]={delta:r.liczbaKrokow?r.delta:null,pewne:r.pewne,bylo:r.bylo,miejsceStart:r.miejsceStart,nowy:r.dolaczyl,powroty:r.powroty};
  }
  return {mapaPoMiejscu,od:s[0].ts,do:s[s.length-1].ts};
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

// Statystyki poziomów z konkretnego pomiaru, nie z sumy mocy raportowanej w grze.
// Nie imputujemy brakujących graczy; liczba poprawnych odczytów jest jawna.
export function statystykiPoziomow(snapshot) {
  const values=graczeBezMobow(snapshot).map(g=>g.l).filter(v=>typeof v==="number"&&Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
  const n=values.length;
  if(!n)return {liczba:0,srednia:null,mediana:null};
  return {liczba:n,srednia:values.reduce((s,v)=>s+v,0)/n,mediana:n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2};
}
export function sortujStatystykiGangow(wiersze,tryb="tempo") {
  const value=w=>wartoscRankingu(w,tryb);
  return [...wiersze].sort((a,b)=>{
    const x=value(a),y=value(b),okx=Number.isFinite(x),oky=Number.isFinite(y);
    return okx&&oky?y-x||String(a.g.id).localeCompare(String(b.g.id)):okx?-1:oky?1:String(a.g.id).localeCompare(String(b.g.id));
  });
}

// Rzeczywista moc na zmierzonych końcach okresu (z transferami).
// Jeżeli nagłówka nie odczytano, używamy sumy wyłącznie pełnego składu.
function mocDoPorownania(s){
  if(Number.isFinite(s.moc)&&s.moc>0)return s.moc;
  const g=graczeBezMobow(s);
  if(!Number.isInteger(s.liczba)||s.liczba!==g.length||!g.length||g.some(x=>!poprawnyLvl(x)))return null;
  return g.reduce((sum,x)=>sum+x.l,0);
}
export function zmianaRzeczywista(gang,odTs){
  const s=odKtorego(gang,odTs);if(s.length<2)return null;
  const a=s[0],b=s[s.length-1],m0=mocDoPorownania(a),m1=mocDoPorownania(b),dni=(b.ts-a.ts)/DZIEN;
  if(m0===null||m1===null||dni<=0)return null;
  return {od:a.ts,do:b.ts,m0,m1,delta:m1-m0,pct:(m1-m0)/m0*100,naTydzien:(m1-m0)/dni*7};
}
// Dodatni dystans: rywal prowadzi. Ujemny: FAMILY prowadzi.
// Porównujemy TYLKO wspólne daty, bez interpolacji i ekstrapolacji.
export function dystansDoRywala(nasz,rywal,odTs){
  const key=s=>s.data||new Date(s.ts).toISOString().slice(0,10);
  const a=new Map(odKtorego(nasz,odTs).map(s=>[key(s),s]));
  const pairs=odKtorego(rywal,odTs).flatMap(b=>{
    const d=key(b),x=a.get(d);
    if(!x)return [];
    const ma=mocDoPorownania(x),mb=mocDoPorownania(b);
    return ma===null||mb===null?[]:[{data:d,dystans:mb-ma}];
  }).sort((x,y)=>x.data.localeCompare(y.data));
  if(!pairs.length)return null;
  const first=pairs[0],last=pairs[pairs.length-1];
  return {od:first.data,do:last.data,poczatkowy:first.dystans,aktualny:last.dystans,poprawa:pairs.length>1?first.dystans-last.dystans:null,liczba:pairs.length};
}
export function wartoscRankingu(w,tryb){
  return ({tempo:w.w?.pctNaTydzien,moc:w.moc,mediana:w.poziomy?.mediana,srednia:w.poziomy?.srednia,przyrost:w.w?.delta,zmianaMocy:w.net?.delta})[tryb];
}

// Decyzje są metadanymi jednego rekordu gangu w jednym sezonie.
// Nie zmieniają snapshotów. Każdy komponent aliasów jest weryfikowany
// na CAŁEJ historii, również poza wybranym filtrem dat.
const pairKey=(a,b)=>JSON.stringify([a,b].sort());
export function planDopasowan(gang){
 const all=posortowane(gang),parent=new Map(),bad=new Set(),dec=Array.isArray(gang.decyzjeNickow)?gang.decyzjeNickow:[],seen=new Set();
 const root=x=>{let k=x;while(parent.has(k)&&parent.get(k)!==k)k=parent.get(k);return k;};
 for(const d of dec){
   if(!d||typeof d.a!=="string"||typeof d.b!=="string"||!d.a||!d.b||d.a===d.b||!["same","different"].includes(d.typ))continue;
   if(d.typ==="same"){const a=root(d.a),b=root(d.b);if(a!==b){const [x,y]=[a,b].sort();parent.set(y,x);}}
 }
 for(const s of all){
   const keys=(s.gracze||[]).map(g=>normGracza(g.n)).filter(Boolean);
   keys.forEach(k=>seen.add(k));
   const counts=new Map();
   for(const k of keys){const r=root(k);counts.set(r,(counts.get(r)||0)+1);}
   for(const [k,n] of counts)if(n>1)bad.add(k);
 }
 for(const d of dec)if(d?.typ==="different"&&root(d.a)===root(d.b))bad.add(root(d.a));
 for(const d of dec)if(d?.typ==="same"&&(!seen.has(d.a)||!seen.has(d.b)))bad.add(root(d.a));
 const canonical=k=>bad.has(root(k))?k:root(k);
 const denied=new Set(dec.filter(d=>d?.typ==="different"&&typeof d.a==="string"&&typeof d.b==="string").map(d=>pairKey(canonical(d.a),canonical(d.b))));
 const cooccurrence=new Set();
 for(const sn of all){
   const keys=[...new Set((sn.gracze||[]).map(g=>canonical(normGracza(g.n))).filter(Boolean))];
   for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++)cooccurrence.add(pairKey(keys[i],keys[j]));
 }
 const keyOf=n=>canonical(normGracza(n));
 return {klucz:keyOf,rozne:(a,b)=>denied.has(pairKey(keyOf(a),keyOf(b))),wspolwystepuja:(a,b)=>cooccurrence.has(pairKey(keyOf(a),keyOf(b))),blokady:dec.filter(d=>d?.typ==="same"&&bad.has(root(d.a)))};
}
export function zmienDecyzjeNickow(gang,a,b,typ){
 const x=normGracza(a),y=normGracza(b),k=pairKey(x,y);
 if(!x||!y||x===y||!["same","different","undo"].includes(typ))throw Error("Wybierz dwa różne warianty nicku.");
 const old=Array.isArray(gang.decyzjeNickow)?gang.decyzjeNickow:[];
 const rest=old.filter(d=>pairKey(d.a,d.b)!==k);
 if(typ==="undo")return rest;
 const s=posortowane(gang);
 // Tylko warianty faktycznie zapisane w tym gangu. Nie wymyślamy nicków.
 const has=(sn,key)=>(sn.gracze||[]).some(g=>normGracza(g.n)===key);
 const evidence=s.some((sn,i)=>{
   if(i===0)return false;
   return (has(sn,y)&&has(s[i-1],x))||(has(sn,x)&&has(s[i-1],y));
 });
 if(!evidence)throw Error("Brak dwóch kolejnych pomiarów z tymi wariantami.");
 if(rest.length>=200)throw Error("Limit 200 decyzji w sezonie.");
 const next=[...rest,{a:x,b:y,typ,nickA:String(a),nickB:String(b)}];
 const plan=planDopasowan({...gang,decyzjeNickow:next});
 // Nie zapisujemy nowych sprzecznych powiązań. Istniejące blokady można cofnąć.
 const before=planDopasowan(gang).blokady.map(d=>pairKey(d.a,d.b));
 if(plan.blokady.some(d=>!before.includes(pairKey(d.a,d.b)))||(typ==="same"&&plan.blokady.some(d=>pairKey(d.a,d.b)===k)))throw Error("Konflikt: warianty współwystępują w pomiarze lub przeczą innej decyzji. Cofnij sprzeczne decyzje.");
 return next;
}
// Ręczny przegląd nieparowanych odczytów, także dalekich literówek,
// które nie znalazły się na krótkiej liście sugestii.
export function zmianyDoWeryfikacji(gang,odTs){
 const s=odKtorego(gang,odTs),plan=planDopasowan(gang);
 return s.slice(1).flatMap((b,i)=>{
   const a=s[i],p=porownaj(a,b,plan);
   return p.nowi.length&&p.odeszli.length?[{od:a.ts,do:b.ts,nowi:p.nowi,odeszli:p.odeszli}]:[];
 });
}
export function historiaWariantu(gang,nick){
 const key=normGracza(nick);
 return posortowane(gang).flatMap(s=>(s.gracze||[]).filter(g=>normGracza(g.n)===key).map(g=>({ts:s.ts,n:g.n,l:g.l})));
}
