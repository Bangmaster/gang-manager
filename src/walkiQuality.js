// Deterministic OCR reconciliation; never choose an ambiguous roster member.
export function normNick(s) {
  return String(s??"").normalize("NFKC").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/ł/gi,"l").toLowerCase().replace(/[^a-z0-9]/g,"").replace(/^(?:tm)?(?:fam|fawm)(?:tm)?/,"");
}
export function dopasujNick(raw, roster=[], aliases={}) {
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
  const fixes={b4ste:"b4stek",bastek:"b4stek",chupacabr:"chupacabra"};
  const target=Object.prototype.hasOwnProperty.call(fixes,key)?fixes[key]:null;
  const fixed=target?roster.filter(c=>normNick(c.nazwa)===target):[];
  return fixed.length===1?fixed[0].nazwa:name;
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
    map.set(g.nazwa,{...best,poziomOdczyty:levels,poziomNiepewny:!!(old.poziomNiepewny||g.poziomNiepewny||levels.length!==1),duplikatOdczytu:true,konfliktOdczytu:!!(old.konfliktOdczytu||g.konfliktOdczytu||old.obrazenia!==g.obrazenia||old.tarcze!==g.tarcze)});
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
    map.set(row.nazwa,{...old,poziomOdczyty:levels,poziomNiepewny:!!(old.poziomNiepewny||row.poziomNiepewny||levels.length!==1),minutTemu:times.length===1&&!old.konfliktAktywnosci?times[0]:null,konfliktAktywnosci:!!(old.konfliktAktywnosci||times.length!==1)});
  }
  return [...map.values()];
}
export function statusAktywnosci(row,delay) {
  if((row.obrazenia??0)>0||(row.tarcze??0)>0)return "udzial";
  const n=liczbaNieujemna(row.minutTemu),d=liczbaNieujemna(delay);
  if(n===null||d===null)return "brak_danych";
  return n<=30+d?"mozliwa":"brak_oznak";
}
export function dolaczAktywnosc(gracze,aktywnosc,delay) {
  const a=new Map(aktywnosc.map(g=>[g.nazwa,g]));
  const previous=new Map(gracze.map(g=>[g.nazwa,g]));
  const rows=gracze.filter(g=>!g.tylkoAktywnosc).map(g=>{
    const v=a.get(g.nazwa);
    const status=statusAktywnosci({...g,minutTemu:v?.minutTemu??null},delay);
    return {...g,bylNaWalce:status==="udzial"?true:null,statusAktywnosci:status,minutTemu:v?.minutTemu??null,...polaPoziomuAkt(g,v)};
  });
  const names=new Set(rows.map(g=>g.nazwa));
  for(const v of aktywnosc)if(!names.has(v.nazwa)){
    rows.push({nazwa:v.nazwa,obrazenia:0,tarcze:0,miejsce:99,poziom:null,...polaPoziomuAkt(previous.get(v.nazwa),v),bylNaWalce:null,minutTemu:v.minutTemu??null,statusAktywnosci:statusAktywnosci(v,delay),tylkoAktywnosc:true});
  }
  return rows;
}
export function kontrolaWalki(rows,roster) {
  const names=new Set(roster.map(c=>c.nazwa)),seen=new Set(),duplikaty=[],obcy=[],poziomy=[],liczby=[];
  for(const g of rows){
    if(seen.has(g.nazwa))duplikaty.push(g.nazwa);
    seen.add(g.nazwa);
    if(!names.has(g.nazwa))obcy.push(g.nazwa);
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
  if(g?.poziomAktRecznie)return {poziomAkt:g.poziomAkt??null,poziomAktNiepewny:!!g.poziomAktNiepewny,poziomAktRecznie:true,poziomAktOdczyty:v?.poziomOdczyty||g.poziomAktOdczyty||[]};
  return {poziomAkt:v?.poziom??null,poziomAktNiepewny:!!v?.poziomNiepewny,poziomAktOdczyty:v?.poziomOdczyty||[]};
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
