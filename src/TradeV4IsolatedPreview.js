import React,{useState,useRef} from 'react';
import ReactDOM from 'react-dom/client';
import TradeV4Preview from './TradeV4Preview';
import VersionGate from './VersionGate';
function Lab(){
 const [data,setData]=useState(null),[kind,setKind]=useState('złote'),[error,setError]=useState('');const seq=useRef(0);
 const load=async e=>{const token=++seq.current;setData(null);setError('');try{
 const f=e.target.files?.[0];if(!f)return;if(f.size>20_000_000)throw Error('Plik przekracza 20 MB.');
 const b=JSON.parse(await f.text()),m=b.main;if(token!==seq.current)return;
 if(b.wersja!=='2.0'||!m||!Array.isArray(m.talie)||m.talie.length!==15||!Array.isArray(m.czlonkowie)||m.czlonkowie.length<1||m.czlonkowie.length>20)throw Error('Oczekiwano pełnego backupu FAMILY 2.0 (15 talii, do 20 członków).');
 const str=x=>typeof x==='string'&&x.length>0&&x.length<=200;
 const id=x=>(typeof x==='number'&&Number.isSafeInteger(x))||str(x);
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 if(!obj(m.posiadane)||!obj(m.duplikaty))throw Error('Brak map kart.');
 if(m.czlonkowie.some(p=>!id(p.id)||!str(p.nazwa)||!Number.isInteger(p.krag??1)||(p.krag??1)<1||(p.krag??1)>5)||new Set(m.czlonkowie.map(p=>String(p.id))).size!==m.czlonkowie.length||new Set(m.czlonkowie.map(p=>p.nazwa)).size!==m.czlonkowie.length)throw Error('Niepoprawne identyfikatory członków.');
 if(m.talie.some(t=>!id(t.id)||!str(t.nazwa)||!Number.isInteger(t.numer)||t.numer<1||t.numer>15||!Array.isArray(t.karty)||t.karty.length!==9||t.karty.some(k=>!str(k.nazwa)||!['złota','diamentowa'].includes(k.typ))||new Set(t.karty.map(k=>k.nazwa)).size!==9||Object.entries(t).some(([k,v])=>/^nagroda_amunicja(?:_k[2-5])?$/.test(k)&&(!Number.isFinite(v)||v<0||v>1000000)))||new Set(m.talie.map(t=>String(t.id))).size!==15||new Set(m.talie.map(t=>t.nazwa)).size!==15||new Set(m.talie.map(t=>t.numer)).size!==15)throw Error('Niepoprawne talie lub nagrody.');
 const talie=m.talie.map(t=>({id:t.id,numer:t.numer,nazwa:t.nazwa,karty:t.karty.map(k=>({nazwa:k.nazwa,typ:k.typ})),...Object.fromEntries(Object.entries(t).filter(([k])=>/^nagroda_amunicja(?:_k[2-5])?$/.test(k)))})).sort((a,b)=>a.numer-b.numer);
 const czlonkowie=m.czlonkowie.map(p=>({id:p.id,nazwa:p.nazwa,krag:p.krag??1}));const posiadane={},duplikaty={};
 for(const p of czlonkowie)for(const t of talie)for(const c of t.karty){const k=p.id+'_'+t.id+'_'+c.nazwa;if(m.posiadane[k]===true)posiadane[k]=true;if(m.duplikaty[k]===true){if(!posiadane[k])throw Error('Duplikat bez posiadanej karty.');duplikaty[k]=true;}}
 setData({talie,czlonkowie,posiadane,duplikaty,activeExchange:!!m.aktywnaWymiana,date:typeof b.data==='string'?b.data:''});
 }catch(err){if(token===seq.current)setError(err.message||'Nie można odczytać pliku.');}};
 return <main style={{background:'#101117',color:'#eee',minHeight:'100vh',padding:12,fontFamily:'system-ui',boxSizing:'border-box',maxWidth:760,margin:'auto','--card':'#191a20','--text':'#eee','--muted':'#aaa','--border':'#444'}}><h1 style={{color:'#d4af37',fontSize:24}}>FAMILY · V4 PREVIEW</h1><p>Izolowane laboratorium. Backup czytany lokalnie w pamięci telefonu. Brak Firebase i publikowania. V1 bez sprawiedliwości.</p><label style={{display:'block',padding:12,border:'1px solid #80662f',borderRadius:8}}>Wczytaj pełny backup JSON<input type="file" accept=".json,application/json" onChange={load} style={{display:'block',maxWidth:'100%',marginTop:8}}/></label>{error&&<p role="alert" style={{color:'#f99'}}>{error}</p>}{data&&<><p>Backup: {data.date} · {data.czlonkowie.length} członków</p><div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:12}}>{['złote','diamentowe'].map(k=><button key={k} aria-pressed={kind===k} onClick={()=>setKind(k)} style={{minHeight:44,padding:'8px 16px',borderRadius:8,border:'1px solid #80662f',background:kind===k?'#d4af37':'#222',color:kind===k?'#111':'#eee'}}>{k==='złote'?'⭐ Złote':'💎 Diamentowe'}</button>)}<button onClick={()=>{seq.current++;setData(null);}} style={{minHeight:44}}>Wyczyść dane</button></div><TradeV4Preview key={kind} {...data} typWymiany={kind}/></>}</main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<VersionGate><Lab/></VersionGate>);
