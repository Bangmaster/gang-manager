export function eventImportFixture(now=Date.now()){
 const at=ms=>new Date(now+ms).toISOString();
 const ds=Array.from({length:7},(_,i)=>({id:"e"+i,numer:i+1,nazwa:"Deck "+i,karty:Array.from({length:9},(_,j)=>({nazwa:"Card "+j,typ:"diamentowa"}))}));
 const members=[{id:1,nazwa:"One",krag:8,kragEvent:1},{id:2,nazwa:"Two",krag:4,kragEvent:1}];
 const key="1_e0_Card 0",key2="1_e0_Card 1",key3="2_e0_Card 0";
 const main={czlonkowie:members,aktywnaWymiana:null,posiadane:{ordinary:true},walki:[1]};
 const event={eventEpoch:"epoch-a",talieEvent:ds,posiadaneEvent:{[key]:true,[key2]:true,[key3]:true},duplikatyEvent:{[key]:true,[key3]:true}};
 const base=structuredClone({data:at(-60000),eventEpoch:event.eventEpoch,eventImportVersion:1,czlonkowie:members,talieEvent:ds,posiadaneEvent:event.posiadaneEvent,duplikatyEvent:event.duplikatyEvent});
 const players=members.map((m,i)=>{
  const run=i+1,count=1,album={tryb:"auto",klatki:[{klatka:1,shell:true,y:700,odczyt:[run,count]},{klatka:2,shell:true,y:701,odczyt:[run,count]}]};
  return {id:m.id,nazwa:m.nazwa,czas_skanu:at(-30000),nick_tryb:"auto",runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,niepewne:0,kompletny:true,kontrola_licznikaEvent:"zgodny",album_przed:structuredClone(album),album_po:structuredClone(album),
   talie:ds.map((d,j)=>{const karty=d.karty.map((k,x)=>({nazwa:k.nazwa,status:j===0&&x===2?"DUPLIKAT":"BRAK"}));const values=karty.map(k=>k.status),f={tozsamosc:{ok:true},glowny:values,glowny_surowy:values,kontrolny:values,statusy:values,korekty:[]};return {numer:d.numer,talia_id:d.id,nazwa:d.nazwa,typ:"event",karty,precision:{klatki:[structuredClone(f),structuredClone(f)]}};})};
 });
 return {main,event,key,key2,key3,scan:{program:"family-event-import",wersja_importu:1,wersja:"1.0.1",zakres:"event",gotowy_do_importu:true,kompletny:true,zrodlo_wznowienia:null,eventEpoch:"epoch-a",katalog_przed:base,cel_id:["1","2"],pelny_gang:true,data_start:at(-50000),data:at(-1000),gracze:players}};
}
