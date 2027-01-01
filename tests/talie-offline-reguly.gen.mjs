// Generated from src/firebase.js, do not edit.
export const polaNagrodTalii = ["nagroda_amunicja","nagroda_amunicja_k2","nagroda_amunicja_k3","nagroda_amunicja_k4","nagroda_amunicja_k5"];
const numerTaliiSezonowej = v => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  if (!String(v).trim() || !/^\d+$/.test(String(v).trim())) return null;
  const n=Number(v);
  return Number.isSafeInteger(n)&&n>0?n:null;
};
const pustaTaliaSezonowa = t => typeof t.nazwa==="string" && !t.nazwa.trim() && Array.isArray(t.karty) && !t.karty.length;
export function celTaliiSezonowej(talie,numer) {
  const n=numerTaliiSezonowej(numer);
  if(n===null)return {typ:"nieprawidlowy"};
  const matches=(talie||[]).filter(t=>numerTaliiSezonowej(t.numer)===n);
  if(matches.length>1)return {typ:"duplikat",numer:n};
  if(!matches.length)return {typ:"nowa",numer:n};
  const talia=matches[0];
  return {typ:pustaTaliaSezonowa(talia)?"pusta":"zajeta",numer:n,talia};
}
