// Reads league screenshots. Every file is recognized on its own, so ranking and schedule screens can be mixed.
let klucz=0;
const PROMPT=`To screen z gry The Gang. Rozpoznaj, czy pokazuje RANKING ligi, listę BITWY czy OBRAŻENIA graczy jednego gangu ("DAMAGE RANKING"), i odczytaj go.

Nagłówek (RANKING i BITWY): "SEZON 57" -> sezon: 57, duży tytuł pod spodem -> nazwaSezonu, "DYWIZJA 1" -> dywizja: 1, "Sezon zakończy się za: 3d 14g" -> koniec: "3d 14g".

RANKING — wiersze z miejscem #1, #2..., nazwą gangu, liczbą przy koronie i liczbą przy skrzyżowanych kijach:
{"typ":"ranking","sezon":57,"nazwaSezonu":"New Valhalla","dywizja":1,"koniec":"3d 14g","gangi":[{"pozycja":1,"nazwa":"Ludwig Von","korony":5,"punkty":85,"nasz":false}]}
- nasz: true tylko dla wiersza wyróżnionego złotym tłem.
- Pomiń wiersz, którego nazwa lub liczby są zasłonięte albo ucięte.

BITWY — pary gangów z "VS", a pod "VS" godzina (np. "11:00") albo wynik (np. "17 - 0"). Na dole pasek "Dzień sezonu", wybrany dzień jest złoty i ma strzałkę:
{"typ":"bitwy","sezon":57,"nazwaSezonu":"New Valhalla","dywizja":1,"koniec":"3d 14g","dzien":"Jutro","walki":[{"lewy":"Ludwig Von","prawy":"Family","srodek":"11:00","nasza":true,"ucieta":false}]}
- dzien: napis z WYBRANEGO złotego kafelka: "Wczoraj", "Dzisiaj", "Jutro" albo data, np. "31.12.2026".
- nasza: true tylko dla pary wyróżnionej złotym tłem.
- ucieta: true, gdy para jest częściowo zasłonięta lub ucięta na krawędzi listy.
- Dolnego paska nie wpisuj do walk.

OBRAŻENIA — tytuł "DAMAGE RANKING", u góry dwa gangi z "VS": wynik, nazwa gangu i moc przy ikonie bicepsa, niżej lista graczy jednego z nich:
{"typ":"obrazenia","lewy":{"nazwa":"Ludwig Von","moc":"43,98k"},"prawy":{"nazwa":"Polo","moc":"36,28k"},"wynik":"17 - 0","strona":"prawa","gracze":[{"miejsce":1,"nick":"★Neo★","poziom":1131,"obrazenia":"29,36M"},{"miejsce":2,"nick":"Kot","poziom":2457,"obrazenia":"8 727"}]}
- strona: czyja to lista. Niebieskie wiersze -> "lewa", czerwone wiersze -> "prawa".
- poziom: mała liczba na dole awatara gracza. obrazenia: pierwsza liczba za nickiem, dokładnie z literą k lub M. Stoi przy pistolecie, a u najlepszego gracza przy złotym wieńcu z koroną. Druga liczba (tarcza albo złoty wieniec z celownikiem) to nie obrażenia, pomiń ją.
- moc i obrazenia zwracaj jako tekst, bez przeliczania.
- Dymek czatu, własny profil u góry i dolne menu gry to nie są gracze z listy.
- Wiersz ucięty podaj tylko, gdy widać w nim miejsce, nick, poziom i obrażenia.

Nazwy przepisz DOKŁADNIE, z ozdobnikami i w oryginalnym alfabecie. Nieczytelną wartość zwróć jako null, niczego nie zgaduj.
Inny ekran: {"typ":"inny"}. Zwróć WYŁĄCZNIE JSON, bez markdown.`;

async function obraz(file){
 const img=await new Promise((resolve,reject)=>{
  const i=new Image(),url=URL.createObjectURL(file);
  i.onload=()=>{URL.revokeObjectURL(url);resolve(i);};
  i.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("nie można otworzyć obrazu"));};
  i.src=url;
 });
 const c=document.createElement("canvas"),skala=Math.min(1,1440/img.width,3000/img.height);
 c.width=Math.max(1,Math.round(img.width*skala));c.height=Math.max(1,Math.round(img.height*skala));
 c.getContext("2d").drawImage(img,0,0,c.width,c.height);
 return c.toDataURL("image/jpeg",.94).split(",")[1];
}
async function odczytaj(base64){
 let blad;
 for(let i=0;i<3;i++){
  try{
   const r=await fetch("/api/gemini",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt:PROMPT,base64,mimeType:"image/jpeg",kluczIdx:klucz++})});
   if(!r.ok)throw new Error("błąd odczytu "+r.status);
   const d=await r.json(),raw=(d.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||"").join("").trim();
   const v=JSON.parse(raw.replace(/^```(?:json)?\s*/i,"").replace(/```$/,"").trim());
   if(!v||typeof v!=="object")throw new Error("pusty odczyt");
   return v;
  }catch(e){blad=e;if(i<2)await new Promise(r=>setTimeout(r,1500));}
 }
 throw blad;
}
export async function odczytajScreenyLigi(files,postep){
 const ekrany=[],bledy=[];
 for(let i=0;i<files.length;i++){
  postep?.("Czytam screen "+(i+1)+" z "+files.length);
  try{
   const e=await odczytaj(await obraz(files[i]));
   if(["ranking","bitwy","obrazenia"].includes(e.typ))ekrany.push(e);
   else bledy.push("Screen "+(i+1)+" nie pokazuje RANKINGU ani BITEW, ani listy obrażeń.");
  }catch(e){bledy.push("Screen "+(i+1)+": "+(e instanceof SyntaxError?"nieczytelny odczyt":e.message)+".");}
 }
 return {ekrany,bledy};
}
