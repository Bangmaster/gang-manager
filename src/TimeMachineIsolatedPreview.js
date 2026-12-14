// Isolated demo. Synthetic data only; no Firebase import and no production state.
import React from 'react';
import ReactDOM from 'react-dom/client';
import VersionGate from './VersionGate';
import HistoryExport from './HistoryExport';
const talie=Array.from({length:15},(_,i)=>({id:'t'+i,numer:i+1,nazwa:'Talia '+(i+1),nagroda_amunicja:500,karty:Array.from({length:9},(_,j)=>({nazwa:'Karta '+(j+1),typ:j===8?'diamentowa':'złota'}))}));
const main={talie,czlonkowie:[{id:'a',nazwa:'Gracz A',krag:2},{id:'b',nazwa:'Gracz B',krag:3}],posiadane:{'a_t0_Karta 1':true},duplikaty:{'a_t0_Karta 1':true},aktywnaWymiana:null,chat:'NOT_EXPORTED'};
const backups=[{id:'demo1',timestamp:Date.parse('2026-11-29T20:30:57Z'),powod:'przed_importem_skanu',main},{id:'demo2',timestamp:Date.parse('2026-11-29T21:46:51Z'),powod:'przed_importem_skanu',main:{...main,posiadane:{...main.posiadane,'b_t0_Karta 2':true}}}];
ReactDOM.createRoot(document.getElementById('root')).render(<VersionGate><main style={{maxWidth:620,margin:'auto',padding:12,boxSizing:'border-box',background:'#111117',color:'#eee',minHeight:'100vh',fontFamily:'system-ui','--text':'#eee'}}><h1 style={{fontSize:24,color:'#d4af37'}}>⏳ FAMILY TIME MACHINE</h1><p>PREVIEW — wyłącznie dane syntetyczne. Brak połączenia z Firebase.</p><HistoryExport backups={backups}/></main></VersionGate>);
