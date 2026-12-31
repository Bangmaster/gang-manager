import React from "react";
const IKONY={
 ranking:"M12 5V19M5 12H19",
 historia:"M5 4L15 14M19 4L9 14M13 16L17 12M7 12L11 16M16 15L20 19M8 15L4 19",
 sezon:"M5 20V12M11 20V5M17 20V9M3 20H21",
 liga:"M7 4H17V9A5 5 0 0 1 7 9ZM12 14V20M8 20H16M7 6H4A3 3 0 0 0 7 10M17 6H20A3 3 0 0 1 17 10",
 archiwum:"M4 8H20V20H4ZM3 4H21V8H3ZM10 12H14",
};
export function WalkiNav({wybrana,isAdmin,ileWalk,ileSezonow,onWybierz}){
 const pozycje=[...(isAdmin?[["ranking","Dodaj","Dodaj walkę"]]:[]),["historia","Walki","Walki ("+ileWalk+")"],["sezon","Sezon","Sezon, podsumowanie"],["liga","Liga","Liga"],...(ileSezonow?[["archiwum","Archiwum","Archiwum ("+ileSezonow+")"]]:[])];
 return <nav className="wk-nav" aria-label="Sekcje walk">{pozycje.map(([id,napis,opis])=><button key={id} type="button" aria-label={opis} aria-current={wybrana===id?"page":undefined} onClick={()=>onWybierz(id)}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={IKONY[id]}/></svg>{napis}</button>)}</nav>;
}
export const Strzalka=({gora=false})=><svg className="wk-strzalka" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d={gora?"M2 8L6 4L10 8":"M2 4L6 8L10 4"}/></svg>;
// The whole button is the native file field, so the phone opens the gallery without any scripting.
export function PoleScreenow({nazwa,ile,disabled,onChange}){
 return <label className={"wk-btn wk-plik"+(disabled?" wk-stop":"")}>{ile?"Zmień screeny":"Wybierz screeny"}<input type="file" accept="image/*" multiple aria-label={nazwa} disabled={disabled} onChange={onChange}/></label>;
}
const WYNIKI=[[true,"Wygrana","wk-w"],[false,"Przegrana","wk-p"],[null,"Nie wiem",""]];
export function WyborWyniku({wartosc,onChange,disabled=false}){
 return <div className="wk-trzy" role="group" aria-label="Wynik walki">{WYNIKI.map(([v,napis,klasa])=><button key={napis} type="button" className={"wk-btn "+klasa} aria-pressed={(wartosc??null)===v} disabled={disabled} onClick={()=>onChange(v)}>{napis}</button>)}</div>;
}
