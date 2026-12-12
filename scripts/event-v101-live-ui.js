const el=id=>document.getElementById(id);
let before=null,after=null,scan=null,report=null;
const generations={before:0,after:0,scan:0};
function status(id,msg,ok){const n=el(id);n.textContent=msg;n.className=ok?'ok':'bad'}
function clearResult(){report=null;el('details').replaceChildren();el('summary').disabled=true;el('result').textContent='Oczekuje na walidację.';el('result').className=''}
function update(){el('catalog').disabled=!before;el('validate').disabled=!(before&&after&&scan)}
async function load(id,file){
 const seq=++generations[id];if(id==='before')before=null;else if(id==='after')after=null;else scan=null;clearResult();update();
 if(!file){status(id+'-status','Nie wczytano.',false);return}
 try{
  if(file.size>(id==='scan'?16:64)*1024*1024)throw Error('Plik przekracza limit rozmiaru.');
  const raw=JSON.parse(await file.text());if(seq!==generations[id])return;
  if(id==='scan'){if(raw?.program!=='family-event-import'||raw?.wersja!=='1.0.1'||raw?.gotowy_do_importu!==true)throw Error('Nie jest to gotowy raport v101.');scan=raw;status('scan-status','Wczytano raport v101. Oczekuje na pełną walidację.',true)}
  else{const snap=readBackup(raw);if(id==='before')before=snap;else after=snap;status(id+'-status','Wczytano '+snap.catalog.czlonkowie.length+' graczy • 7×9 • epoka: '+(snap.catalog.eventEpoch==='legacy'?'legacy (brak pola w dokumencie)':'jawna')+' • '+new Date(snap.stamp).toLocaleString('pl-PL'),true)}
 }catch(e){if(seq===generations[id])status(id+'-status',e.message||'Nieprawidłowy plik.',false)}
 update();
}
for(const id of ['before','after','scan'])el(id).addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';void load(id,f)});
function download(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
el('catalog').addEventListener('click',()=>{if(!before)return;if(Date.now()-before.stamp>30*60000){status('before-status','Backup przeterminowany. Pobierz nowy.',false);return}download('katalog.json',before.catalog)});
el('validate').addEventListener('click',()=>{clearResult();try{
 const r=validateLive(before,after,scan);report={wersja:'1.0',test:'FAMILY EVENT v101 — offline',wynik:'PASS_WALIDACJA_FORMATU_I_ZGODNOSCI',gracze:r.people,talie:r.people*7,sloty:r.slots,reczne:r.manual,zmiany_bez_potwierdzen:r.selected.total,zmiany_po_potwierdzeniach:r.full.total,pominiete_utraty:r.selected.skipped,zmiany_kregow:r.full.circles.length,legacy:after.catalog.eventEpoch==='legacy',czas_skanu_s:Math.round((Date.parse(scan.data)-Date.parse(scan.data_start))/1000),uwaga:'Bez zapisu; OCR wymaga kontroli w grze; backupy nieatomowe.'};
 status('result','PASS walidacji • '+r.people+' graczy / '+r.slots+' kart • '+r.selected.total+' zmian pól bez potwierdzeń • '+r.selected.skipped+' utrat do sprawdzenia • '+r.full.circles.length+' zmian kręgu.',true);
 for(const p of r.plan){const d=document.createElement('details'),s=document.createElement('summary');s.textContent=p.nazwa+' • K'+p.przed+' → K'+p.run+' • '+p.cards.length+' kart ze zmianami'+(p.manual?' • ręczny odczyt':'');d.append(s);const ul=document.createElement('ul');for(const c of p.cards){const li=document.createElement('li');li.textContent=c.talia+' / '+c.karta+': '+(c.beforeDup?'duplikat':c.before?'posiada':'brak')+' → '+(c.afterDup?'duplikat':c.after?'posiada':'brak')+(c.requiresConfirmation?' — SPRAWDŹ UTRATĘ':'');ul.append(li)}d.append(ul);el('details').append(d)}el('summary').disabled=false;
 }catch(e){status('result','ODRZUCONO: '+e.message,false)}});
el('summary').addEventListener('click',()=>{if(report)download('FAMILY-v101-podsumowanie.json',report)});
el('reset').addEventListener('click',()=>{for(const id of ['before','after','scan']){generations[id]++;el(id).value='';status(id+'-status','Nie wczytano.',false)}before=after=scan=null;clearResult();update()});
update();
