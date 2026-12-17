import { useRef, useState } from "react";
import { drawReportGraphic, GRAPHIC_W, GRAPHIC_H, shortDamage } from "./reportGraphic";
const fmt = n => Number.isFinite(n) ? Math.round(n).toLocaleString("pl-PL") : "—";
const date = t => new Date(t).toLocaleDateString("pl-PL",{day:"2-digit",month:"2-digit"});
const periodText = (a,b) => date(a)+" – "+date(b);
const reasonText = {
  season:"Wybierz 7, 14 lub 30 dni, aby porównać dwa równe okresy.",
  history:"Za mało historii do porównania dwóch równych okresów.",
  samples:"Brak miarodajnych danych o rozwoju graczy w obu okresach.",
  "no-improvement":"Nikt z porównywalnymi danymi nie poprawił wyniku."
};

export function ProgressAward({ result, mode, days }) {
  const w=result.winner, val=(n,rate)=>mode==="azja"?"+"+fmt(n)+" LVL · "+rate.toLocaleString("pl-PL",{maximumFractionDigits:1})+"/dzień":fmt(n)+" obr./walkę";
  return <section className="fr-panel fr-progress">
    <h3 className="fr-good">↗ Największy progres</h3>
    {!!days && <p className="fr-note">Porównanie uwzględnia dostępne archiwum walk.</p>}
    {!w ? <p className="fr-note">{reasonText[result.reason]}</p> : <>
      <div className="fr-progress-lead"><strong>{w.name}</strong><b className="fr-good">+{fmt(w.change)}%</b></div>
      <p className="fr-note">{mode==="azja"?"Poprawa średniego tempa LVL":"Poprawa średnich obrażeń"} względem poprzednich {days} dni</p>
      <div className="fr-compare"><span>{periodText(w.observed?.start ?? w.start,w.observed?.mid ?? w.mid)} (poprzedni)</span><b>{val(w.before,w.beforeRate)}</b></div>
      <div className="fr-progress-bar" aria-hidden="true"><i style={{width:100*w.beforeRate/w.afterRate+"%"}}/></div>
      <div className="fr-compare"><span>{periodText(w.observed?.mid ?? w.mid,w.observed?.end ?? w.end)} (ostatni)</span><b className="fr-good">{val(w.after,w.afterRate)}</b></div>
      <div className="fr-progress-bar" aria-hidden="true"><i className="fr-good" style={{width:"100%"}}/></div>
      <p className="fr-note">Dwa równe okresy. {mode==="azja"?"Tylko pewne poziomy, min. 3 zapisy w każdym okresie i 10 LVL wcześniej. Procent porównuje tempo dzienne z rzeczywistych dat zapisów.":"Min. 3 zapisy obrażeń i pokrycie co najmniej połowy walk w każdym okresie."}</p>
    </>}
  </section>;
}

export function PlayerTrend({ points, mode, days }) {
  const az=mode==="azja";
  if(points.length<2)return <section className="fr-trend"><h4>Rozwój gracza</h4><p className="fr-note">Za mało zapisów do wykresu w wybranym okresie.</p></section>;
  const vals=points.map(p=>p.v);
  const lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max(1,(hi-lo)*.08);
  const min=Math.max(0,lo-pad),max=hi+pad;
  const first=points[0],last=points[points.length-1],span=last.t-first.t;
  const x=(p,i)=>48+(span?(p.t-first.t)/span:i/(points.length-1))*269;
  const y=v=>124-(v-min)/(max-min)*110;
  const color=az?"#e4c487":"#8abde1", label=az?fmt:shortDamage;
  const delta=last.v-first.v;
  const facts=az?[[fmt(first.v),"Początek"],[fmt(last.v),"Ostatni zapis"],[(delta>=0?"+":"")+fmt(delta),"Zmiana LVL"]]:
    [[shortDamage(vals.reduce((a,b)=>a+b,0)/vals.length),"Średnia"],[shortDamage(hi),"Rekord"],[String(points.length),"Zapisy walk"]];
  return <section className="fr-trend">
    <div className="fr-heading"><h4>Rozwój gracza</h4><span>{days?days+" dni":"cały sezon"}</span></div>
    <div className="fr-trend-facts">{facts.map(([v,l])=><div key={l}><b>{v}</b><small>{l}</small></div>)}</div>
    <svg viewBox="0 0 330 151" role="img" aria-label={(az?"Historia poziomów":"Obrażenia z kolejnych walk")+" "+periodText(first.t,last.t)}>
      {[0,1,2,3].map(i=>{const v=min+(max-min)*i/3;return <g key={i}><line x1="48" x2="317" y1={y(v)} y2={y(v)} stroke="#51483c" strokeDasharray="3 4"/><text x="43" y={y(v)+3} textAnchor="end" fill="#aaa59a" fontSize="9">{label(v)}</text></g>;})}
      <polyline fill="none" stroke={color} strokeLinejoin="round" strokeWidth="2.2" points={points.map((p,i)=>x(p,i)+","+y(p.v)).join(" ")}/>
      {points.length<=80&&points.map((p,i)=><circle key={p.idx} cx={x(p,i)} cy={y(p.v)} r="2.3" fill={color}><title>{date(p.t)}: {fmt(p.v)}</title></circle>)}
      <text x="48" y="142" fill="#aaa59a" fontSize="10">{date(first.t)}</text><text x="317" y="142" textAnchor="end" fill="#aaa59a" fontSize="10">{date(last.t)}</text>
    </svg>
    <p className="fr-note">{az?"Pewne poziomy zapisane przy walkach.":"Zapisane obrażenia na walkę. Brak zapisu nie jest zerem."} · {periodText(first.t,last.t)}{days ? " · także dostępne archiwum" : ""}</p>
  </section>;
}

export function ReportGraphic({ mode, period, medalists, median, winner }) {
  const dialog=useRef(null),canvas=useRef(null),generation=useRef(0);
  const [file,setFile]=useState(null),[canShare,setCanShare]=useState(false),[status,setStatus]=useState("");
  const close=()=>{generation.current++;setFile(null);setCanShare(false);};
  const open=()=>{
    const serial=++generation.current;
    setFile(null);setCanShare(false);setStatus("Przygotowywanie PNG…");
    dialog.current.showModal();
    try {
      const ctx=canvas.current.getContext("2d");
      if(!ctx)throw Error("canvas");
      drawReportGraphic(ctx,{mode,period,medalists,median,winner});
      canvas.current.toBlob(blob=>{
        if(serial!==generation.current)return;
        if(!blob){setStatus("Nie udało się wygenerować PNG.");return;}
        const next=new File([blob],"FAMILY-REPORT-"+mode+".png",{type:"image/png"});
        setFile(next);
        setStatus("1080 × 1350 px · gotowy do zapisania");
        try {setCanShare(Boolean(navigator.share&&navigator.canShare?.({files:[next]})));} catch {setCanShare(false);}
      },"image/png");
    } catch {setStatus("Nie udało się wygenerować PNG.");}
  };
  const save=()=>{
    if(!file)return;
    try {
      const url=URL.createObjectURL(file),a=document.createElement("a");
      a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setStatus("Plik PNG przekazany do pobrania.");
    } catch {setStatus("Nie udało się zapisać grafiki.");}
  };
  const share=async()=>{
    if(!file)return;
    try {await navigator.share({files:[file],title:"FAMILY REPORT"});setStatus("Udostępnianie zakończone.");}
    catch(e){if(e.name!=="AbortError")setStatus("Udostępnienie niedostępne — zapisz PNG.");}
  };
  return <>
    <button type="button" className="fr-copy fr-graphic-button" onClick={open}>▧ Generuj raport graficzny</button>
    <dialog ref={dialog} className="fr-graphic-dialog" aria-label="Raport graficzny FAMILY" onClose={close}>
      <div className="fr-heading"><h3>Raport graficzny FAMILY</h3><button type="button" className="fr-choice" aria-label="Zamknij podgląd" onClick={()=>dialog.current.close()}>✕</button></div>
      <canvas ref={canvas} width={GRAPHIC_W} height={GRAPHIC_H} role="img" aria-label="Podgląd raportu graficznego"/>
      <div className="fr-graphic-actions">
        {canShare&&<button type="button" className="fr-copy fr-graphic-button" onClick={share} disabled={!file}>Udostępnij</button>}
        <button type="button" className="fr-copy" onClick={save} disabled={!file}>Zapisz PNG</button>
      </div>
      <p className="fr-note" role="status">{status}</p>
    </dialog>
  </>;
}
