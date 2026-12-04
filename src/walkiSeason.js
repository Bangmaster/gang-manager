// Read-only season calculations; the source arrays and rows are never mutated.
const time=w=>{const t=new Date(w.data).getTime();return Number.isFinite(t)?t:Number.NEGATIVE_INFINITY;};
const amount=n=>Number.isFinite(n)&&n>=0?n:0;
export function uporzadkujWalki(walki=[]){
 return [...(walki||[])].sort((a,b)=>time(a)-time(b)||String(a.id).localeCompare(String(b.id))).map(w=>{
  const rows=new Map();
  for(const g of w.gracze||[]){
   if(typeof g.nazwa!=="string"||!g.nazwa)continue;
   const prev=rows.get(g.nazwa);
   if(!prev||amount(g.obrazenia)>prev.obrazenia)rows.set(g.nazwa,{...g,obrazenia:amount(g.obrazenia),tarcze:amount(g.tarcze)});
  }
  return {...w,gracze:[...rows.values()]};
 });
}
export function statystykiWarRoom(walki,wszyscy=[]){
 const rows=uporzadkujWalki(walki);
 const wygrane=rows.filter(w=>w.wygrana===true).length,przegrane=rows.filter(w=>w.wygrana===false).length;
 const rozstrzygniete=wygrane+przegrane;
 const totals=rows.map(w=>({id:w.id,nazwa:w.nazwa,wynik:w.wygrana,obrazenia:w.gracze.reduce((s,g)=>s+g.obrazenia,0)}));
 const wazne=rows.filter(w=>w.wazna===true);
 const priorytet=wszyscy.map(({nazwa})=>{
  const out={nazwa,obrazenia:0,wpisy:0,byl:0,nieByl:0,usp:0,brak:0};
  for(const w of wazne){
   const g=w.gracze.find(g=>g.nazwa===nazwa);
   if(g){out.wpisy++;out.obrazenia+=g.obrazenia;}
   if(g?.bylNaWalce===true)out.byl++;else if(g?.bylNaWalce===false)out.nieByl++;else if(g?.bylNaWalce==="U")out.usp++;else out.brak++;
  }
  return out;
 }).sort((a,b)=>b.obrazenia-a.obrazenia||a.nazwa.localeCompare(b.nazwa));
 return {walki:rows.length,wygrane,przegrane,rozstrzygniete,nieznane:rows.length-rozstrzygniete,skutecznosc:rozstrzygniete?Math.round(1000*wygrane/rozstrzygniete)/10:null,obrazenia:totals.reduce((s,w)=>s+w.obrazenia,0),ostatnie:totals.slice(-5),wazne,priorytet};
}
export function pozycjeWspolnychWalk(g,wszyscy){
 const h=g.historiaPozyc||[];
 if(h.length<2)return null;
 const first=h[0],last=h[h.length-1];
 if(first.walkaId===last.walkaId)return null;
 // Each rank refers to its actual battle, not other players' unrelated snapshots.
 if(Number.isFinite(first.pozycja)&&Number.isFinite(last.pozycja))return first.pozycja-last.pozycja;
 return null;
}
