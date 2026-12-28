import React,{useState} from 'react';
import {exportHistory,exportFilename,MAX_EXPORT} from './timeMachine.mjs';
const date=b=>Number.isFinite(b.timestamp)?new Date(b.timestamp).toLocaleString('pl-PL'):String(b.data||'Nieznana data');
const button={minHeight:44,borderRadius:7,border:'1px solid var(--family-line,#80662f)',background:'var(--family-surface,#302719)',color:'var(--family-tone,#f0d48a)',padding:'8px 12px',fontWeight:'bold',cursor:'pointer',maxWidth:'100%'};
export default function HistoryExport({backups}){
 const [chosen,setChosen]=useState([]),[status,setStatus]=useState(''),[error,setError]=useState('');
 const available=backups.filter(b=>b.main&&typeof b.id==='string'&&Number.isFinite(b.timestamp));
 const ids=chosen.filter(id=>available.some(b=>b.id===id));
 const toggle=id=>{setChosen(prev=>prev.includes(id)?prev.filter(x=>x!==id):prev.length<MAX_EXPORT?[...prev,id]:prev);setStatus('');setError('');};
 const download=()=>{setStatus('');setError('');let url;try{
 const doc=exportHistory(available,ids);const blob=new Blob([JSON.stringify(doc)],{type:'application/json'});url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=exportFilename(doc);document.body.appendChild(a);try{a.click();}finally{a.remove();}setStatus('Rozpoczęto pobieranie '+doc.snapshots.length+' kopii. Sprawdź pobrane pliki.');
 }catch(e){setError(e.message||'Nie udało się utworzyć eksportu.');}finally{if(url)setTimeout(()=>URL.revokeObjectURL(url),2000);}};
 return <details style={{border:'1px solid var(--family-line,#80662f)',borderRadius:9,padding:10,margin:'12px 0',background:'rgba(184,134,11,.06)',minWidth:0}}>
 <summary style={{color:'#e4c473',fontWeight:'bold',cursor:'pointer',minHeight:28}}>⏳ TIME MACHINE — eksport do analizy</summary>
 <p style={{fontSize:12,color:'var(--text,#eee)'}}>Wybierz historyczne kopie. Pobieranie nie przywraca, nie zapisuje i nie usuwa danych. Plik zawiera nicki, karty, kręgi, nagrody i ewentualną aktywną rozpiskę. Udostępniaj tylko zaufanym osobom.</p>
 <p style={{fontSize:11,color:'var(--family-muted,#c5bdac)'}}>Kopie sprzed importu nie muszą odpowiadać momentowi przed wymianą. Nie eksportujemy EVENT, czatu, PIN-ów, logów ani identyfikatorów urządzeń.</p>
 {available.length===0?<p>Brak kopii z danymi kolekcji.</p>:<div style={{maxHeight:330,overflowY:'auto',display:'grid',gap:5}}>{available.map(b=><label key={b.id} style={{display:'flex',gap:9,alignItems:'center',padding:8,minHeight:44,boxSizing:'border-box',border:'1px solid #80662f55',borderRadius:6,cursor:'pointer',overflowWrap:'anywhere'}}><input type="checkbox" checked={ids.includes(b.id)} disabled={!ids.includes(b.id)&&ids.length>=MAX_EXPORT} onChange={()=>toggle(b.id)} style={{width:20,height:20,flexShrink:0,accentColor:'#d4af37'}}/><span style={{minWidth:0}}>{date(b)}<small style={{display:'block',color:'var(--family-muted,#c5bdac)'}}>{b.powod==='przed_importem_skanu'?'Przed importem skanera':b.powod||'Nieznany rodzaj kopii'}</small></span></label>)}</div>}
 <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:10}}><button type="button" disabled={!ids.length} onClick={download} style={{...button,opacity:ids.length?1:.5}}>📥 Pobierz wybrane ({ids.length})</button><button type="button" onClick={()=>{setChosen([]);setError('');setStatus('');}} style={button}>Wyczyść wybór</button></div>
 {error&&<p role="alert" style={{color:'#ff9999',overflowWrap:'anywhere'}}>{error}</p>}{status&&<p role="status" style={{color:'#a9e3ac'}}>{status}</p>}</details>;
}
