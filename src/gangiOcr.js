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

// Classic request configuration lives on the proxy. The parser still validates every result.
// Retry temporary failures only; rotate keys before the next request, not after sleep.
export async function odczytajZPonowieniami(request,rotate,sleep,onProgress){
 let last;
 for(let attempt=0;attempt<3;attempt++){
  let retry=true,delay=8000;
  try{
   const r=await request();
   if(!r.ok){
    retry=r.status===429||r.status===408||r.status>=500;
    if(r.status===503||r.status===429)delay=8000*(attempt+1);
    throw Error(r.status===503?"Usługa OCR chwilowo niedostępna (503).":r.status===429?"Limit odczytów Gemini (429).":"Usługa OCR zwróciła błąd HTTP "+r.status+".");
   }
   let data;
   try{data=await r.json();}catch{throw Error("Nie udało się odczytać odpowiedzi serwera.");}
   return odczytJsonGangu(data);
  }catch(e){last=e;}
  finally{rotate();}
  if(!retry||attempt===2)break;
  onProgress?.(last.message+" Ponawiam za "+delay/1000+" s ("+(attempt+2)+"/3).");
  await sleep(delay);
 }
 throw last||Error("Nie udało się odczytać screena.");
}
