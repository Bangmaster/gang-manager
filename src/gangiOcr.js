// OCR GANGI: strict parser; never reconstruct a broken or truncated JSON.
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const liczba=(n,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const nullable=(x,test)=>x===null||x===undefined||test(x);
export function odczytJsonGangu(data){
 const c=data?.candidates?.[0];
 if(!c)throw Error("Gemini nie zwróciło wyniku.");
 if(c.finishReason&&c.finishReason!=="STOP")throw Error(c.finishReason==="MAX_TOKENS"?"Odpowiedź Gemini została ucięta.":"Gemini nie zakończyło odczytu poprawnie.");
 const parts=c.content?.parts;
 if(!Array.isArray(parts))throw Error("Brak treści odpowiedzi Gemini.");
 const raw=parts.filter(p=>p&&!p.thought&&typeof p.text==="string").map(p=>p.text).join("").trim();
 let result;
 try{result=JSON.parse(raw.replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\x60\x60\x60\s*$/,"").trim());}
 catch{throw Error("Gemini zwróciło niepoprawny JSON.");}
 if(!obj(result)||!obj(result.gang)||!Array.isArray(result.gracze)||!result.gracze.length||result.gracze.length>20)throw Error("Brak prawidłowej listy graczy w odpowiedzi.");
 const h=result.gang;
 if(!nullable(h.nazwa,x=>typeof x==="string")||!nullable(h.dywizja,x=>liczba(x,1))||!nullable(h.moc,x=>liczba(x,1))||!nullable(h.czlonkow,x=>liczba(x,1,20))||!nullable(h.max,x=>liczba(x,1,20)))throw Error("Nieprawidłowy nagłówek gangu.");
 const seen=new Set(),gracze=result.gracze.map(p=>{
  if(!obj(p)||!liczba(p.miejsce,1,20)||seen.has(p.miejsce)||!nullable(p.nazwa,x=>typeof x==="string")||!nullable(p.poziom,x=>liczba(x,1)))throw Error("Nieprawidłowy lub powtórzony wiersz gracza.");
  seen.add(p.miejsce);
  return {miejsce:p.miejsce,nazwa:p.nazwa??"",poziom:p.poziom??null};
 });
 return {gang:{nazwa:h.nazwa??"",dywizja:h.dywizja??null,moc:h.moc??null,czlonkow:h.czlonkow??null,max:h.max??null},gracze};
}
// Successful readings are retained by file index. Failed ones alone are retried.
export async function odczytajPartieGangow(pliki,poprzednie,odczytaj,onProgress){
 const odczyty=[...poprzednie],bledy=[];
 for(let i=0;i<pliki.length;i++){
  if(odczyty[i])continue;
  const postep=tekst=>onProgress?.("Screen "+(i+1)+" z "+pliki.length+": "+tekst);
  postep("czytam…");
  try{odczyty[i]=await odczytaj(pliki[i],postep);}
  catch(e){bledy.push({i,komunikat:e.message});}
 }
 return {odczyty,bledy};
}
