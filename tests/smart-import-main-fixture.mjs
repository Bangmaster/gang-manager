export function fixture(now=Date.now()) {
 const talie=Array.from({length:15},(_,i)=>({id:"t"+i,numer:i+1,nazwa:"Talia "+i,karty:Array.from({length:9},(_,j)=>({nazwa:"Karta "+j,typ:"złota"}))}));
 const key="1_t0_Karta 0", current={czlonkowie:[{id:1,nazwa:"Test",krag:1}],talie,posiadane:{[key]:true},duplikaty:{}};
 const base=JSON.parse(JSON.stringify(current));base.data=new Date(now-60000).toISOString();
 const o={nazwa:"Test",run:1,czas_skanu:new Date(now-30000).toISOString(),aktualnosc:"aktualny",kontrola_licznika:"zgodny",licznik_kart:1,do_sprawdzenia:[],brakuje:[],talie:Object.fromEntries(talie.map(d=>[d.id,{typ:"zwykla",talia_id:d.id,nazwa:d.nazwa,karty:d.karty.map(k=>({nazwa:k.nazwa,status:d.id==="t0"&&k.nazwa==="Karta 0"?"posiada":"brak",dup:d.id==="t0"&&k.nazwa==="Karta 0"}))}]))};
 return {now,current,key,scan:{program:"skaner-kart",wersja_importu:1,zakres:"zwykla",kompletny:true,gotowy_do_importu:true,niepotwierdzona_kolejnosc:[],pelny_gang:true,cel_id:["1"],data:new Date(now-1000).toISOString(),katalog_przed:base,osoby:{"1":o}}};
}

export function mainGuardFixture(now=Date.now(),count=3){
 const f=fixture(now),current=f.current;
 current.czlonkowie=Array.from({length:count},(_,i)=>({id:i+1,nazwa:"Lab "+(i+1),krag:1,kragEvent:1}));
 current.posiadane={"1_t0_Karta 0":true,"1_t0_Karta 4":true,"2_t0_Karta 0":true};
 current.duplikaty={"1_t0_Karta 0":true,"1_t0_Karta 4":true,"2_t0_Karta 0":true};
 const base=structuredClone(current);base.data=new Date(now-60000).toISOString();
 const template=f.scan.osoby["1"];
 f.scan.katalog_przed=base;f.scan.cel_id=current.czlonkowie.map(p=>String(p.id));f.scan.osoby={};
 for(const p of current.czlonkowie){
  const o=structuredClone(template);o.nazwa=p.nazwa;o.run=p.id===2?2:1;
  for(const d of Object.values(o.talie))for(const k of d.karty){
   k.status="brak";k.dup=false;
   if(d.talia_id==="t0"){
    if(p.id===1&&["Karta 1","Karta 2","Karta 3","Karta 4"].includes(k.nazwa))k.status="posiada";
    if(p.id===2&&k.nazwa==="Karta 1"){k.status="posiada";k.dup=true;}
    if(p.id>=3&&k.nazwa==="Karta 1")k.status="posiada";
   }
  }
  o.licznik_kart=Object.values(o.talie).flatMap(d=>d.karty).filter(k=>k.status==="posiada").length;
  f.scan.osoby[String(p.id)]=o;
 }
 return f;
}
