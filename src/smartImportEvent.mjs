// SMART IMPORT EVENT 1.0: pure integrity checks and deterministic plan.
// Not a server authorization boundary. Ordinary SMART IMPORT is unchanged.
const AGE=30*60*1000;
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const str=x=>typeof x==="string"&&x.trim().length>0;
const id=x=>str(x)||Number.isSafeInteger(x);
const run=x=>Number.isSafeInteger(x)&&x>=1&&x<=999;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const need=(ok,msg)=>{if(!ok)throw new Error("SMART IMPORT EVENT: "+msg);};
const time=x=>typeof x==="string"&&/(?:Z|[+-]\d\d:\d\d)$/.test(x)?Date.parse(x):NaN;
const flag=(o,k)=>own(o,k)&&o[k]===true;
// The scanner treats its epoch as opaque. Bind it to the last restore without
// changing the actual event identity used by EVENT V4 and history.
export function eventImportEpoch(main,event){
 if(!record(main)||!record(event))return null;
 const epoch=own(event,"eventEpoch")?event.eventEpoch:"legacy";
 if(!str(epoch))return null;
 if(!own(main,"eventImportRestoreRevision"))return epoch;
 const revision=main.eventImportRestoreRevision;
 if(typeof revision!=="string"||! /^[A-Za-z0-9]{20}$/.test(revision))return null;
 return JSON.stringify(["family-event-restore-v1",epoch,revision]);
}
const validFlags=x=>record(x)&&Object.values(x).every(v=>v===true);
const sorted=x=>[...x].sort();
function roster(rows,baseline=false){
 need(Array.isArray(rows)&&rows.length>0&&rows.length<=20,"Nieprawidłowy skład.");
 const m=new Map(),names=new Set();
 for(const r of rows){
  need(record(r)&&id(r.id)&&str(r.nazwa),"Nieprawidłowy gracz.");
  const key=String(r.id),name=r.nazwa.toLowerCase(),k=own(r,"kragEvent")?r.kragEvent:baseline?null:1;
  need(!m.has(key)&&!names.has(name)&&run(k),"Powtórzony gracz lub nieprawidłowy krąg eventowy.");
  names.add(name);m.set(key,{id:r.id,nazwa:r.nazwa,kragEvent:k});
 }
 return m;
}
function decks(rows){
 need(Array.isArray(rows)&&rows.length===7,"Wymagane 7 skalibrowanych talii eventowych.");
 const ds=rows.map(d=>{
  need(record(d)&&id(d.id)&&Number.isSafeInteger(d.numer)&&str(d.nazwa)&&Array.isArray(d.karty)&&d.karty.length===9,"Nieprawidłowa talia.");
  need(d.karty.every(k=>record(k)&&str(k.nazwa)&&k.typ==="diamentowa")&&new Set(d.karty.map(k=>k.nazwa)).size===9,"Nieprawidłowe karty talii.");
  return {id:String(d.id),numer:d.numer,nazwa:d.nazwa,karty:d.karty.map(k=>({nazwa:k.nazwa,typ:k.typ}))};
 }).sort((a,b)=>a.numer-b.numer);
 need(ds.every((d,i)=>d.numer===i+1)&&new Set(ds.map(d=>d.id)).size===7,"Powtórzone talie.");
 return ds;
}
function album(a,expected){
 need(record(a)&&["auto","recznie"].includes(a.tryb)&&Array.isArray(a.klatki)&&a.klatki.length===2,"Brak dowodu albumu.");
 const [f,g]=a.klatki;
 const reading=x=>Array.isArray(x)&&x.length===2&&x.every((v,i)=>v===null||(Number.isSafeInteger(v)&&v===expected[i]));
 for(const x of [f,g])need(record(x)&&x.shell===true&&Number.isSafeInteger(x.klatka)&&x.klatka>=1&&Number.isSafeInteger(x.y)&&x.y>=430&&x.y<=1150&&reading(x.odczyt),"Sprzeczny odczyt albumu.");
 need(g.klatka===f.klatka+1&&Math.abs(g.y-f.y)<=3,"Niestabilny album.");
 const missing=[0,1].filter(i=>f.odczyt[i]===null||g.odczyt[i]===null);
 if(a.tryb==="auto"){need(!missing.length,"Niepełny automatyczny odczyt.");return;}
 need(missing.length>0&&same(a.recznie_pola,missing)&&same(a.potwierdzone,expected),"Brak potwierdzenia ręcznego.");
 const c=a.kontrola_po_recznym;
 need(record(c)&&Number.isSafeInteger(c.y)&&Math.abs(c.y-g.y)<=3&&reading(c.odczyt),"Sprzeczność po ręcznym odczycie.");
}
function frames(d){
 const fs=d.precision?.klatki;
 need(Array.isArray(fs)&&fs.length===2,"Brak dwóch klatek talii.");
 const expected=d.karty.map(k=>k.status);
 for(const f of fs){
  need(record(f)&&f.tozsamosc?.ok===true&&same(f.glowny,expected)&&same(f.kontrolny,expected)&&same(f.statusy,expected)&&Array.isArray(f.glowny_surowy)&&f.glowny_surowy.length===9&&Array.isArray(f.korekty),"Niezgodność klasyfikatorów lub tożsamości talii.");
  const changed=expected.flatMap((v,i)=>v===f.glowny_surowy[i]?[]:[i+1]);
  need(f.korekty.length===changed.length&&same(sorted(f.korekty.map(c=>c?.karta)),sorted(changed)),"Nieprawidłowa korekta.");
  for(const c of f.korekty){
   const j=c.karta-1,detail=f.cechy?.[j];
   need(f.glowny_surowy[j]==="DUPLIKAT"&&expected[j]==="POSIADA"&&c.regula==="event_brak_zoltego_w_pasie_plus"&&c.piksele===0&&record(detail)&&Number.isFinite(c.plus)&&Number.isFinite(c.logo)&&c.plus===detail.plus&&c.logo===detail.logo&&c.logo> -1&&c.logo<=.45&&c.plus<=.45,"Nieprawidłowa korekta duplikatu.");
  }
 }
}
// Match EVENT V4's guarded plan markers, even on a malformed round.
export const eventImportBlocked=w=>w!=null&&(w.typWymiany==="event"||w.eventV4Schema!==undefined||w.algorytm==="event-v4");
export function planEventImport(scan,main,event,now=Date.now()){
 need(record(scan)&&scan.program==="family-event-import"&&scan.wersja_importu===1&&scan.wersja==="1.0.1"&&scan.zakres==="event"&&scan.gotowy_do_importu===true&&scan.kompletny===true&&scan.zrodlo_wznowienia===null,"Raport niegotowy lub nieobsługiwany format.");
 need(record(main)&&record(event),"Brak wiarygodnych danych eventu.");
 need(!eventImportBlocked(main.aktywnaWymiana),"Najpierw zakończ aktywną wymianę eventową.");
 const b=scan.katalog_przed;
 need(record(b)&&b.eventImportVersion===1&&str(b.eventEpoch)&&b.eventEpoch===scan.eventEpoch&&b.eventEpoch===eventImportEpoch(main,event),"Event zmienił się od pobrania katalogu lub przywrócono backup. Pobierz świeży katalog.");
 const ct=time(b.data),st=time(scan.data_start),end=time(scan.data);
 need([ct,st,end,now].every(Number.isFinite)&&ct<=st&&st<=end&&end<=now&&now-ct<=AGE,"Nieaktualny katalog lub czas raportu.");
 const br=roster(b.czlonkowie,true),cr=roster(main.czlonkowie);
 need(same(sorted(br.keys()),sorted(cr.keys()))&&[...br].every(([k,r])=>cr.get(k)?.nazwa===r.nazwa),"Skład gangu zmienił się.");
 const bd=decks(b.talieEvent),cd=decks(event.talieEvent);
 need(same(bd,cd),"Katalog talii eventowych zmienił się.");
 for(const field of ["posiadaneEvent","duplikatyEvent"])need(validFlags(b[field])&&validFlags(event[field]),"Nieprawidłowe flagi eventowe.");
 const keys=new Set();
 for(const k of br.keys())for(const d of bd)for(const card of d.karty){
  const key=k+"_"+d.id+"_"+card.nazwa;
  need(!keys.has(key),"Kolizja klucza karty.");keys.add(key);
  need(!flag(b.duplikatyEvent,key)||flag(b.posiadaneEvent,key),"Niespójny katalog duplikatów.");
 }
 need(Array.isArray(scan.cel_id)&&scan.cel_id.length>0&&scan.cel_id.every(k=>typeof k==="string"&&br.has(k))&&new Set(scan.cel_id).size===scan.cel_id.length&&Array.isArray(scan.gracze)&&scan.gracze.length===scan.cel_id.length&&scan.gracze.every(p=>record(p)&&id(p.id))&&same(sorted(scan.cel_id),sorted(scan.gracze.map(p=>String(p.id))))&&scan.pelny_gang===(scan.cel_id.length===br.size),"Niekompletny zestaw graczy.");
 const people=[];
 for(const p of scan.gracze){
  const k=String(p.id),old=br.get(k),cur=cr.get(k),t=time(p.czas_skanu);
  need(old.nazwa===p.nazwa&&old.kragEvent===cur.kragEvent&&run(p.runEvent)&&p.runEvent>=old.kragEvent&&p.runEvent_po===p.runEvent&&["auto","recznie"].includes(p.nick_tryb),"Niezgodny gracz lub krąg eventowy.");
  need(Number.isFinite(t)&&st<=t&&t<=end&&now-t<=AGE&&t-ct<=AGE,"Przeterminowany skan gracza.");
  need(p.kompletny===true&&p.kontrola_licznikaEvent==="zgodny"&&p.niepewne===0&&Number.isSafeInteger(p.licznikEvent)&&p.licznikEvent>=0&&p.licznikEvent<=63&&p.licznikEvent_po===p.licznikEvent&&p.odczytane===p.licznikEvent,"Niezgodny licznik.");
  album(p.album_przed,[p.runEvent,p.licznikEvent]);album(p.album_po,[p.runEvent,p.licznikEvent]);
  need(Array.isArray(p.talie)&&p.talie.length===7,"Niekompletne talie.");
  let count=0;const cards=[];
  for(let i=0;i<7;i++){
   const d=p.talie[i],e=bd[i];
   need(record(d)&&d.numer===e.numer&&String(d.talia_id)===e.id&&d.nazwa===e.nazwa&&d.typ==="event"&&Array.isArray(d.karty)&&d.karty.length===9,"Niezgodna talia eventowa.");
   for(let j=0;j<9;j++){
    const c=d.karty[j],name=e.karty[j].nazwa,key=k+"_"+e.id+"_"+name;
    need(record(c)&&c.nazwa===name&&["BRAK","POSIADA","DUPLIKAT"].includes(c.status),"Niezgodna karta eventowa.");
    const before=flag(b.posiadaneEvent,key),beforeDup=flag(b.duplikatyEvent,key),after=c.status!=="BRAK",afterDup=c.status==="DUPLIKAT";
    need(before===flag(event.posiadaneEvent,key)&&beforeDup===flag(event.duplikatyEvent,key),"Kolekcja zmieniła się od pobrania katalogu.");
    if(after)count++;
    if(before!==after||beforeDup!==afterDup)cards.push({key,talia:e.nazwa,karta:name,before,beforeDup,after,afterDup,requiresConfirmation:p.runEvent===old.kragEvent&&((before&&!after)||(beforeDup&&!afterDup))});
   }
   frames(d);
  }
  need(count===p.licznikEvent,"Licznik nie odpowiada kartom.");
  people.push({id:k,nazwa:p.nazwa,przed:old.kragEvent,run:p.runEvent,manual:p.nick_tryb==="recznie"||p.album_przed.tryb==="recznie"||p.album_po.tryb==="recznie",cards});
 }
 return people;
}
// Recalculate in the transaction; only UI selection and explicit loss confirmations
// are accepted from the caller, never arbitrary field updates.
export function selectEventImport(plan,selection){
 need(record(selection)&&Array.isArray(selection.ids)&&selection.ids.length>0&&new Set(selection.ids).size===selection.ids.length&&selection.ids.every(k=>typeof k==="string"&&plan.some(p=>p.id===k))&&Array.isArray(selection.confirmedLosses)&&new Set(selection.confirmedLosses).size===selection.confirmedLosses.length,"Nieprawidłowy wybór graczy.");
 const selected=plan.filter(p=>selection.ids.includes(p.id)),lossKeys=new Set(selected.flatMap(p=>p.cards.filter(c=>c.requiresConfirmation).map(c=>c.key)));
 need(selection.confirmedLosses.every(k=>typeof k==="string"&&lossKeys.has(k)),"Nieprawidłowe potwierdzenie utraty karty.");
 const changes=[],circles=[];let skipped=0;
 for(const p of selected){
  if(p.run>p.przed)circles.push({id:p.id,run:p.run});
  for(const c of p.cards){
   if(c.requiresConfirmation&&!selection.confirmedLosses.includes(c.key)){skipped++;continue;}
   if(c.before!==c.after)changes.push({pole:"posiadaneEvent",key:c.key,value:c.after});
   if(c.beforeDup!==c.afterDup)changes.push({pole:"duplikatyEvent",key:c.key,value:c.afterDup});
  }
 }
 return {changes,circles,skipped,total:changes.length+circles.length};
}
