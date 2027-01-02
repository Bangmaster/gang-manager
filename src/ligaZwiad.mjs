// LIGA ZWIAD: damage lists and gang power of league rivals. Pure, no Firestore, network, clock or UI access.
// A scouting is one battle of one gang; players are kept as one text field, so the league document stays small.
import {dzienOk,tekst,dataPl,kluczGangu,podobienstwo} from "./ligaNazwy.mjs";

const suma=a=>a.reduce((x,y)=>x+y,0);
const dni=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const calkowita=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const MAX_LVL=99999,MAX_DMG=1e13;
// The header follows levels live and can run a few ahead of the list; a missing player costs hundreds.
const LUZ=30;
// Players write one letter in many ways, and the reader may return either the ornament or the plain letter.
const OZDOBNE="ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘʀꜱᴛᴜᴠᴡʏᴢɇ₴₵ø₩ł₮ⱨɽ₲ɍƶɨɛŋƈʐƙƥ",ZWYKLE="abcdefghijklmnoprstuvwyzescowlthrgrzienczkp";
const LITERY=new Map([...OZDOBNE].map((c,i)=>[c,[...ZWYKLE][i]])),KOLKO=/[\u24b6-\u24e9]/;
export function kluczGracza(nick){
 // A lone (R), (C) or TM is a gang badge read once as a sign and once as a circled letter; inside a circled word it is a letter.
 const z=[...String(nick??"").replace(/[\u200b-\u200f\ufe00-\ufe0f]/g,"")],bez=z.filter((c,i)=>!/[®©™]/.test(c)&&!(/[ⓇⒸⓡⓒ]/.test(c)&&!KOLKO.test(z[i-1]||"")&&!KOLKO.test(z[i+1]||"")));
 return kluczGangu([...bez.join("").toLowerCase()].map(c=>LITERY.get(c)||c).join(""))||kluczGangu(nick);
}

// "29,36M", "908,68k", "8 727". "krok" is the rounding used by the game: 36,28k means +-10.
export function liczbaZGry(v){
 if(typeof v==="number")return Number.isSafeInteger(v)&&v>=0?{w:v,krok:1}:{w:null,krok:null};
 const m=String(v??"").replace(/\s/g,"").toLowerCase().match(/^(\d+(?:[.,]\d+)*)(k|tys\.?|m|mln|b|mld)?$/),zle={w:null,krok:null};
 if(!m)return zle;
 if(!m[2])return /^\d+$|^\d{1,3}([.,]\d{3})+$/.test(m[1])?{w:Number(m[1].replace(/[.,]/g,"")),krok:1}:zle;
 const cz=m[1].split(/[.,]/);if(cz.length>2)return zle;
 const mnoznik=/^(k|tys)/.test(m[2])?1e3:/^(m|mln)$/.test(m[2])?1e6:1e9;
 return {w:Math.round(Number(cz.join("."))*mnoznik),krok:Math.max(1,mnoznik/10**(cz[1]?.length||0))};
}
const pl=(n,d)=>n.toFixed(d).replace(/\.?0+$/,"").replace(".",",");
export const obrazenia=(n,d=1)=>n>=1e9?pl(n/1e9,2)+" mld":n>=1e6?pl(n/1e6,d)+" mln":n>=1e3?pl(n/1e3,d)+" tys.":String(n);
export const tysiace=n=>String(n).replace(/\B(?=(\d{3})+$)/g," ");
export const znak=n=>(n>0?"+":n<0?"−":"")+tysiace(Math.abs(n));

// ---------- reading ----------
// Exact known name first, otherwise one clearly closest name, marked as a guess.
function rozpoznaj(gangi,nazwa){
 const k=kluczGangu(nazwa);if(!k)return null;
 const m=gangi.filter(g=>g.klucze.includes(k));if(m.length===1)return {g:m[0],pewny:true};
 const o=gangi.map(g=>[g,Math.max(...g.klucze.map(x=>podobienstwo(x,nazwa)))]).sort((a,b)=>b[1]-a[1]);
 return o.length&&o[0][1]>=0.6&&(o.length===1||o[0][1]-o[1][1]>=0.15)?{g:o[0][0],pewny:false}:null;
}
export function przygotujZwiady(ekrany,gangi,mecze,dzis){
 const grupy=new Map(),bledy=[];
 for(const e of ekrany){
  const strona=e.strona==="lewa"?"lewy":e.strona==="prawa"?"prawy":null;
  const badany=e[strona],drugi=e[strona==="lewy"?"prawy":"lewy"],nazwa=tekst(badany?.nazwa),nazwaR=tekst(drugi?.nazwa);
  if(!nazwa){bledy.push("Na screenie obrażeń nie widać, czyja to lista.");continue;}
  if(!gangi.length){bledy.push("Najpierw wgraj RANKING, żeby apka znała gangi.");continue;}
  const a=rozpoznaj(gangi,nazwa),b=rozpoznaj(gangi,nazwaR);
  if(a?.g.nasz){bledy.push("Jeden ze screenów pokazuje obrażenia FAMILY. Przesuń listę w grze na stronę rywala.");continue;}
  const klucz=(a?.g.id||kluczGangu(nazwa))+"|"+(b?.g.id||kluczGangu(nazwaR)),moc=liczbaZGry(badany?.moc),mocR=liczbaZGry(drugi?.moc);
  const w=String(e.wynik??"").match(/^\s*(\d{1,2})\s*[-–:]\s*(\d{1,2})\s*$/),wynik=w?(strona==="lewy"?[Number(w[1]),Number(w[2])]:[Number(w[2]),Number(w[1])]):null;
  let z=grupy.get(klucz);
  if(!z){
   const nasza=b?.g.nasz&&a?mecze.filter(m=>m.rywal===a.g.id&&m.dzien<=dzis&&dni(m.dzien,dzis)<=3).map(m=>m.dzien).sort().at(-1):null;
   z={gang:a?.g.id||null,nazwa,pewny:!!a?.pewny,rywal:b?.g.id||null,nazwaRywala:b?b.g.nazwa:nazwaR,wynik:null,moc:null,krok:null,mocR:null,krokR:null,dzien:nasza||dzis,gracze:[],uwagi:[]};
   if(a&&!a.pewny)z.uwagi.push("Nazwa „"+nazwa+"” jest tylko podobna do "+a.g.nazwa+". Sprawdź gang.");
   grupy.set(klucz,z);
  }
  if(wynik&&z.wynik&&wynik.join()!==z.wynik.join())z.uwagi.push("Screeny mają różne wyniki walki. Czy to na pewno ta sama?");
  if(moc.w!==null&&z.moc!==null&&moc.w!==z.moc)z.uwagi.push("Screeny mają różną moc w nagłówku.");
  z.wynik=z.wynik||wynik;if(z.moc===null){z.moc=moc.w;z.krok=moc.krok;}if(z.mocR===null){z.mocR=mocR.w;z.krokR=mocR.krok;}
  for(const g of Array.isArray(e.gracze)?e.gracze:[]){
   const n={m:liczbaZGry(g?.miejsce).w,nick:tekst(g?.nick,60),lvl:liczbaZGry(g?.poziom).w,dmg:liczbaZGry(g?.obrazenia).w};
   if(!n.nick&&n.m===null)continue;
   const s=n.m===null?null:z.gracze.find(x=>x.m===n.m);
   if(!s){z.gracze.push(n);continue;}
   // Overlapping screenshots: the same place twice is fine, different values need a look.
   if((s.lvl!==null&&n.lvl!==null&&s.lvl!==n.lvl)||(s.dmg!==null&&n.dmg!==null&&s.dmg!==n.dmg)||(s.nick&&n.nick&&podobienstwo(s.nick,n.nick)<0.5))z.uwagi.push("Miejsce #"+n.m+" wygląda inaczej na dwóch screenach.");
   s.nick=s.nick||n.nick;s.lvl=s.lvl??n.lvl;s.dmg=s.dmg??n.dmg;
  }
 }
 for(const z of grupy.values())z.gracze.sort((x,y)=>(x.m??999)-(y.m??999));
 return {zwiady:[...grupy.values()],bledy:[...new Set(bledy)]};
}
export const brakujaceMiejsca=gracze=>Array.from({length:Math.max(0,...gracze.map(g=>g.m??0))},(_,i)=>i+1).filter(m=>!gracze.some(g=>g.m===m));
const zgodna=(poziomy,moc,krok)=>moc!==null&&Math.abs(poziomy-moc)<=Math.max(LUZ,krok||1);
// The power printed by the game is the sum of player levels, so a lost player or a misread level shows up here.
export function kontrolaZwiadu(z,s,widok=s){
 const blokady=[],uwagi=[...(z.uwagi||[])],nazwa=s?.gangi?.[z.gang]?.nazwa||z.nazwa||"zwiad";
 if(!z.gang)blokady.push("Zwiad „"+z.nazwa+"”: wybierz gang albo pomiń.");
 else if(s?.gangi?.[z.gang]?.nasz)blokady.push("Zwiad dotyczy rywala, nie naszego gangu.");
 if(!dzienOk(z.dzien))blokady.push("Zwiad "+nazwa+": podaj datę walki.");
 if(!z.gracze.length||z.gracze.length>60)blokady.push("Zwiad "+nazwa+": nie odczytano listy graczy.");
 for(const g of z.gracze)if(!g.nick||!kluczGracza(g.nick)||!calkowita(g.lvl,MAX_LVL)||g.lvl<1||!calkowita(g.dmg,MAX_DMG))blokady.push("Zwiad "+nazwa+": uzupełnij gracza #"+(g.m??"?")+(g.nick?" "+g.nick:"")+".");
 const poziomy=suma(z.gracze.map(g=>g.lvl||0)),dmg=suma(z.gracze.map(g=>g.dmg||0)),pelny=zgodna(poziomy,z.moc,z.krok);
 const ten=s?.zwiady?.[z.gang]||{},dawne=widok===s?{}:widok?.zwiady?.[z.gang]||{};
 for(const [skad,lista] of [[s,ten],[widok,dawne]])for(const d of Object.keys(lista))if(skad===s?d!==z.dzien:!!lista[d].sezon){const o=czytajZwiad(skad,z.gang,d);if(o.dmg===dmg&&o.gracze.length===z.gracze.length&&o.rywal===z.rywal)blokady.push("Ta walka gangu "+nazwa+" jest już zapisana z datą "+dataPl(d)+(o.sezon?" w sezonie "+o.sezon:"")+". Pomiń ten zwiad.");}
 if(blokady.length)return {blokady,uwagi,poziomy,dmg,pelny};
 if(z.moc===null)uwagi.push("Nie odczytano mocy "+nazwa+", więc nie sprawdzę, czy są wszyscy.");
 else if(!pelny)uwagi.push(nazwa+": poziomy dają "+tysiace(poziomy)+", a moc to "+tysiace(z.moc)+". Brakuje gracza albo poziom jest źle odczytany.");
 const brak=brakujaceMiejsca(z.gracze);if(brak.length)uwagi.push(nazwa+": brakuje miejsc "+brak.map(m=>"#"+m).join(", ")+".");
 for(let i=1;i<z.gracze.length;i++)if(z.gracze[i].dmg>z.gracze[i-1].dmg)uwagi.push(nazwa+": #"+(z.gracze[i].m??"?")+" ma więcej obrażeń niż miejsce wyżej.");
 const k=z.gracze.map(g=>kluczGracza(g.nick));if(new Set(k).size<k.length)uwagi.push(nazwa+": dwóch graczy ma ten sam nick.");
 if(ten[z.dzien])uwagi.push(nazwa+": zastąpi zwiad z "+dataPl(z.dzien)+".");
 const m=s?.mecze?.[z.dzien];if(z.wynik&&m?.wynik&&m.rywal===z.gang&&s.gangi[z.rywal]?.nasz&&(m.wynik[0]!==z.wynik[1]||m.wynik[1]!==z.wynik[0]))uwagi.push(nazwa+": wynik nie zgadza się z terminarzem.");
 return {blokady,uwagi,poziomy,dmg,pelny};
}

// ---------- writing (called by the league planners on their own copy) ----------
export function dodajZwiady(s,lista,mapa,ts,widok=s){
 const zajete=new Set();
 for(const r of lista){
  const z={...r,gang:mapa[r.gang]||r.gang,rywal:mapa[r.rywal]||r.rywal||null,uwagi:[]};
  if(!s.gangi[z.gang])throw Error("Zwiad: wybierz gang albo pomiń.");
  if(z.rywal&&!s.gangi[z.rywal])throw Error("Nieznany przeciwnik w zwiadzie.");
  if(z.rywal===z.gang)throw Error("Gang nie może walczyć sam ze sobą.");
  for(const [a,b] of [["moc","krok"],["mocR","krokR"]]){if(!calkowita(z[a],1e7))z[a]=z[b]=null;else if(!calkowita(z[b],1e6))z[b]=1;}
  const {blokady}=kontrolaZwiadu(z,s,widok);if(blokady.length)throw Error(blokady[0]);
  const klucz=z.gang+"|"+z.dzien;if(zajete.has(klucz))throw Error("Dwa zwiady jednego gangu mają tę samą datę.");
  zajete.add(klucz);
  const wynik=Array.isArray(z.wynik)&&z.wynik.length===2&&z.wynik.every(v=>calkowita(v,99))?[...z.wynik]:null;
  s.zwiady={...s.zwiady,[z.gang]:{...s.zwiady?.[z.gang],[z.dzien]:{ts,rywal:z.rywal,nazwaRywala:z.rywal?null:tekst(z.nazwaRywala)||null,wynik,moc:z.moc,krok:z.krok,mocR:z.mocR,krokR:z.krokR,
   g:z.gracze.map(g=>[tekst(g.nick,60),g.lvl,g.dmg].join("\t")).join("\n")}}};
 }
}
export function usunZwiad(s,{gang,dzien}){
 if(!s.zwiady?.[gang]?.[dzien])throw Error("Tego zwiadu już nie ma.");
 delete s.zwiady[gang][dzien];
 if(!Object.keys(s.zwiady[gang]).length)delete s.zwiady[gang];
}
// "widok" is the same season with earlier scoutings attached: an answer may join a nick from the previous season.
export function zmienNick(s,{gang,a,b,decyzja},widok=s){
 const znane=new Set(zwiadyGangu(widok,gang).flatMap(z=>z.gracze.map(g=>g.k)));
 if(!znane.has(a)||!znane.has(b)||a===b)throw Error("Nie znam tych nicków.");
 const inne=(s.nicki?.[gang]||[]).filter(p=>!((p.a===a&&p.b===b)||(p.a===b&&p.b===a)));
 if(!["ten_sam","inny","cofnij"].includes(decyzja))throw Error("Nieznana operacja.");
 const nowe=decyzja==="cofnij"?inne:[...inne,{a,b,t:decyzja==="ten_sam"}];
 s.nicki={...s.nicki,[gang]:nowe};
 // Two nicks seen in one battle are two people, whatever they look like.
 if(decyzja==="ten_sam"){const r=korzen({nicki:{[gang]:[...nowe,...(widok===s?[]:widok.nicki?.[gang]||[]).filter(p=>!((p.a===a&&p.b===b)||(p.a===b&&p.b===a)))]}},gang);for(const z of zwiadyGangu(widok,gang))for(const x of z.gracze)if(z.gracze.some(y=>y.k!==x.k&&r(y.k)===r(x.k)))throw Error("Te nicki grały w jednej walce, więc to dwie osoby.");}
}

// ---------- questions asked by the views ----------
export function czytajZwiad(s,gang,dzien){
 const z=s?.zwiady?.[gang]?.[dzien];if(!z)return null;
 const gracze=z.g.split("\n").map(w=>{const [nick,lvl,dmg]=w.split("\t");return {nick,k:kluczGracza(nick),lvl:Number(lvl),dmg:Number(dmg)};}).sort((a,b)=>b.dmg-a.dmg);
 const dmg=suma(gracze.map(g=>g.dmg)),poziomy=suma(gracze.map(g=>g.lvl)),pelny=zgodna(poziomy,z.moc,z.krok);
 return {dzien,gang,sezon:z.sezon||null,rywal:z.rywal,przeciwnik:s.gangi[z.rywal]?.nazwa||z.nazwaRywala||"nieznany gang",wynik:z.wynik,gracze,dmg,pelny,moc:pelny?poziomy:z.moc,strzelalo:gracze.filter(g=>g.dmg>0).length,top3:dmg?suma(gracze.slice(0,3).map(g=>g.dmg))/dmg:null};
}
export const zwiadyGangu=(s,gang)=>Object.keys(s?.zwiady?.[gang]||{}).sort().map(d=>czytajZwiad(s,gang,d));
export const ostatniZwiad=(s,gang)=>zwiadyGangu(s,gang).at(-1)||null;
export const procent=v=>Math.round(v*100)+"%";
export const skrotZwiadu=z=>obrazenia(z.dmg)+(z.top3===null||z.gracze.length<=3?"":", TOP 3 dało "+procent(z.top3))+" ("+dataPl(z.dzien)+(z.sezon?", sezon "+z.sezon:"")+")";
// Every known power reading of a gang: its own scoutings and the header of battles where it was the opponent.
export function pomiaryMocy(s,gang){
 const m=new Map();
 for(const [g,lista] of Object.entries(s?.zwiady||{}))if(g!==gang)for(const [d,z] of Object.entries(lista))if(z.rywal===gang&&z.mocR!==null&&(!m.has(d)||(z.krokR===1&&!m.get(d).dokladna)))m.set(d,{dzien:d,moc:z.mocR,dokladna:z.krokR===1,...(z.sezon?{sezon:z.sezon}:{})});
 for(const z of zwiadyGangu(s,gang))if(z.moc!==null)m.set(z.dzien,{dzien:z.dzien,moc:z.moc,dokladna:z.pelny,...(z.sezon?{sezon:z.sezon}:{})});
 return [...m.values()].sort((a,b)=>a.dzien<b.dzien?-1:1);
}
// Earlier seasons serve only as the starting point: their last reading and everything known since then.
function odOstatniegoSezonu(lista){
 const nowe=lista.filter(x=>!x.sezon);
 return nowe.length===lista.length?lista:nowe.length?[...lista.filter(x=>x.sezon).slice(-1),...nowe]:[];
}
export function porownanieMocy(s,gang){
 const my=Object.keys(s?.gangi||{}).find(id=>s.gangi[id].nasz),b=pomiaryMocy(s,gang).at(-1),nasze=my?pomiaryMocy(s,my):[];
 // An old reading of the rival is compared only with our power from the same days.
 const a=b?.sezon?nasze.filter(p=>Math.abs(dni(p.dzien,b.dzien))<=3).at(-1):nasze.filter(p=>!p.sezon).at(-1);
 if(!a||!b||!a.moc||!b.moc)return null;
 const r=a.moc>=b.moc?a.moc/b.moc-1:b.moc/a.moc-1;
 return {my:a,rywal:b,tekst:Math.round(r*100)===0?"idziemy łeb w łeb":(a.moc>b.moc?"mamy":"mają")+" o "+procent(r)+" więcej"};
}
function korzen(s,gang){
 const r=new Map(),f=k=>{while(r.has(k))k=r.get(k);return k;};
 for(const p of s?.nicki?.[gang]||[])if(p.t){const a=f(p.a),b=f(p.b);if(a!==b)r.set(b,a);}
 return f;
}
// Gang tag at the start of most nicks ("spa", "tr"). Without it two strangers from one gang look alike.
function wspolnyZnak(klucze){
 const ile=new Map();for(const k of new Set(klucze))for(let i=2;i<Math.min(k.length,12);i++){const p=k.slice(0,i);ile.set(p,(ile.get(p)||0)+1);}
 const prog=Math.max(3,new Set(klucze).size/2);
 return [...ile].filter(([,n])=>n>=prog).map(([p])=>p).sort((a,b)=>b.length-a.length)[0]||"";
}
// "Is this the same player?" Asked only for nicks never seen together; nothing is joined without an answer.
export function pytaniaNicki(s,gang){
 const lista=odOstatniegoSezonu(zwiadyGangu(s,gang));if(lista.length<2)return [];
 const f=korzen(s,gang),osoby=new Map();
 for(const z of lista)for(const g of z.gracze){const k=f(g.k),o=osoby.get(k)||{k,dni:new Set(),wpisy:[]};o.dni.add(z.dzien);o.wpisy.push({dzien:z.dzien,nick:g.nick,lvl:g.lvl,k:g.k});osoby.set(k,o);}
 const rozne=new Set((s.nicki?.[gang]||[]).filter(p=>!p.t).flatMap(p=>[f(p.a)+"|"+f(p.b),f(p.b)+"|"+f(p.a)]));
 const znakGangu=wspolnyZnak(lista.flatMap(z=>z.gracze.map(g=>g.k))),rdzen=k=>znakGangu&&k.startsWith(znakGangu)&&k.length>znakGangu.length?k.slice(znakGangu.length):k;
 const pary=[],wszyscy=[...osoby.values()];
 for(const a of wszyscy)for(const b of wszyscy){
  const nowy=b.wpisy[0],stary=a.wpisy.filter(w=>w.dzien<nowy.dzien).at(-1);
  if(a===b||!stary||rozne.has(a.k+"|"+b.k)||[...b.dni].some(d=>a.dni.has(d)))continue;
  const roznica=nowy.lvl-stary.lvl,czas=dni(stary.dzien,nowy.dzien),podobny=Math.max(...a.wpisy.flatMap(x=>b.wpisy.map(y=>podobienstwo(rdzen(x.k),rdzen(y.k)))));
  const nick=podobny>=0.6&&roznica>=-5&&roznica<=100+20*czas,poziom=!nick&&a.wpisy.at(-1).dzien<nowy.dzien&&roznica>=0&&roznica<=5+3*czas;
  if(nick||poziom)pary.push({gang,a:stary.k,b:nowy.k,oa:a.k,ob:b.k,stary,nowy,powod:nick?"nick":"poziom",waga:nick?1+podobny:0,roznica:Math.abs(roznica)});
 }
 // A guess based on the level alone must be the only one possible on both sides.
 const dobre=pary.filter(p=>p.powod==="nick"||pary.every(x=>x===p||(x.oa!==p.oa&&x.ob!==p.ob))).sort((x,y)=>y.waga-x.waga||x.roznica-y.roznica);
 const uzyte=new Set();
 return dobre.filter(p=>{if(uzyte.has(p.oa)||uzyte.has(p.ob))return false;uzyte.add(p.oa).add(p.ob);return true;});
}
// First against the last reading of the season. The split needs two complete lists and no open question.
export function wzrostGangu(s,gang){
 const p=odOstatniegoSezonu(pomiaryMocy(s,gang)),a=p[0],b=p.at(-1);if(p.length<2)return null;
 const out={od:a.dzien,sezon:a.sezon||null,do:b.dzien,dni:dni(a.dzien,b.dzien),bylo:a.moc,jest:b.moc,delta:b.moc-a.moc,pct:a.moc?(b.moc-a.moc)/a.moc*100:null,dokladny:a.dokladna&&b.dokladna,poziomy:null,sklad:null,doszlo:0,odeszlo:0,my:null};
 const x=czytajZwiad(s,gang,a.dzien),y=czytajZwiad(s,gang,b.dzien);
 if(x?.pelny&&y?.pelny&&!pytaniaNicki(s,gang).length){
  const f=korzen(s,gang),mapa=z=>new Map(z.gracze.map(g=>[f(g.k),g.lvl])),m=mapa(x),n=mapa(y);
  if(m.size===x.gracze.length&&n.size===y.gracze.length){
   out.poziomy=0;for(const [k,l] of n)if(m.has(k))out.poziomy+=l-m.get(k);else out.doszlo++;
   for(const k of m.keys())if(!n.has(k))out.odeszlo++;
   out.sklad=out.delta-out.poziomy;
  }
 }
 const nasz=Object.keys(s.gangi).find(id=>s.gangi[id].nasz),nasze=nasz?pomiaryMocy(s,nasz):[],blisko=d=>nasze.filter(q=>Math.abs(dni(q.dzien,d))<=1).sort((q,r)=>Math.abs(dni(q.dzien,d))-Math.abs(dni(r.dzien,d)))[0];
 const na=blisko(a.dzien),nb=blisko(b.dzien);if(na&&nb&&na.dzien<nb.dzien)out.my=nb.moc-na.moc;
 return out;
}
