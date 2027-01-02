// LIGA HISTORIA: recognises league gangs from earlier seasons. Pure, reads old seasons and never changes them.
// Gang IDs are local to one season, so seasons are joined only by confirmed spellings of the name.
import {tekst,kluczGangu,podobienstwo} from "./ligaNazwy.mjs";

const nasz=s=>Object.keys(s?.gangi||{}).find(id=>s.gangi[id].nasz)||null;
export const starszeSezony=(liga,klucz)=>Object.keys(liga?.sezony||{}).filter(k=>Number(k)<Number(klucz)).sort((a,b)=>Number(b)-Number(a));
// {current ID: [{sezon,id}]}, newest first. An ambiguous name joins nothing.
export function powiazaniaGangow(liga,klucz){
 const s=liga?.sezony?.[klucz];if(!s)return {};
 const moj=nasz(s),out={},znane=new Map(Object.keys(s.gangi).filter(id=>id!==moj&&!s.nowi?.includes(id)).map(id=>[id,new Set(s.gangi[id].klucze)]));
 const dodaj=(id,sezon,stary)=>{(out[id]=out[id]||[]).push({sezon,id:stary});};
 for(const k of starszeSezony(liga,klucz)){
  const o=liga.sezony[k],ich=nasz(o),pary=[];
  if(moj&&ich)dodaj(moj,k,ich);
  for(const [id,klucze] of znane){
   const m=Object.keys(o.gangi).filter(x=>x!==ich&&o.gangi[x].klucze.some(v=>klucze.has(v)));
   if(m.length===1)pary.push([id,m[0]]);
  }
  for(const [id,x] of pary)if(pary.filter(p=>p[1]===x).length===1){dodaj(id,k,x);for(const v of o.gangi[x].klucze)znane.get(id).add(v);}
 }
 return out;
}
const przydatny=(s,id)=>!!Object.keys(s.zwiady?.[id]||{}).length||Object.values(s.mecze||{}).some(m=>m.rywal===id&&m.wynik);
// Earlier gangs nobody in the current league is joined with, the newest season first, one row per name.
export function wolneGangi(liga,klucz,linki=powiazaniaGangow(liga,klucz)){
 const zajete=new Set(Object.values(linki).flat().map(l=>l.sezon+":"+l.id)),s=liga?.sezony?.[klucz],obecne=new Set(Object.values(s?.gangi||{}).flatMap(g=>g.klucze)),bylo=new Set(),out=[];
 for(const k of starszeSezony(liga,klucz)){
  const o=liga.sezony[k];
  for(const [id,g] of Object.entries(o.gangi)){
   const n=kluczGangu(g.nazwa);if(g.nasz||zajete.has(k+":"+id)||obecne.has(n)||bylo.has(n)||!przydatny(o,id))continue;
   bylo.add(n);out.push({sezon:k,id,nazwa:g.nazwa,klucze:g.klucze});
  }
 }
 return out;
}
// "Is this the old X?" Only a clearly similar name is suggested; nothing is joined without an answer.
export function pytaniaGangi(liga,klucz,linki=powiazaniaGangow(liga,klucz)){
 const s=liga?.sezony?.[klucz];if(!s)return [];
 const wolne=wolneGangi(liga,klucz,linki),out=[];
 for(const [id,g] of Object.entries(s.gangi)){
  if(g.nasz||linki[id]||s.nowi?.includes(id))continue;
  const o=wolne.map(w=>[w,Math.max(...w.klucze.flatMap(a=>g.klucze.map(b=>podobienstwo(a,b))))]).sort((a,b)=>b[1]-a[1]);
  if(o.length&&o[0][1]>=0.6&&(o.length===1||o[0][1]-o[1][1]>=0.15))out.push({gang:id,nazwa:g.nazwa,stary:o[0][0]});
 }
 return out.filter(p=>out.filter(x=>x.stary===p.stary).length===1);
}
// The current season with earlier scoutings and nick answers attached. For reading only, never saved.
export function zHistoria(liga,klucz=liga?.aktywny){
 const s=liga?.sezony?.[klucz],starsze=starszeSezony(liga,klucz);if(!s||!starsze.length)return s||null;
 const linki=powiazaniaGangow(liga,klucz),out={...s,gangi:{...s.gangi},zwiady:{...s.zwiady},nicki:{...s.nicki},linki};
 for(const k of starsze){
  const o=liga.sezony[k],mapa=new Map(Object.entries(linki).flatMap(([id,l])=>l.filter(x=>x.sezon===k).map(x=>[x.id,id]))),nowe=id=>mapa.get(id)||k+":"+id;
  for(const [id,g] of Object.entries(o.gangi))if(!mapa.has(id))out.gangi[k+":"+id]={nazwa:g.nazwa,klucze:g.klucze,dawne:g.dawne};
  for(const [id,lista] of Object.entries(o.zwiady||{}))for(const [d,z] of Object.entries(lista)){
   const cel=nowe(id);if(out.zwiady[cel]?.[d])continue;
   out.zwiady[cel]={...out.zwiady[cel],[d]:{...z,rywal:z.rywal?nowe(z.rywal):null,sezon:Number(k)}};
  }
  for(const [id,pary] of Object.entries(o.nicki||{})){
   const cel=nowe(id),jest=out.nicki[cel]||[];
   out.nicki[cel]=[...jest,...pary.filter(p=>!jest.some(q=>(q.a===p.a&&q.b===p.b)||(q.a===p.b&&q.b===p.a)))];
  }
 }
 return out;
}
// A gang entering a new season keeps the spellings and the name confirmed earlier, so nobody is asked twice.
export function dziedzicz(liga,klucz,nazwa,czyNasz,zajete){
 const k=kluczGangu(nazwa);
 for(const sezon of starszeSezony(liga,klucz)){
  const m=Object.values(liga.sezony[sezon].gangi).filter(g=>!!g.nasz===!!czyNasz&&g.klucze.includes(k));
  if(!m.length)continue;if(m.length>1)return null;
  const g=m[0],n=kluczGangu(g.nazwa),inna=n!==k&&!zajete.has(n)&&!(g.dawne||[]).some(d=>kluczGangu(d)===k);
  return {nazwa:inna?tekst(g.nazwa):null,klucze:g.klucze.filter(v=>v!==k&&!zajete.has(v))};
 }
 return null;
}
