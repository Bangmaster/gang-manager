// Deterministic OCR reconciliation; never choose an ambiguous roster member.
export function normNick(s) {
  return String(s??"").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/ł/gi,"l").toLowerCase().replace(/[^a-z0-9]/g,"").replace(/^(?:tm)?(?:fam|fawm)(?:tm)?/,"");
}
export function dopasujNick(raw, roster=[], aliases={}, fuzzy=false) {
  const name=String(raw??"").trim(), key=normNick(name);
  if(!key)return name;
  if(roster.filter(c=>c.nazwa===name).length===1)return name;
  const matches=roster.filter(c=>normNick(c.nazwa)===key);
  if(matches.length===1)return matches[0].nazwa;
  if(matches.length>1)return name;
  const alias=Object.prototype.hasOwnProperty.call(aliases,key)?aliases[key]:null;
  if(alias && alias.nazwa && alias.id!=null){
    const members=roster.filter(c=>String(c.id)===String(alias.id)&&c.nazwa===alias.nazwa);
    if(members.length===1)return members[0].nazwa;
  }
  const fixes={b4ste:"b4stek",bastek:"b4stek",chupacabr:"chupacabra",brime:"krime",zieluu:"zielu"};
  const target=Object.prototype.hasOwnProperty.call(fixes,key)?fixes[key]:null;
  const fixed=target?roster.filter(c=>normNick(c.nazwa)===target):[];
  if(fixed.length===1)return fixed[0].nazwa;
  if(fixed.length>1||!fuzzy||key.length<5)return name;
  const near=roster.filter(c=>{const k=normNick(c.nazwa);return k.length>=5&&jednaLiterowka(key,k);});
  return near.length===1?near[0].nazwa:name;
}
export function poziomLiczba(v) {
  if(typeof v!=="number"&&typeof v!=="string")return null;
  const s=String(v).trim();
  return /^[1-9]\d{0,5}$/.test(s)?Number(s):null;
}
export function liczbaNieujemna(v) {
  if(typeof v!=="number"&&typeof v!=="string")return null;
  if(!/^\d+$/.test(String(v).trim()))return null;
  const n=Number(v);
  return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function sprawdzPoziom(a,b) {
  const x=poziomLiczba(a),y=poziomLiczba(b);
  return {poziom:x??y,poziomOdczyty:[...new Set([x,y].filter(v=>v!==null))],poziomNiepewny:!x||!y||x!==y};
}
export function scalGraczy(rows=[]) {
  const map=new Map();
  for(const g of rows){
    const old=map.get(g.nazwa);
    if(!old){map.set(g.nazwa,g);continue;}
    const best=(g.obrazenia??-1)>(old.obrazenia??-1)?g:old;
    const levels=[...new Set([...(old.poziomOdczyty||[poziomLiczba(old.poziom)]),...(g.poziomOdczyty||[poziomLiczba(g.poziom)])].filter(v=>v!=null))];
    map.set(g.nazwa,{...best,poziomOdczyty:levels,poziomNiepewny:!!(old.poziomNiepewny||g.poziomNiepewny||levels.length!==1),poziomPowod:levels.length>1?"konflikt_screenow":old.poziomNiepewny?(old.poziomPowod||"brak_drugiego"):(g.poziomPowod||best.poziomPowod||"zgodne"),duplikatOdczytu:true,konfliktOdczytu:!!(old.konfliktOdczytu||g.konfliktOdczytu||old.obrazenia!==g.obrazenia||old.tarcze!==g.tarcze)});
  }
  return [...map.values()];
}
export function scalAktywnosc(rows=[]) {
  const map=new Map();
  for(const row of rows){
    const old=map.get(row.nazwa);
    if(!old){map.set(row.nazwa,row);continue;}
    const levels=[...new Set([...(old.poziomOdczyty||[]),...(row.poziomOdczyty||[])])];
    const times=[...new Set([old.minutTemu,row.minutTemu].filter(v=>v!=null))];
    map.set(row.nazwa,{...old,poziomOdczyty:levels,poziomNiepewny:!!(old.poziomNiepewny||row.poziomNiepewny||levels.length!==1),poziomPowod:levels.length>1?"konflikt_screenow":old.poziomNiepewny?(old.poziomPowod||"brak_drugiego"):(row.poziomPowod||"zgodne"),minutTemu:times.length===1&&!old.konfliktAktywnosci?times[0]:null,konfliktAktywnosci:!!(old.konfliktAktywnosci||times.length!==1)});
  }
  return [...map.values()];
}
export function statusAktywnosci(row,delay) {
  const n=liczbaNieujemna(row.minutTemu),d=liczbaNieujemna(delay);
  if(n===null||d===null)return "brak_danych";
  return n<=30+d?"mozliwa":"brak_oznak";
}
// Only for a NEW battle draft. Historical attendance is edited independently.
function obecnoscZAktywnosci(status) {
  return status==="mozliwa"?true:status==="brak_oznak"?false:null;
}
export function dolaczAktywnosc(gracze,aktywnosc,delay) {
  const a=new Map(aktywnosc.map(g=>[g.nazwa,g]));
  const previous=new Map(gracze.map(g=>[g.nazwa,g]));
  const rows=gracze.filter(g=>!g.tylkoAktywnosc).map(g=>{
    const v=a.get(g.nazwa);
    const status=statusAktywnosci({...g,minutTemu:v?.minutTemu??null},delay);
    return {...g,bylNaWalce:obecnoscZAktywnosci(status),statusAktywnosci:status,aktywnoscProg:liczbaNieujemna(delay)+30,minutTemu:v?.minutTemu??null,...polaPoziomuAkt(g,v)};
  });
  const names=new Set(rows.map(g=>g.nazwa));
  for(const v of aktywnosc)if(!names.has(v.nazwa)){
    const status=statusAktywnosci(v,delay);
    rows.push({nazwa:v.nazwa,obrazenia:0,tarcze:0,miejsce:99,poziom:null,...polaPoziomuAkt(previous.get(v.nazwa),v),bylNaWalce:obecnoscZAktywnosci(status),minutTemu:v.minutTemu??null,statusAktywnosci:status,aktywnoscProg:liczbaNieujemna(delay)+30,tylkoAktywnosc:true});
  }
  return rows;
}
// FORMER MEMBERS: a result may stay with somebody who already left the roster.
// Only an explicit administrator choice sets the flag; it never overrides a current member.
export function bylyCzlonekOk(g,roster=[]){
  if(g?.bylyCzlonek!==true||typeof g.nazwa!=="string"||g.nazwa.trim()!==g.nazwa||g.nazwa.length>200)return false;
  const key=normNick(g.nazwa);
  return !!key&&!roster.some(c=>normNick(c.nazwa)===key);
}
// Nick already used in this season's battles by somebody outside the roster, newest battle first.
export function nickBylego(raw,roster=[],walki=[]){
  const key=normNick(raw);
  if(!key||roster.some(c=>normNick(c.nazwa)===key))return null;
  const sorted=[...walki].sort((a,b)=>new Date(b?.data||0)-new Date(a?.data||0));
  for(const w of sorted)for(const g of w?.gracze||[])if(typeof g.nazwa==="string"&&normNick(g.nazwa)===key)return g.nazwa;
  return null;
}
// Both nicks hold different ranking results in one battle, so they cannot be one player.
// Identical numbers may be an old duplicated reading and activity-only rows prove nothing.
export function rozniGracze(walki,rawA,rawB){
  const a=normNick(rawA),b=normNick(rawB);
  if(!a||!b||a===b)return false;
  return (walki||[]).some(w=>{
    const row=k=>(w?.gracze||[]).filter(g=>!g.tylkoAktywnosc&&normNick(g.nazwa)===k);
    return row(a).some(x=>row(b).some(y=>liczbaNieujemna(x.obrazenia)!==null&&liczbaNieujemna(y.obrazenia)!==null&&x.obrazenia!==y.obrazenia));
  });
}
// Ignore a remembered nick correction that history proves to join two different players.
export function bezpieczneAliasy(aliases={},walki=[]){
  return Object.fromEntries(Object.entries(aliases).filter(([key,v])=>!rozniGracze(walki,key,v?.nazwa)));
}
export function kontrolaWalki(rows,roster) {
  const names=new Set(roster.map(c=>c.nazwa)),seen=new Set(),duplikaty=[],obcy=[],poziomy=[],liczby=[];
  for(const g of rows){
    if(seen.has(g.nazwa))duplikaty.push(g.nazwa);
    seen.add(g.nazwa);
    if(!names.has(g.nazwa)&&!bylyCzlonekOk(g,roster))obcy.push(g.nazwa);
    if((!g.tylkoAktywnosc&&(!poziomLiczba(g.poziom)||g.poziomNiepewny))||g.poziomAktNiepewny)poziomy.push(g.nazwa);
    if(liczbaNieujemna(g.obrazenia)===null||liczbaNieujemna(g.tarcze)===null||g.konfliktOdczytu)liczby.push(g.nazwa);
  }
  return {brakujacy:[...names].filter(n=>!seen.has(n)),duplikaty,obcy,poziomy,liczby,rozpoznano:[...seen].filter(n=>names.has(n)).length};
}
export function udzialProcent(value,total){return total>0?100*value/total:0;}
export function formaPieciu(historia=[]){
  const sorted=[...historia].sort((a,b)=>new Date(a.data)-new Date(b.data));
  if(sorted.length<5)return null;
  const avg=arr=>arr.reduce((s,x)=>s+x.obr,0)/arr.length;
  const all=avg(sorted),last=avg(sorted.slice(-5));
  return {srednia:last,procent:all>0?(last/all-1)*100:null};
}

function polaPoziomuAkt(g,v){
  if(g?.poziomAktRecznie)return {poziomAkt:g.poziomAkt??null,poziomAktNiepewny:!!g.poziomAktNiepewny,poziomAktRecznie:true,...odczytyAktywnosci(g,v)};
  return {poziomAkt:v?.poziom??null,poziomAktNiepewny:!!v?.poziomNiepewny,...odczytyAktywnosci(g,v)};
}
export function poprawPoziomHistoryczny(g,edit){
  if(!edit||edit.potwierdzony!==true)return g;
  const lvl=poziomLiczba(edit.wartosc);
  if(lvl===null)return g;
  return edit.zrodlo==="ranking"?{...g,poziom:lvl,poziomNiepewny:false,poziomRecznie:true}:edit.zrodlo==="aktywnosc"?{...g,poziomAkt:lvl,poziomAktNiepewny:false,poziomAktRecznie:true}:g;
}
export function frekwencjaDane(g,total){
  const byl=g.obecnosciLacznie||0,nieByl=g.nieobecnosciLacznie||0,usp=g.usprawiedliwieniaLacznie||0;
  const znane=byl+nieByl,brak=Math.max(0,total-znane-usp);
  return {byl,nieByl,usp,brak,znane,procent:znane?Math.round(100*byl/znane):null};
}

export function jednaLiterowka(a,b){
  if(a===b||Math.abs(a.length-b.length)>1)return false;
  if(a.length===b.length)return [...a].filter((c,i)=>c!==b[i]).length===1;
  if(a.length>b.length)[a,b]=[b,a];
  let i=0,j=0,skip=0;
  while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;}else{skip++;j++;if(skip>1)return false;}}
  return true;
}
// Rank numbers are absolute printed positions, never array indexes.
// A unique position may rescue an unreadable nick, never contradict a known identity.
export function dopasujDrugiOdczyt(row,first,second,roster,aliases={}){
  const name=v=>dopasujNick(v.nazwa,roster,aliases);
  const known=v=>roster.some(c=>c.nazwa===name(v));
  const pos=v=>{const n=liczbaNieujemna(v.miejsce);return n>=1&&n<=20?n:null;};
  const p=pos(row),n=name(row);
  const matches=second.filter(v=>n&&name(v)===n);
  const uniqueFirstName=first.filter(v=>name(v)===n).length===1;
  if(matches.length===1&&uniqueFirstName){
    const q=pos(matches[0]);
    if(p===null||q===null||p===q)return {wartosc:matches[0].poziom,metoda:"nick"};
    return {wartosc:null,metoda:"konflikt"};
  }
  if(matches.length>1||!uniqueFirstName)return {wartosc:null,metoda:"konflikt"};
  if(p===null||first.filter(v=>pos(v)===p).length!==1)return {wartosc:null,metoda:"brak"};
  const byPos=second.filter(v=>pos(v)===p);
  if(byPos.length!==1)return {wartosc:null,metoda:byPos.length?"konflikt":"brak"};
  const v=byPos[0];
  if(known(v)&&name(v)!==n)return {wartosc:null,metoda:"konflikt"};
  // Require additional evidence: same screen has two matching rank/name anchors.
  const anchors=first.filter(f=>pos(f)!==null&&known(f)&&first.filter(x=>pos(x)===pos(f)).length===1&&second.filter(x=>pos(x)===pos(f)).length===1&&second.some(x=>pos(x)===pos(f)&&name(x)===name(f)));
  if(anchors.length<2)return {wartosc:null,metoda:"brak"};
  return {wartosc:v.poziom,metoda:"miejsce"};
}
export function kontrolaPoziomu(a,b,metoda="nick"){
  const x=poziomLiczba(a),y=poziomLiczba(b);
  const wynik=sprawdzPoziom(a,b);
  const powod=metoda==="konflikt"?"konflikt_dopasowania":!x&&!y?"brak_obu":!x?"brak_pierwszego":!y?"brak_drugiego":x!==y?"rozbieznosc":metoda==="miejsce"?"zgodne_miejsce":"zgodne";
  return {...wynik,poziomPierwszy:x,poziomDrugi:y,poziomPowod:powod,poziomMetoda:metoda};
}
export function opisPoziomu(g){
  if(!g.poziomNiepewny)return g.poziomMetoda==="miejsce"?"Zgodne odczyty wg miejsca":"Poziom zweryfikowany";
  return ({brak_obu:"Brak obu odczytów",brak_pierwszego:"Brak pierwszego odczytu",brak_drugiego:"Brak drugiego odczytu",rozbieznosc:"Rozbieżne poziomy",konflikt_dopasowania:"Niepewne dopasowanie gracza",konflikt_screenow:"Rozbieżność między screenami"})[g.poziomPowod]||"Poziom do sprawdzenia";
}
// Crop retains ranks, avatars and names; relative bounds from supplied 691x1536 images.
// Keep entire vertical span and ignore HUD in the prompt; no guessed row coordinates.
export function obszarPoziomow(width,height,activity=false){
  if(!(width>0&&height>0))throw Error("Invalid image dimensions");
  const left=0,top=0,right=activity?1:0.57,bottom=1;
  const w=Math.min(width,Math.ceil(width*right)),h=Math.min(height,Math.ceil(height*bottom));
  const scale=Math.min(2.5,1600/w,3200/h);
  return {x:left,y:top,w,h,outW:Math.max(1,Math.round(w*scale)),outH:Math.max(1,Math.round(h*scale))};
}

export function sugestiaNicku(raw,roster=[],aliases={}){
  const strict=dopasujNick(raw,roster,aliases,false);
  const proposed=dopasujNick(raw,roster,aliases,true);
  return proposed!==strict?proposed:null;
}
export function odczytyAktywnosci(g,v){
  const current={pierwszy:v?.poziomPierwszy??null,drugi:v?.poziomDrugi??null,odczyty:v?.poziomOdczyty||[],powod:v?.poziomPowod??null,metoda:v?.poziomMetoda??null};
  const previous={pierwszy:g?.poziomAktPierwszy??null,drugi:g?.poziomAktDrugi??null,odczyty:g?.poziomAktOdczyty||[],powod:g?.poziomAktPowod??null,metoda:g?.poziomAktMetoda??null};
  const history=[...(g?.poziomAktHistoriaOdczytow||[])];
  for(const entry of [previous,...(v?[current]:[])]){
    if(entry.pierwszy===null&&entry.drugi===null&&!entry.odczyty.length&&!entry.powod)continue;
    if(!history.some(x=>JSON.stringify(x)===JSON.stringify(entry)))history.push(entry);
  }
  const source=g?.poziomAktRecznie?previous:current;
  return {poziomAktPierwszy:source.pierwszy,poziomAktDrugi:source.drugi,poziomAktOdczyty:source.odczyty,poziomAktPowod:source.powod,poziomAktMetoda:source.metoda,poziomAktHistoriaOdczytow:history};
}

export function przygotujGraczaDoZapisu(g,activityAttached){
  if(activityAttached)return {...g,bylNaWalce:g.bylNaWalce??null};
  return {...g,bylNaWalce:null,statusAktywnosci:"brak_danych",minutTemu:null,aktywnoscProg:null};
}
export function aktywnoscDane(rows=[]){
  const out={mozliwa:0,brak_oznak:0,brak_danych:0};
  for(const g of rows){
    const status=g.statusAktywnosci;
    out[status==="mozliwa"||status==="brak_oznak"?status:"brak_danych"]++;
  }
  return out;
}

/** A confirmed OCR alias may collapse overlapping rank rows only when both numeric readings agree. */
export function polaczPotwierdzonyDuplikatRankingu(rows,index,target,roster){
 const source=rows[index],other=rows.find((g,i)=>i!==index&&g.nazwa===target);
 const names=new Set(roster.map(c=>c.nazwa));
 if(!source||!other||!names.has(target)||names.has(source.nazwa)||source.tylkoAktywnosc||other.tylkoAktywnosc||source.konfliktOdczytu||other.konfliktOdczytu)return null;
 if(liczbaNieujemna(source.obrazenia)===null||liczbaNieujemna(source.tarcze)===null||source.obrazenia!==other.obrazenia||source.tarcze!==other.tarcze)return null;
 return scalGraczy(rows.map((g,i)=>i===index?{...g,nazwa:target,sugestiaNicku:null}:g));
}
