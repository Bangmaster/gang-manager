import React,{useEffect,useMemo,useState} from 'react';
import GangiViewContent from '../GangiViewContent';
import {KalendarzEventowContent,LogiLogowanContent} from '../StaffReadViews';
import {RestrictedPanel,validateRestrictedPanel} from './RestrictedReadPanels';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const rev=x=>Number.isSafeInteger(x?.revision)&&x.revision>0;
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function validateGang(x,id){
 if(!exact(x,['index','season'])||!rev(x.index)||x.season?.revision!==x.index.revision||!Array.isArray(x.index.seasonIds)||!x.index.seasonIds.includes(x.season.id)||x.season.id!==(id??x.index.activeId)||(x.index.index!==null&&(!obj(x.index.index)||!Array.isArray(x.index.index.historia)||x.index.index.aktywny!==x.index.activeId))||(x.season.season!==null&&!obj(x.season.season?.gangi)))throw Error('projection-unavailable');
 return x;
}
function validate(section,x){
 if(['accounts','audit','notifications'].includes(section))return validateRestrictedPanel(section,x);
 if(section==='gangi')return validateGang(x);
 if(section==='calendar'&&exact(x,['calendar'])&&rev(x.calendar)&&(x.calendar.eventy===null||obj(x.calendar.eventy)))return x;
 if(section==='diagnostics'&&exact(x,['revision','diagnostics'])&&rev(x)&&(x.diagnostics===null||(x.diagnostics.provenance==='legacy-unverified'&&(!Object.hasOwn(x.diagnostics,'logi')||Array.isArray(x.diagnostics.logi))&&(!Object.hasOwn(x.diagnostics,'zablokowane')||Array.isArray(x.diagnostics.zablokowane)))))return x;
 if(section==='backups'&&exact(x,['index'])&&rev(x.index)&&Array.isArray(x.index.entries)&&x.index.entries.every(e=>typeof e.id==='string'&&typeof e.data==='string'&&typeof e.powod==='string'&&Array.isArray(e.sections)&&typeof e.protected==='boolean'))return x;
 throw Error('projection-unavailable');
}
function SecureGangi({snapshot,load}){
 const subscriptions=useMemo(()=>{
  const initial=snapshot;let first=true;
  const index=initial.index.index??{aktywny:initial.index.activeId,historia:[]};
  return {seasons:ok=>{ok(index);return ()=>{};},season:(id,archived,ok,fail)=>{
   const controller=new AbortController();let alive=true;
   const cached=first&&id===initial.season.id;first=false;
   Promise.resolve().then(()=>cached?initial:load(controller.signal,'gangi',id)).then(result=>{
    const v=validateGang(result,id);
    if(v.index.revision!==initial.index.revision)throw Error('stale-projection');
    if(alive){if(v.season.season===null)fail(Error('Brak zapisanych pomiarów.'));else ok(v.season.season.gangi);}
   }).catch(()=>{if(alive)fail(Error('Nie udało się bezpiecznie pobrać sezonu. Otwórz zakładkę ponownie.'));});
   return ()=>{alive=false;controller.abort();};
  }};
 },[snapshot,load]);
 return <GangiViewContent readOnly isAdmin={false} subscriptions={subscriptions}/>;
}
export default function SecureStaffPanel({section,user,load}){
 const permitted=user.rola==='admin'||(user.rola==='zastepca'&&!['backups','accounts','audit'].includes(section));
 const [data,setData]=useState(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!permitted)return;
  const controller=new AbortController();let alive=true;
  setData(null);setError(false);
  Promise.resolve().then(()=>load(controller.signal,section)).then(x=>{const safe=validate(section,x);if(alive)setData(safe);}).catch(()=>{if(alive){setData(null);setError(true);}});
  return ()=>{alive=false;controller.abort();};
 },[section,load,permitted,retry]);
 if(!permitted)return <p role="alert">Brak uprawnień.</p>;
 if(error)return <div role="alert">Nie udało się bezpiecznie pobrać danych. <button onClick={()=>setRetry(x=>x+1)}>Ponów odczyt</button></div>;
 if(!data)return <div role="status">Pobieranie zabezpieczonych danych…</div>;
 if(['accounts','audit','notifications'].includes(section))return <RestrictedPanel section={section} data={data}/>;
 if(section==='gangi')return <SecureGangi snapshot={data} load={load}/>;
 if(section==='calendar')return data.calendar.eventy===null?<p>Brak źródła kalendarza.</p>:<KalendarzEventowContent readOnly eventy={data.calendar.eventy}/>;
 if(section==='diagnostics')return data.diagnostics===null?<p>Brak źródła diagnostyki.</p>:<LogiLogowanContent readOnly logi={data.diagnostics.logi||[]} zablokowane={data.diagnostics.zablokowane||[]}/>;
 return <section><h2>Kopie zapasowe – katalog lidera</h2><p>Metadane kopii. Pobieranie zawartości, przywracanie i usuwanie jeszcze niedostępne.</p>
 {data.index.entries.length===0?<p>Brak zapisanych kopii.</p>:data.index.entries.map(e=><article key={e.id} style={{padding:10,border:'1px solid var(--border)',borderRadius:8,marginBottom:8,overflowWrap:'anywhere'}}><strong>{e.data}</strong><p>{e.powod}</p><p>{e.sections.join(', ')}</p>{e.protected&&<p>🔒 Kopia chroniona</p>}</article>)}</section>;
}
