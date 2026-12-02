export function naglowekWalki(value){
  const name=String(value??"").trim();
  const match=name.match(/^(.*?)\s*(?:[-–—•]\s*)?Walka\s*#?\s*(\d+)\s*$/i);
  return match?{przeciwnik:match[1].trim().replace(/[-–—•]\s*$/,"").trim(),numer:match[2]}:{przeciwnik:name,numer:null};
}
export function etykietaPoziomu(g){
  return "L"+(g.poziom??"?")+(g.poziomAkt!=null&&String(g.poziomAkt)!==String(g.poziom)?" → L"+g.poziomAkt:"")+(g.poziomNiepewny||g.poziomAktNiepewny?" ⚠":"");
}
export function wskaznikWalki(g){
  if(g.statusAktywnosci==="mozliwa")return {color:"#37bd41",label:"W progu aktywności"+(g.minutTemu!=null?" ("+g.minutTemu+" min)":"")};
  if(g.statusAktywnosci==="brak_oznak")return {color:"#f44",label:"Poza progiem aktywności"+(g.minutTemu!=null?" ("+g.minutTemu+" min)":"")};
  if(g.statusAktywnosci==="brak_danych")return {color:"#aaa",label:"Brak danych aktywności"};
  return g.bylNaWalce===true?{color:"#37bd41",label:"Był na walce"}:g.bylNaWalce===false?{color:"#f44",label:"Nie był na walce"}:g.bylNaWalce==="U"?{color:"#ffc62c",label:"Usprawiedliwiony"}:{color:"#aaa",label:"Obecność nieznana"};
}

// WALKI 2.4: decorative presentation only. Keep the order stable across releases.
export const HERBY_GANGOW = Object.freeze(["wolf","cobra","raven","skull","scorpion","lion","panther","eagle","dragon","bull","bear","shark","fox","tiger","owl","stag","ram","spider","kraken","crocodile","rhino","falcon","jackal","horse"]);
export const GANG_ART_PATH = "/static/walki-2-4/";
export function herbPrzeciwnika(value) {
  const name = String(value ?? "").normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
  if (!name) return null;
  let hash = 2166136261;
  for (const char of name) { hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0; }
  return "crest-" + HERBY_GANGOW[hash % HERBY_GANGOW.length] + ".webp";
}

export function tloWalki(wygrana,wazna) {
  return wazna ? "bg-important.webp" : wygrana === true ? "bg-victory.webp" : wygrana === false ? "bg-defeat.webp" : "bg-neutral.webp";
}
