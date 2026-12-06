import React,{useState,useRef} from 'react';
import ReactDOM from 'react-dom/client';
import TradeV4Preview from './TradeV4Preview';
import VersionGate from './VersionGate';
import {CircleSelect,ExtraRewardFields} from './CircleControls';
import {snapshot,signals} from './v4Safety.mjs';
document.body.classList.add('fgm-v4-isolated');
function Lab(){
 const [data,setData]=useState(null),[kind,setKind]=useState('złote'),[error,setError]=useState('');const seq=useRef(0);
 const load=async e=>{const token=++seq.current;setData(null);setError('');try{
 const f=e.target.files?.[0];if(!f)return;if(f.size>20_000_000)throw Error('Plik przekracza 20 MB.');
 const b=JSON.parse(await f.text()),m=b.main;if(token!==seq.current)return;
 if(b.wersja!=='2.0'||!m)throw Error('Oczekiwano pełnego backupu FAMILY 2.0.');
 const snap=snapshot(m);const signal=signals(snap.czlonkowie,m.walki,null,b.data);
 setData({...snap,signal,activeExchange:!!m.aktywnaWymiana,date:typeof b.data==='string'?b.data:''});
 }catch(err){if(token===seq.current)setError(err.message||'Nie można odczytać pliku.');}};
 return <main style={{background:'#101117',color:'#eee',minHeight:'100vh',padding:12,fontFamily:'system-ui',boxSizing:'border-box',maxWidth:760,margin:'auto','--card':'#191a20','--text':'#eee','--muted':'#aaa','--border':'#444'}}><h1 style={{color:'#d4af37',fontSize:24}}>FAMILY · V4 PREVIEW</h1><p>Izolowane laboratorium 1.1. Backup czytany lokalnie w pamięci telefonu. Brak Firebase i publikowania. V1 bez sprawiedliwości.</p><label style={{display:'block',padding:12,border:'1px solid #80662f',borderRadius:8}}>Wczytaj pełny backup JSON<input type="file" accept=".json,application/json" onChange={load} style={{display:'block',maxWidth:'100%',marginTop:8}}/></label>{error&&<p role="alert" style={{color:'#f99'}}>{error}</p>}{data&&<><p>Backup: {data.date} · {data.czlonkowie.length} członków</p><div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:12}}>{['złote','diamentowe'].map(k=><button key={k} aria-pressed={kind===k} onClick={()=>setKind(k)} style={{minHeight:44,padding:'8px 16px',borderRadius:8,border:'1px solid #80662f',background:kind===k?'#d4af37':'#222',color:kind===k?'#111':'#eee'}}>{k==='złote'?'⭐ Złote':'💎 Diamentowe'}</button>)}<button onClick={()=>{seq.current++;setData(null);}} style={{minHeight:44}}>Wyczyść dane</button></div><details style={{border:'1px solid #80662f',padding:10,marginBottom:10}}><summary>Test lokalny K6+ (nie zmienia backupu)</summary>{data.czlonkowie.map(p=><label key={p.id} style={{display:'flex',justifyContent:'space-between',margin:5}}>{p.nazwa}<CircleSelect label={'Krąg '+p.nazwa} value={p.krag} onChange={n=>setData(d=>({...d,czlonkowie:d.czlonkowie.map(x=>x.id===p.id?{...x,krag:n}:x)}))} style={{minHeight:44}}/></label>)}{data.talie.map(t=><div key={t.id}><b>{t.nazwa}</b><ExtraRewardFields talia={t} onSave={(k,v)=>setData(d=>({...d,talie:d.talie.map(x=>{if(x.id!==t.id)return x;const y={...x};if(v==='')delete y[k];else y[k]=Number(v);return y;})}))}/></div>)}</details><TradeV4Preview key={kind} {...data} typWymiany={kind}/></>}</main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<VersionGate><Lab/></VersionGate>);
