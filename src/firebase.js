// PREVIEW ONLY. No Firebase, no networking, no real data, no persistence.
import {zmienDecyzjeNickow} from "./gangiLogika";
const cp=x=>JSON.parse(JSON.stringify(x));
const makeGang=(id,nazwa,nasz,levels)=>({id,nazwa,nasz,snapshoty:levels.map((l,i)=>({data:i===0?"2026-12-01":"2026-12-08",ts:Date.parse((i===0?"2026-12-01":"2026-12-08")+"T12:00:00"),moc:l.reduce((a,b)=>a+b,0),mocZLvl:l.reduce((a,b)=>a+b,0),liczba:l.length,gracze:l.map((v,j)=>({m:j+1,n:"Demo "+(j+1),l:v}))}))});
const modernSeed={fam:makeGang("fam","FAMILY DEMO",true,[[500,600,700],[520,650,760]]),rival:makeGang("rival","RYWAL DEMO",false,[[490,580,640],[530,600,700]])};
function store(type,initial){
 let index={aktywny:"legacy",historia:[]}, rows={legacy:cp(initial)},counter=0;
 const indexSubs=new Set(),seasonSubs=new Set();
 const emit=()=>{indexSubs.forEach(cb=>cb(cp(index)));seasonSubs.forEach(({id,cb})=>cb(cp(rows[id]||{})));};
 const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
 const mutate=(id,g,season,before)=>{
  if(season!==index.aktywny||!same(rows[season]?.[id],before))return false;
  const next={...(rows[season]||{})};
  if(g){if(g.nasz)for(const k of Object.keys(next))if(k!==id&&next[k].nasz)next[k]={...next[k],nasz:false};next[id]=cp(g);}else delete next[id];
  rows[season]=next;emit();return true;
 };
 return Object.freeze({
  seasons:cb=>{indexSubs.add(cb);cb(cp(index));return()=>indexSubs.delete(cb);},
  season:(id,archived,cb)=>{const s={id,cb};seasonSubs.add(s);cb(cp(rows[id]||{}));return()=>seasonSubs.delete(s);},
  save:async(g,season,before)=>mutate(g.id,g,season,before),
  remove:async(id,season,before)=>mutate(id,null,season,before),
  export:async()=>({typ:type,wersja:1,data:Date.now(),aktualny:{id:index.aktywny,gangi:cp(rows[index.aktywny]||{})},historia:index.historia.map(s=>({...s,gangi:cp(rows[s.id]||{})}))}),
  import:async copy=>{if(copy?.typ!==type)throw Error("Nieprawidłowy typ kopii.");throw Error("Import plików wyłączony w podglądzie testowym.");},
  reset:async expected=>{if(expected!==index.aktywny||!Object.keys(rows[expected]||{}).length)throw Error("Pusty lub zmieniony sezon.");const id="demo-"+(++counter);index={aktywny:id,historia:[{id:expected,zakonczono:Date.now(),gangow:Object.keys(rows[expected]).length},...index.historia]};rows[id]={};emit();return id;},
  decision:async(id,season,archived,before,a,b,typ)=>{const g=rows[season]?.[id];if(!g||!same(g,before))throw Error("Dane zmienione.");rows[season]={...rows[season],[id]:{...g,decyzjeNickow:zmienDecyzjeNickow(g,a,b,typ)}};emit();return true;}
 });
}
const modern=store("family-gangi",modernSeed);
export const gangiClassicStorage=store("family-gangi-classic",{});
export const subscribeSezonyGangow=modern.seasons,subscribePorownanieSezon=modern.season,zapiszGangPorownanie=modern.save,usunGangPorownanie=modern.remove,pobierzKopieGangow=modern.export,przywrocKopieGangowDoHistorii=modern.import,zapiszDecyzjeNickow=modern.decision;
