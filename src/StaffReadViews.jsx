import React,{useState} from 'react';
import {normalizuj} from './DaneView';
// Shared presentation; legacy effects remain in App wrappers, secure views receive snapshots.
export function HistoriaWymianContent({historia,czlonkowie=[],aktywnaWymiana,archiwizuj,usunWpis,pokazLogi=false,LogiRozpiskiPanel,readOnly=false}) {
  return (
    <div>
      <div style={{background:"rgba(135,206,235,0.06)",border:"1px solid #87CEEB33",borderRadius:10,padding:14,marginBottom:14}}>
        <div style={{fontSize:14,fontWeight:"bold",color:"#87CEEB",marginBottom:6}}>📜 Historia wymian</div>
        <div style={{fontSize:11,color:"var(--muted)",marginBottom:10}}>{readOnly?"Archiwum poprzednich wymian – zabezpieczony odczyt.":"Archiwum poprzednich wymian. Synchronizowane przez Firebase — widoczne na wszystkich urządzeniach."}</div>
        {!readOnly&&(aktywnaWymiana?(
          <button onClick={archiwizuj} style={{padding:"8px 16px",background:"linear-gradient(135deg,#87CEEB,#4169E1)",border:"none",borderRadius:6,color:"#fff",cursor:"pointer",fontSize:12,fontWeight:"bold"}}>
            📥 Archiwizuj aktywną wymianę
          </button>
        ):(
          <div style={{fontSize:11,color:"#555"}}>Brak aktywnej wymiany do archiwizacji</div>
        ))}
      </div>

      {/* Ranking długu */}
      {historia.length>0&&(()=>{
        const licznik = Object.create(null);
        historia.forEach(w=>{(w.wymiany||[]).forEach(x=>{if(x.do)licznik[x.do]=(licznik[x.do]||0)+1;});});
        const lacznieRozdano = Object.values(licznik).reduce((s,v)=>s+v,0);
        const srednia = lacznieRozdano / Math.max(1, czlonkowie.length);
        const ranking = czlonkowie.map(c=>({
          nazwa: c.nazwa,
          dostala: licznik[c.nazwa]||0,
          dług: srednia - (licznik[c.nazwa]||0),
        })).sort((a,b)=>b.dług-a.dług);
        const maxDług = Math.max(...ranking.map(r=>Math.abs(r.dług)),0.1);
        return (
          <div style={{background:"rgba(0,0,0,0.25)",border:"1px solid var(--border)",borderRadius:10,padding:14,marginBottom:14}}>
            <div style={{fontSize:13,fontWeight:"bold",color:"var(--accent)",marginBottom:4}}>
              ⚖️ Sprawiedliwość wymian
            </div>
            <div style={{fontSize:11,color:"var(--muted)",marginBottom:10}}>
              Średnia: <strong style={{color:"var(--text)"}}>{srednia.toFixed(1)}</strong> kart/osoba z {historia.length} wymian.
              Dług = ile poniżej średniej — im wyższy tym bardziej pominięty. {readOnly&&"Licznik przydziałów z historii, nie dowód odbioru kart."}
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:4}}>
              {ranking.map((r,i)=>{
                const kolor = r.dług>1?"#f55":r.dług>0?"#fa0":r.dług<-1?"#0c6":"#87CEEB";
                const ikonka = r.dług>=1?"🔴":r.dług>0?"🟡":r.dług<=-1?"🟢":r.dług<0?"🟢":"⚪";
                const szerokoscPaska = Math.min(100, Math.abs(r.dług)/maxDług*100);
                return (
                  <div key={r.nazwa} style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:11,width:16,textAlign:"center"}}>{ikonka}</span>
                    <span style={{fontSize:12,color:"var(--text)",width:90,flexShrink:0}}>{r.nazwa}</span>
                    <span style={{fontSize:11,color:"var(--muted)",width:50,flexShrink:0,textAlign:"right"}}>{r.dostala} kart</span>
                    {/* Pasek długu */}
                    <div style={{flex:1,height:6,background:"var(--card-solid)",borderRadius:3,overflow:"hidden"}}>
                      <div style={{
                        height:"100%",
                        width:`${szerokoscPaska}%`,
                        background:kolor,
                        marginLeft: r.dług>=0?"0":"auto",
                        borderRadius:3,
                        transition:"width 0.3s",
                      }}/>
                    </div>
                    <span style={{
                      fontSize:11,fontWeight:"bold",color:kolor,
                      width:50,flexShrink:0,textAlign:"right",
                    }}>
                      {r.dług>0?"+":""}{r.dług.toFixed(1)}
                    </span>
                  </div>
                );
              })}
            </div>
            <div style={{fontSize:10,color:"#555",marginTop:8}}>
              🔴 Pominięty (dostał mniej niż średnia) · 🟡 Lekko pominięty · 🟢 Uprzywilejowany (dostał więcej) · ⚪ W normie
            </div>
          </div>
        );
      })()}

      {historia.length===0?(
        <div style={{textAlign:"center",padding:30,color:"#555",fontSize:12}}>Brak zapisanych wymian</div>
      ):historia.map(w=>(
        <div key={w.id} style={{marginBottom:8,padding:"10px 12px",background:"rgba(0,0,0,0.2)",border:"1px solid var(--border)",borderRadius:8}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
            <div>
              <span style={{fontSize:12,fontWeight:"bold",color:"var(--text)"}}>{new Date(w.data).toLocaleString("pl-PL")}</span>
              <span style={{fontSize:11,color:"var(--muted)",marginLeft:8}}>{w.typWymiany==="złote"?"⭐ Złote":"💎 Diamentowe"}</span>
            </div>
            {!readOnly&&<button onClick={()=>usunWpis(w.id)} style={{background:"none",border:"none",color:"#f5544466",cursor:"pointer",fontSize:12}}>✕</button>}
          </div>
          <div style={{fontSize:11,color:"#aaa",marginBottom:6}}>
            📤 {w.lacznieWymian} wymian • ✅ {w.potwierdzonychCount}/{w.lacznieWymian} potwierdziło
          </div>
          <div style={{display:"flex",flexWrap:"wrap",gap:3}}>
            {(w.wymiany||[]).map((x,i)=>(
              <span key={i} style={{
                fontSize:10,padding:"1px 6px",borderRadius:4,
                background:w.potwierdzone?.[x.od]?"rgba(0,200,100,0.1)":"var(--card)",
                border:w.potwierdzone?.[x.od]?"1px solid #0c633":"1px solid var(--border)",
                color:w.potwierdzone?.[x.od]?"#0c6":"#555",
              }}>{x.od}→{x.do}</span>
            ))}
          </div>
          {!readOnly&&pokazLogi&&Array.isArray(w.logiPotwierdzen)&&<LogiRozpiskiPanel logi={w.logiPotwierdzen}/>}
        </div>
      ))}
    </div>
  );
}

export function KalendarzEventowContent({eventy,onChange,readOnly=false}) {
  const dzis = new Date();
  const [rok, setRok] = useState(dzis.getFullYear());
  const [miesiac, setMiesiac] = useState(dzis.getMonth());
  const [wybranyDzien, setWybranyDzien] = useState(null);
  const [nowyEvent, setNowyEvent] = useState("");
  const [typEvent, setTypEvent] = useState("złote");


  const nazwyMiesiecy = ["Styczeń","Luty","Marzec","Kwiecień","Maj","Czerwiec","Lipiec","Sierpień","Wrzesień","Październik","Listopad","Grudzień"];
  const nazwyDni = ["Pn","Wt","Śr","Cz","Pt","Sb","Nd"];
  const pierwszyDzien = new Date(rok, miesiac, 1).getDay();
  const offsetPn = (pierwszyDzien === 0 ? 6 : pierwszyDzien - 1);
  const liczbaDni = new Date(rok, miesiac + 1, 0).getDate();
  const kluczDnia = (d) => `${rok}-${String(miesiac+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;

  const zapiszEventy = (nowe) => {
    if(!readOnly)onChange(nowe);
  };

  const dodajEvent = () => {
    if (!nowyEvent.trim() || !wybranyDzien) return;
    const klucz = kluczDnia(wybranyDzien);
    const aktualne = eventy[klucz] || [];
    const nowe = { ...eventy, [klucz]: [...aktualne, { tekst: nowyEvent.trim(), typ: typEvent, id: Date.now() }] };
    zapiszEventy(nowe);
    setNowyEvent("");
  };

  const usunEvent = (klucz, id) => {
    const nowe = { ...eventy };
    nowe[klucz] = (nowe[klucz] || []).filter(e => e.id !== id);
    if (!nowe[klucz].length) delete nowe[klucz];
    zapiszEventy(nowe);
  };

  const kolorTypu = { złote: "var(--accent)", diamentowe: "#87CEEB", "event6h_tak": "#0c6", "event6h_nie": "#f55", "karty2x": "#ff6dff", inne: "#fa0" };
  const ikonTypu = { złote: "⭐", diamentowe: "💎", "event6h_tak": "✅", "event6h_nie": "❌", "karty2x": "🃏", inne: "📌" };
  const labelTypu = { złote: "Złote", diamentowe: "Diamentowe", "event6h_tak": "Event 6H ✅", "event6h_nie": "Event 6H ❌", "karty2x": "Karty 2x", inne: "Inne" };

  const wybranyKlucz = wybranyDzien ? kluczDnia(wybranyDzien) : null;
  const eventyWybranego = wybranyKlucz ? (eventy[wybranyKlucz] || []) : [];
  const dzisiajKlucz = `${dzis.getFullYear()}-${String(dzis.getMonth()+1).padStart(2,"0")}-${String(dzis.getDate()).padStart(2,"0")}`;

  return (
    <div>
      <div style={{background:"rgba(100,150,255,0.06)",border:"1px solid #6496ff33",borderRadius:10,padding:12,marginBottom:14}}>
        <div style={{fontSize:14,fontWeight:"bold",color:"#6496ff",marginBottom:4}}>📅 Kalendarz eventów gangu</div>
        <div style={{fontSize:11,color:"var(--muted)"}}>{readOnly?"Zabezpieczony podgląd eventów. Zapisy niedostępne.":"Zapisuj złote/diamentowe dni wymiany i inne eventy. Widoczne dla wszystkich adminów w czasie rzeczywistym."}</div>
      </div>

      {/* Nawigacja miesiąca */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
        <button onClick={()=>{ if(miesiac===0){setMiesiac(11);setRok(r=>r-1);}else setMiesiac(m=>m-1); }} style={{padding:"6px 12px",background:"rgba(255,255,255,0.07)",border:"1px solid var(--border)",borderRadius:6,color:"#aaa",cursor:"pointer",fontSize:13}}>◀</button>
        <div style={{fontSize:15,fontWeight:"bold",color:"var(--accent)"}}>{nazwyMiesiecy[miesiac]} {rok}</div>
        <button onClick={()=>{ if(miesiac===11){setMiesiac(0);setRok(r=>r+1);}else setMiesiac(m=>m+1); }} style={{padding:"6px 12px",background:"rgba(255,255,255,0.07)",border:"1px solid var(--border)",borderRadius:6,color:"#aaa",cursor:"pointer",fontSize:13}}>▶</button>
      </div>

      {/* Siatka kalendarza */}
      <div style={{marginBottom:14}}>
        {/* Nagłówki dni */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2,marginBottom:4}}>
          {nazwyDni.map(d=>(
            <div key={d} style={{textAlign:"center",fontSize:11,color:"#555",padding:"4px 0"}}>{d}</div>
          ))}
        </div>
        {/* Dni */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:2}}>
          {/* Puste komórki przed pierwszym dniem */}
          {Array(offsetPn).fill(null).map((_,i)=>(
            <div key={`empty-${i}`}/>
          ))}
          {/* Dni miesiąca */}
          {Array(liczbaDni).fill(null).map((_,i)=>{
            const d = i+1;
            const klucz = kluczDnia(d);
            const dniEventy = eventy[klucz] || [];
            const jestDzis = klucz === dzisiajKlucz;
            const wybrany = wybranyDzien === d;
            return (
              <div key={d} onClick={()=>setWybranyDzien(wybrany?null:d)} style={{
                borderRadius:6,padding:"4px 2px",minHeight:44,cursor:"pointer",textAlign:"center",
                background:wybrany?"rgba(255,215,0,0.2)":jestDzis?"rgba(0,200,100,0.1)":"var(--card)",
                border:wybrany?"1px solid #ffd700":jestDzis?"1px solid #0c655":"1px solid #1a1a2e",
                transition:"all 0.1s",
              }}>
                <div style={{fontSize:12,fontWeight:jestDzis?"bold":"normal",color:jestDzis?"#0c6":wybrany?"var(--accent)":"#aaa",marginBottom:2}}>{d}</div>
                <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:1}}>
                  {dniEventy.slice(0,3).map(e=>(
                    <span key={e.id} style={{fontSize:8,color:kolorTypu[e.typ]||"#aaa"}}>{ikonTypu[e.typ]||"•"}</span>
                  ))}
                  {dniEventy.length>3&&<span style={{fontSize:8,color:"#555"}}>+{dniEventy.length-3}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Panel wybranego dnia */}
      {wybranyDzien&&(
        <div style={{background:"rgba(0,0,0,0.25)",border:"1px solid var(--border)",borderRadius:10,padding:14}}>
          <div style={{fontSize:13,fontWeight:"bold",color:"var(--accent)",marginBottom:10}}>
            📅 {wybranyDzien} {nazwyMiesiecy[miesiac]} {rok}
            {wybranyKlucz===dzisiajKlucz&&<span style={{marginLeft:8,fontSize:11,color:"#0c6"}}>• Dzisiaj</span>}
          </div>

          {/* Istniejące eventy */}
          {eventyWybranego.length===0?(
            <div style={{fontSize:12,color:"#555",marginBottom:10,textAlign:"center"}}>Brak eventów tego dnia</div>
          ):eventyWybranego.map(e=>(
            <div key={e.id} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 8px",marginBottom:4,background:"var(--card)",border:`1px solid ${kolorTypu[e.typ]||"#333"}33`,borderRadius:6}}>
              <span style={{fontSize:14}}>{ikonTypu[e.typ]||"📌"}</span>
              <span style={{flex:1,fontSize:12,color:"var(--text)"}}>{e.tekst}</span>
              <span style={{fontSize:10,padding:"1px 6px",borderRadius:4,background:`${kolorTypu[e.typ]||"#aaa"}22`,color:kolorTypu[e.typ]||"#aaa"}}>{labelTypu[e.typ]||e.typ}</span>
              {!readOnly&&<button onClick={()=>usunEvent(wybranyKlucz,e.id)} style={{background:"none",border:"none",color:"#f5544466",cursor:"pointer",fontSize:13}}>✕</button>}
            </div>
          ))}

          {/* Dodaj nowy event */}
          {!readOnly&&<div style={{marginTop:10,borderTop:"1px solid #1a1a2e",paddingTop:10}}>
            <div style={{fontSize:11,color:"#aaa",marginBottom:6}}>+ Dodaj event:</div>
            <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:6}}>
              {Object.entries(labelTypu).map(([typ,label])=>(
                <button key={typ} onClick={()=>setTypEvent(typ)} style={{
                  padding:"4px 10px",borderRadius:6,fontSize:11,cursor:"pointer",
                  background:typEvent===typ?`${kolorTypu[typ]}22`:"var(--card)",
                  border:typEvent===typ?`1px solid ${kolorTypu[typ]}`:"1px solid var(--border)",
                  color:typEvent===typ?kolorTypu[typ]:"var(--muted)",
                }}>{ikonTypu[typ]} {label}</button>
              ))}
            </div>
            <div style={{display:"flex",gap:6}}>
              <input value={nowyEvent} onChange={e=>setNowyEvent(e.target.value)}
                onKeyDown={e=>e.key==="Enter"&&dodajEvent()}
                placeholder="Opis eventu..." style={{
                  flex:1,padding:"8px 10px",background:"var(--card-solid)",border:"1px solid #333",
                  borderRadius:6,color:"#fff",fontSize:12,
                }}/>
              <button onClick={dodajEvent} style={{padding:"8px 14px",background:"linear-gradient(135deg,#b8860b,#ffd700)",border:"none",borderRadius:6,color:"#000",fontWeight:"bold",cursor:"pointer",fontSize:12}}>
                + Dodaj
              </button>
            </div>
          </div>}
        </div>
      )}

      {/* Nadchodzące eventy */}
      {(()=>{
        const nadchodzace=[];
        for(let d=0;d<30;d++){
          const dt=new Date(dzis);
          dt.setDate(dt.getDate()+d);
          const k=readOnly?`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}-${String(dt.getDate()).padStart(2,"0")}`:`d${dt.getFullYear()}_${String(dt.getMonth()+1).padStart(2,"0")}_${String(dt.getDate()).padStart(2,"0")}`;
          if(eventy[k]?.length){
            nadchodzace.push({data:dt,klucz:k,eventy:eventy[k],dzisiaj:k===dzisiajKlucz});
          }
        }
        if(!nadchodzace.length) return null;
        return (
          <div style={{marginTop:14,background:"rgba(0,0,0,0.2)",border:"1px solid var(--border)",borderRadius:10,padding:12}}>
            <div style={{fontSize:12,fontWeight:"bold",color:"#6496ff",marginBottom:8}}>📋 Nadchodzące eventy (30 dni)</div>
            {nadchodzace.map(({data,klucz,eventy:ev,dzisiaj})=>(
              <div key={klucz} style={{marginBottom:6,padding:"6px 8px",background:"var(--card)",borderRadius:6,borderLeft:`3px solid ${dzisiaj?"#0c6":"#6496ff"}`}}>
                <div style={{fontSize:11,color:dzisiaj?"#0c6":"#6496ff",fontWeight:"bold",marginBottom:3}}>
                  {dzisiaj?"🟢 Dzisiaj":"📅"} {data.getDate()} {nazwyMiesiecy[data.getMonth()]}
                </div>
                {ev.map(e=>(
                  <div key={e.id} style={{fontSize:11,color:"#aaa",display:"flex",alignItems:"center",gap:4}}>
                    <span>{ikonTypu[e.typ]}</span>
                    <span style={{color:kolorTypu[e.typ]||"#aaa"}}>[{labelTypu[e.typ]||e.typ}]</span>
                    <span>{e.tekst}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}

export function LogiLogowanContent({logi=[],isAdmin=false, zablokowane=[], onZablokuj, onOdblokuj, readOnly=false}) {
  const [filtrNick, setFiltrNick] = useState("");
  const [pokazTylkoNowe, setPokazTylkoNowe] = useState(false);



  const filtered = logi
    .filter(l => !filtrNick || normalizuj(l.nick||"").includes(normalizuj(filtrNick)))
    .filter(l => !pokazTylkoNowe || l.noweUrzadzenie);

  const formatCzas = (iso) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString("pl-PL");
    } catch { return iso; }
  };

  // Statystyki
  const noweUrzadzenia = logi.filter(l => l.noweUrzadzenie);
  const unikalne = [...new Set(logi.map(l=>l.nick))];

  return (
    <div>
      <div style={{background:"rgba(255,50,50,0.06)",border:"1px solid #f5544433",borderRadius:10,padding:14,marginBottom:14}}>
        <div style={{fontSize:14,fontWeight:"bold",color:"#f55",marginBottom:8}}>🔒 Logi logowań</div>
        {readOnly&&<p style={{fontSize:12,color:"#fa0"}}>Dane historyczne, niezweryfikowane. Nie stanowią dowodu tożsamości urządzenia.</p>}
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <div style={{background:"rgba(0,0,0,0.3)",borderRadius:8,padding:"8px 14px",flex:1}}>
            <div style={{fontSize:22,fontWeight:"bold",color:"var(--accent)"}}>{logi.length}</div>
            <div style={{fontSize:11,color:"var(--muted)"}}>logowań łącznie</div>
          </div>
          <div style={{background:"rgba(255,50,50,0.1)",border:"1px solid #f5544433",borderRadius:8,padding:"8px 14px",flex:1}}>
            <div style={{fontSize:22,fontWeight:"bold",color:"#f55"}}>{noweUrzadzenia.length}</div>
            <div style={{fontSize:11,color:"var(--muted)"}}>nowych urządzeń</div>
          </div>
          <div style={{background:"rgba(0,0,0,0.3)",borderRadius:8,padding:"8px 14px",flex:1}}>
            <div style={{fontSize:22,fontWeight:"bold",color:"#0c6"}}>{unikalne.length}</div>
            <div style={{fontSize:11,color:"var(--muted)"}}>unikalnych nicków</div>
          </div>
        </div>
      </div>

      {noweUrzadzenia.length>0&&(
        <div style={{background:"rgba(255,50,50,0.1)",border:"2px solid #f55",borderRadius:10,padding:12,marginBottom:14}}>
          <div style={{fontSize:13,fontWeight:"bold",color:"#f55",marginBottom:8}}>⚠️ Wykryto logowania z nowych urządzeń!</div>
          {noweUrzadzenia.slice(0,5).map((l,i)=>(
            <div key={i} style={{fontSize:12,color:"#fa0",padding:"3px 0",borderBottom:"1px solid #f5544422"}}>
              🔴 <strong>{l.nick}</strong> — nowe urządzenie {!readOnly&&`[${l.fp}]`} — {formatCzas(l.czas)}
            </div>
          ))}
        </div>
      )}

      {/* Filtry */}
      <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap"}}>
        <input value={filtrNick} onChange={e=>setFiltrNick(e.target.value)}
          placeholder="Szukaj nicku..."
          style={{flex:1,padding:"7px 10px",background:"var(--card-solid)",border:"1px solid #333",borderRadius:6,color:"#fff",fontSize:12}}/>
        <button onClick={()=>setPokazTylkoNowe(p=>!p)} style={{
          padding:"7px 12px",borderRadius:6,fontSize:12,cursor:"pointer",
          background:pokazTylkoNowe?"rgba(255,50,50,0.2)":"var(--card)",
          border:pokazTylkoNowe?"1px solid #f55":"1px solid #333",
          color:pokazTylkoNowe?"#f55":"var(--muted)",
        }}>⚠️ Tylko nowe urządzenia</button>
      </div>

      {/* Lista logów */}
      <div style={{maxHeight:400,overflowY:"auto"}}>
        {filtered.length===0?(
          <div style={{textAlign:"center",padding:20,color:"#555",fontSize:12}}>Brak logów</div>
        ):filtered.map((l,i)=>(
          <div key={i} style={{
            display:"flex",alignItems:"center",gap:8,padding:"8px 10px",marginBottom:3,
            background:l.noweUrzadzenie?"rgba(255,50,50,0.08)":"var(--card)",
            border:`1px solid ${l.noweUrzadzenie?"#f5544433":"#1a1a2e"}`,
            borderRadius:6,
          }}>
            <span style={{fontSize:14}}>
              {l.noweUrzadzenie?"🔴":l.typ==="wejscie"?"🟢":l.rola==="admin"?"👑":l.rola==="zastepca"?"⚔️":"👤"}
            </span>
            <div style={{flex:1}}>
              <div style={{fontSize:12,fontWeight:"bold",color:l.noweUrzadzenie?"#f55":"var(--text)"}}>
                {l.nick}
                {l.noweUrzadzenie&&<span style={{fontSize:10,color:"#f55",marginLeft:6,background:"rgba(255,50,50,0.15)",padding:"1px 5px",borderRadius:4}}>NOWE URZĄDZENIE!</span>}
                {l.typ==="wejscie"&&<span style={{fontSize:10,color:"#0c6",marginLeft:6,background:"rgba(0,200,100,0.1)",padding:"1px 5px",borderRadius:4}}>wejście</span>}
                {l.typ==="login"&&<span style={{fontSize:10,color:"var(--muted)",marginLeft:6,background:"var(--card)",padding:"1px 5px",borderRadius:4}}>logowanie</span>}
                {l.typ==="login_nowe_urzadzenie"&&<span style={{fontSize:10,color:"#f55",marginLeft:6,background:"rgba(255,50,50,0.1)",padding:"1px 5px",borderRadius:4}}>nowe urządzenie</span>}
                <span style={{fontSize:10,color:"#555",marginLeft:6}}>{l.rola}</span>
                {l.noweUrzadzenie&&isAdmin&&!readOnly&&(
                  <button
                    onClick={()=>onZablokuj(l.fp, l.nick)}
                    style={{fontSize:9,padding:"1px 6px",background:"rgba(255,50,50,0.15)",border:"1px solid #f5544455",borderRadius:3,color:"#f55",cursor:"pointer",marginLeft:4}}>
                    🚫 Zablokuj
                  </button>
                )}
              </div>
              <div style={{fontSize:10,color:"#555",display:"flex",gap:8}}>
                <span>🕐 {formatCzas(l.czas)}</span>
                {!readOnly&&<span>🔑 {l.fp}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Zablokowane urządzenia */}
      {(isAdmin||readOnly) && zablokowane.length > 0 && (
        <div style={{marginTop:16,background:"rgba(255,50,50,0.06)",border:"1px solid #f5544433",borderRadius:10,padding:14}}>
          <div style={{fontSize:13,fontWeight:"bold",color:"#f55",marginBottom:10}}>
            🚫 Zablokowane urządzenia ({zablokowane.length})
          </div>
          {zablokowane.map((z,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:8,padding:"6px 10px",background:"rgba(0,0,0,0.2)",borderRadius:6,marginBottom:4}}>
              <div style={{flex:1}}>
                <span style={{fontSize:12,color:"#f88",fontWeight:"bold"}}>{z.nick}</span>
                {!readOnly&&<span style={{fontSize:10,color:"#555",marginLeft:8}}>fp: {z.fp}</span>}
                {z.czas&&<span style={{fontSize:10,color:"#444",marginLeft:8}}>{new Date(z.czas).toLocaleDateString("pl-PL")}</span>}
              </div>
              {!readOnly&&<button onClick={()=>onOdblokuj(z.fp)}
                style={{fontSize:10,padding:"3px 8px",background:"rgba(0,200,100,0.1)",border:"1px solid #0c633",borderRadius:4,color:"#0c6",cursor:"pointer"}}>
                ✓ Odblokuj
              </button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
