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
