import React,{useState} from 'react';
import {createPortal} from 'react-dom';
import {CircleSelect} from './CircleControls';
import {seasonReward as pobierzNagrode,unknownReward} from './circleRewards.mjs';
import './gameMirror.css';
// Shared existing DANE view. No Firebase, API, storage or startup side effects.
export function normalizuj(s) {
  return (s||"").toLowerCase()
    .replace(/ą/g,"a").replace(/ć/g,"c").replace(/ę/g,"e")
    .replace(/ł/g,"l").replace(/ń/g,"n").replace(/ó/g,"o")
    .replace(/ś/g,"s").replace(/ź/g,"z").replace(/ż/g,"z");
}

export const TRUDNE_NUMERY = [10, 11, 12, 14, 15];

export function DaneView({talie,czlonkowie,czlonkowieOryg,typWymiany,posiadane,duplikaty,zapiszKarte,zalogowany,zapiszStrukture,readOnly=false,selfLegacyId}) {
  const isAdmin = zalogowany.rola==="admin"||zalogowany.rola==="zastepca";
  const swojaOsoba = czlonkowie.find(c=>selfLegacyId===undefined?normalizuj(c.nazwa)===normalizuj(zalogowany.login):c.id===selfLegacyId);
  const startIdx = swojaOsoba && !isAdmin ? czlonkowie.indexOf(swojaOsoba) : 0;
  const [wybranaOsoba,setWybranaOsoba]=useState(startIdx);
  const [filtrTyp,setFiltrTyp]=useState("wszystkie"); // wszystkie / złote / diamentowe
  const [tooltip,setTooltip]=useState(null);
  const [pokazProfil,setPokazProfil]=useState(null);

  const toggleKarta=(osobaId,taliaId,kartaNazwa,tryb)=>{
    const key=`${osobaId}_${taliaId}_${kartaNazwa}`;
    if(tryb==="posiadane"){
      if(posiadane[key]){
        zapiszKarte("posiadane", key, null);
        if(duplikaty[key]) zapiszKarte("duplikaty", key, null);
      } else {
        zapiszKarte("posiadane", key, true);
      }
    } else {
      if(duplikaty[key]) zapiszKarte("duplikaty", key, null);
      else zapiszKarte("duplikaty", key, true);
    }
  };

  const osoba=czlonkowie[wybranaOsoba];
  const mozeEdytowac = isAdmin&&!readOnly;

  return (
    <div className={`gm-view ${mozeEdytowac?"gm-editable":"gm-readonly"}`}>
      {/* Filtry typów */}
      <div className="gm-filters">
        {[
          {id:"wszystkie",label:"🃏 Wszystkie"},
          {id:"złote",label:"⭐ Złote"},
          {id:"diamentowe",label:"💎 Diamentowe"},
        ].map(f=>(
          <button key={f.id} aria-pressed={filtrTyp===f.id} onClick={()=>setFiltrTyp(f.id)} style={{
            padding:"5px 12px",borderRadius:6,cursor:"pointer",fontSize:12,
            background:filtrTyp===f.id?"rgba(255,215,0,0.15)":"var(--card)",
            border:filtrTyp===f.id?"1px solid #ffd700":"1px solid var(--border)",
            color:filtrTyp===f.id?"var(--accent)":"var(--muted)",
          }}>{f.label}</button>
        ))}
        {!mozeEdytowac && <span style={{fontSize:11,color:"#555",alignSelf:"center",marginLeft:4}}>🔒 tylko podgląd</span>}
      </div>

      {/* Lista członków */}
      <div className="gm-members">
        {czlonkowie.map((c,i)=>{
          const swoja = swojaOsoba && c.id===swojaOsoba.id;
          return (
            <button key={c.id} aria-pressed={wybranaOsoba===i}
            onClick={()=>setWybranaOsoba(i)}
            onDoubleClick={()=>setPokazProfil(c.id)}
            title="Kliknij 2x żeby zobaczyć profil"
            style={{
              padding:"5px 10px",borderRadius:6,cursor:"pointer",fontSize:12,
              background:wybranaOsoba===i?"linear-gradient(135deg,#b8860b,#ffd700)":swoja?"rgba(0,200,100,0.15)":"rgba(255,255,255,0.07)",
              border:wybranaOsoba===i?"none":swoja?"1px solid #0c655":"1px solid var(--border)",
              color:wybranaOsoba===i?"#000":swoja?"#0c6":"#aaa",fontWeight:wybranaOsoba===i?"bold":"normal",
            }}>{swoja?"⭐ ":""}{c.nazwa}</button>
          );
        })}
      </div>

      {osoba&&(
        <div className="gm-person">
          <div style={{fontSize:15,fontWeight:"bold",color:"var(--accent)",marginBottom:8,display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
            <span className="gm-person-name"><span aria-hidden="true" className="gm-family-mark">F</span> {osoba.nazwa}</span>
            {!mozeEdytowac && <span style={{fontSize:11,color:"#f55",fontWeight:"normal"}}>🔒 tylko podgląd</span>}
          </div>
          <OsiagnieciaWidget talie={talie} czlonkowie={czlonkowie} posiadane={posiadane} duplikaty={duplikaty} zalogowany={zalogowany} selfLegacyId={selfLegacyId}/>
          <div className="gm-decks">
          {talie.map(talia=>{
            // Filtruj karty wg wybranego typu
            const kartyAll = talia.karty.filter(k=>
              filtrTyp==="wszystkie" ? true :
              filtrTyp==="złote" ? k.typ==="złota" : k.typ==="diamentowa"
            );
            if(!kartyAll.length) return null;

            const posC = kartyAll.filter(k=>posiadane[`${osoba.id}_${talia.id}_${k.nazwa}`]).length;
            const dupC = kartyAll.filter(k=>duplikaty[`${osoba.id}_${talia.id}_${k.nazwa}`]).length;
            const brak = kartyAll.length - posC;
            const trudna = TRUDNE_NUMERY.includes(talia.numer);

            const renderKarty=(karty)=>(
              <div className="gm-cards">
                {karty.map(karta=>{
                  const key=`${osoba.id}_${talia.id}_${karta.nazwa}`;
                  const ma=Boolean(posiadane[key]); const dup=Boolean(duplikaty[key]);
                  const diamond=karta.typ==="diamentowa";
                  const dawcy=ma?[]:czlonkowie.filter(c=>c.id!==osoba.id&&duplikaty[`${c.id}_${talia.id}_${karta.nazwa}`]).map(c=>c.nazwa);
                  return (
                    <div key={karta.nazwa} className={`gm-card ${diamond?"gm-diamond":"gm-gold"} ${ma?"gm-owned":"gm-missing"} ${dawcy.length?"gm-available":""}`}>
                      <button type="button" className="gm-ownership" aria-label={`Karta ${karta.nazwa}`} aria-describedby={ma&&dup?`gm-dup-${encodeURIComponent(key)}`:undefined} aria-pressed={ma} aria-disabled={!mozeEdytowac}
                        title={dawcy.length?`Dawcy: ${dawcy.join(", ")}`:undefined}
                        onClick={mozeEdytowac?()=>{
                          toggleKarta(osoba.id,talia.id,karta.nazwa,"posiadane");
                          setTooltip(null);
                          if(navigator.vibrate) navigator.vibrate(30);
                        }:undefined}
                        onMouseEnter={e=>{if(!ma)setTooltip({kartaNazwa:karta.nazwa,dawcy,x:e.clientX,y:e.clientY});}}
                        onMouseMove={e=>{if(!ma)setTooltip(p=>p?{...p,x:e.clientX,y:e.clientY}:null);}}
                        onMouseLeave={()=>setTooltip(null)}>
                        <span className="gm-card-type" aria-hidden="true"><span>{diamond?"💎":"★"}</span><span id={ma&&dup?`gm-dup-${encodeURIComponent(key)}`:undefined} className={ma&&dup?"gm-card-state gm-dup-mark":"gm-card-state"}>{ma&&dup?"✓ DUP":ma?"✓":"×"}</span></span>
                        <span className="gm-card-name">{karta.nazwa}</span>
                        <span className="gm-card-detail">
                          {!ma?<span className="gm-card-status">{dawcy.length>0?"Dostępna":"Brak"}</span>:(!mozeEdytowac&&dup)?<span className="gm-card-status gm-dup-label">✓ DUP</span>:<span className="gm-ornament" aria-hidden="true">◆</span>}
                        </span>
                      </button>
                      {mozeEdytowac&&<button type="button" className="gm-dup" aria-label={`Duplikat ${karta.nazwa}`} aria-pressed={dup} disabled={!ma}
                        onClick={()=>toggleKarta(osoba.id,talia.id,karta.nazwa,"duplikat")}>
                        {dup?"✓ DUP":ma?"+ DUP":"◆"}
                      </button>}
                    </div>
                  );
                })}
              </div>
            );

            // Kolor ramki: zamknięta=zielona, blisko=pomarańczowa, reszta=kolor motywu
            const taliaAkcentKolor = brak===0?"#0c6":brak<=2?"#fa0":"var(--accent)";
            const taliaBgGrad = brak===0
              ? "linear-gradient(135deg,rgba(0,200,100,0.08) 0%,transparent 60%)"
              : brak<=2
              ? "linear-gradient(135deg,rgba(255,165,0,0.07) 0%,transparent 60%)"
              : "linear-gradient(135deg,var(--card) 0%,transparent 70%)";

            return (
              <div key={talia.id} className="gang-talia-card gm-deck" style={{
                marginBottom:0,borderRadius:10,padding:8,
                background:taliaBgGrad,
                border:`1px solid ${brak===0?"#0c655":brak<=2?"#fa040":"var(--border)"}`,
                borderTop:`2px solid ${taliaAkcentKolor}`,
                boxShadow:"0 2px 6px rgba(0,0,0,0.25)",
                position:"relative",overflow:"hidden",
              }}>
              <div style={{
                position:"absolute",top:0,left:0,right:0,height:1,
                background:`linear-gradient(90deg,transparent,${taliaAkcentKolor}88,transparent)`,
                pointerEvents:"none",
              }}/>
                {/* Nagłówek talii */}
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6,flexWrap:"wrap",gap:4}}>
                  <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
                    <span style={{fontSize:10,background:trudna?"rgba(255,50,50,0.18)":"rgba(255,215,0,0.1)",border:`1px solid ${trudna?"#f55":"#b8860b"}`,borderRadius:4,padding:"1px 5px",color:trudna?"#f55":"#b8860b"}}>#{talia.numer}</span>
                    <span className="gm-deck-name" style={{fontWeight:"bold",fontSize:13}}>{talia.nazwa}</span>
                    <span style={{fontSize:11,color:"var(--muted)"}}>🎯{talia.nagroda_amunicja?.toLocaleString()}</span>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                    <div style={{fontSize:12}}>
                      <span style={{color:brak===0?"#0c6":"var(--accent)"}}>{posC}/{kartyAll.length}</span>
                      {dupC>0&&<span style={{color:"#87CEEB",marginLeft:6}}>+{dupC}dup</span>}
                      {brak===0&&<span style={{color:"#0c6",marginLeft:8}}>✓</span>}
                      {brak>0&&brak<=2&&<span style={{color:"#fa0",marginLeft:8}}>⚡{brak} brak</span>}
                    </div>
                    {mozeEdytowac&&(
                      <div style={{display:"flex",gap:4}}>
                        <button className="gm-deck-action" onClick={()=>{
                          if(!window.confirm(`Oznaczyć WSZYSTKIE karty talii "${talia.nazwa}" jako posiadane + duplikaty?`)) return;
                          talia.karty.forEach(k=>{
                            const key=`${osoba.id}_${talia.id}_${k.nazwa}`;
                            if(!posiadane[key]) zapiszKarte("posiadane", key, true);
                            if(!duplikaty[key]) zapiszKarte("duplikaty", key, true);
                          });
                        }} style={{
                          padding:"2px 8px",fontSize:10,borderRadius:5,cursor:"pointer",
                          background:"rgba(0,200,100,0.12)",border:"1px solid #0c644",
                          color:"#0c6",whiteSpace:"nowrap",
                        }}>⚡ Uzupełnij</button>
                        <button className="gm-deck-action" onClick={()=>{
                          if(!window.confirm(`Usunąć WSZYSTKIE karty talii "${talia.nazwa}"?`)) return;
                          talia.karty.forEach(k=>{
                            const key=`${osoba.id}_${talia.id}_${k.nazwa}`;
                            if(posiadane[key]) zapiszKarte("posiadane", key, null);
                            if(duplikaty[key]) zapiszKarte("duplikaty", key, null);
                          });
                        }} style={{
                          padding:"2px 8px",fontSize:10,borderRadius:5,cursor:"pointer",
                          background:"rgba(255,50,50,0.1)",border:"1px solid #f5544433",
                          color:"#f55",whiteSpace:"nowrap",
                        }}>🗑 Usuń</button>
                      </div>
                    )}
                  </div>
                </div>
                <div style={{height:3,background:"var(--card-solid)",borderRadius:2,marginBottom:8}}>
                  <div style={{height:"100%",width:`${kartyAll.length?(posC/kartyAll.length)*100:0}%`,background:brak===0?"#0c6":"linear-gradient(90deg,#b8860b,#ffd700)",borderRadius:2}}/>
                </div>

                {renderKarty(kartyAll)}
              </div>
            );
          })}
          </div>
        </div>
      )}
      {/* Modal profilu gracza */}
      {pokazProfil&&(()=>{
        const os=czlonkowie.find(c=>c.id===pokazProfil);
        if(!os) return null;
        const zamkniete=talie.filter(t=>t.karty.length>0&&t.karty.every(k=>posiadane[`${os.id}_${t.id}_${k.nazwa}`]));
        const totalKarty=talie.reduce((s,t)=>s+t.karty.length,0);
        const posKarty=talie.reduce((s,t)=>s+t.karty.filter(k=>posiadane[`${os.id}_${t.id}_${k.nazwa}`]).length,0);
        const dupCount=talie.reduce((s,t)=>s+t.karty.filter(k=>duplikaty[`${os.id}_${t.id}_${k.nazwa}`]).length,0);
        const ammo=zamkniete.reduce((s,t)=>s+pobierzNagrode(t,os.krag||1,typWymiany==="event"),0);
        const pct=totalKarty?Math.round((posKarty/totalKarty)*100):0;
        const krag=os.krag||1;
        return (
          <div onClick={()=>setPokazProfil(null)} style={{
            position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",zIndex:9998,
            display:"flex",alignItems:"center",justifyContent:"center",padding:16,backdropFilter:"blur(4px)",
          }}>
            <div onClick={e=>e.stopPropagation()} style={{
              background:"linear-gradient(160deg,#0a0518,#150a2e)",
              border:"1px solid rgba(184,134,11,0.5)",borderRadius:16,padding:24,
              width:"100%",maxWidth:360,
              boxShadow:"0 0 60px rgba(184,134,11,0.2)",
              animation:"bounceIn 0.3s ease",
            }}>
              {/* Nagłówek */}
              <div style={{textAlign:"center",marginBottom:20}}>
                <div style={{
                  width:64,height:64,borderRadius:"50%",margin:"0 auto 10px",
                  background:"linear-gradient(135deg,#b8860b,#ffd700)",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontSize:28,fontWeight:"bold",color:"#000",
                  boxShadow:"0 0 20px rgba(255,215,0,0.4)",
                }}>
                  {os.nazwa[0]?.toUpperCase()}
                </div>
                <div style={{fontSize:20,fontWeight:"bold",color:"var(--accent)",letterSpacing:1}}>{os.nazwa}</div>
                {mozeEdytowac && zapiszStrukture ? (
                  <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:6,marginTop:6}}>
                    <span style={{fontSize:11,color:"#da70d6"}}>{typWymiany==="event"?"🎉 Krąg eventu:":"💜 Krąg:"}</span>
                    <CircleSelect value={krag} label={"Krąg profilu "+os.nazwa} prefix={typWymiany==="event"?"🎉":""} onChange={k=>zapiszStrukture("czlonkowie",(czlonkowieOryg||czlonkowie).map(c=>c.id===os.id?(typWymiany==="event"?{...c,kragEvent:k}:{...c,krag:k}):c))} style={{minHeight:44,background:"var(--card-solid)",color:"#da70d6",border:"1px solid #80662f"}}/>
                  </div>
                ) : (
                  krag>1&&<div style={{fontSize:11,color:"#da70d6",marginTop:2}}>💜 Krąg {krag}</div>
                )}
              </div>

              {/* Pasek postępu */}
              <div style={{marginBottom:16}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"var(--muted)",marginBottom:4}}>
                  <span>Postęp kolekcji</span>
                  <span style={{color:"var(--accent)",fontWeight:"bold"}}>{pct}%</span>
                </div>
                <div style={{height:8,background:"var(--card-solid)",borderRadius:4,overflow:"hidden"}}>
                  <div style={{
                    height:"100%",width:`${pct}%`,borderRadius:4,
                    background:"linear-gradient(90deg,#b8860b,#ffd700)",
                    transition:"width 1s ease",
                  }}/>
                </div>
              </div>

              {/* Statystyki */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:16}}>
                {[
                  {label:"Kart zebranych",val:`${posKarty}/${totalKarty}`,color:"var(--accent)"},
                  {label:"Talie zamknięte",val:`${zamkniete.length}/${talie.length}`,color:"#0c6"},
                  {label:"Duplikaty",val:dupCount,color:"#87CEEB"},
                  {label:zamkniete.some(t=>unknownReward(t,krag,typWymiany==="event"))?"AMMO znane (niepełne)":"Amunicja zdobyta",val:ammo.toLocaleString()+" 💰",color:"#fa0"},
                ].map(s=>(
                  <div key={s.label} style={{background:"rgba(0,0,0,0.3)",borderRadius:8,padding:"10px 12px",textAlign:"center"}}>
                    <div style={{fontSize:16,fontWeight:"bold",color:s.color}}>{s.val}</div>
                    <div style={{fontSize:10,color:"#555",marginTop:2}}>{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Osiągnięcia */}
              <div style={{marginBottom:16}}>
                <div style={{fontSize:11,color:"var(--muted)",marginBottom:6}}>🏆 Osiągnięcia:</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:4}}>
                  {zamkniete.length>=10&&<span style={{fontSize:10,padding:"2px 8px",background:"rgba(255,215,0,0.15)",border:"1px solid #b8860b55",borderRadius:10,color:"var(--accent)"}}>👑 Mega Kolekcjoner</span>}
                  {zamkniete.length>=5&&<span style={{fontSize:10,padding:"2px 8px",background:"rgba(255,215,0,0.1)",border:"1px solid #b8860b33",borderRadius:10,color:"var(--accent)"}}>🏆 Kolekcjoner</span>}
                  {dupCount>=10&&<span style={{fontSize:10,padding:"2px 8px",background:"rgba(135,206,235,0.1)",border:"1px solid #87CEEB33",borderRadius:10,color:"#87CEEB"}}>📦 Magazynier</span>}
                  {pct>=90&&<span style={{fontSize:10,padding:"2px 8px",background:"rgba(0,200,100,0.1)",border:"1px solid #0c633",borderRadius:10,color:"#0c6"}}>💎 Perfekcjonista</span>}
                  {zamkniete.length===0&&posKarty===0&&<span style={{fontSize:10,padding:"2px 8px",background:"rgba(255,50,50,0.1)",border:"1px solid #f5544433",borderRadius:10,color:"#f55"}}>🐣 Nowicjusz</span>}
                </div>
              </div>

              <button onClick={()=>setPokazProfil(null)} style={{
                width:"100%",padding:10,background:"rgba(255,215,0,0.1)",
                border:"1px solid #b8860b55",borderRadius:8,color:"var(--accent)",
                cursor:"pointer",fontSize:12,
              }}>Zamknij</button>
            </div>
          </div>
        );
      })()}

      {tooltip && createPortal(
        <div style={{
          position:"fixed",
          left:Math.min(tooltip.x+14, window.innerWidth-220),
          top:Math.min(tooltip.y+14, window.innerHeight-150),
          zIndex:2147483647,
          pointerEvents:"none",
          background:"#0a0518",
          border:"1px solid #ffd700",
          borderRadius:8,
          padding:"8px 12px",
          boxShadow:"0 4px 20px rgba(0,0,0,0.9)",
          minWidth:150,
          maxWidth:210,
          fontFamily:"Georgia,serif",
        }}>
          <div style={{fontSize:11,color:"var(--accent)",fontWeight:"bold",marginBottom:3}}>💎 Kto ma duplikat:</div>
          <div style={{fontSize:10,color:"#555",marginBottom:4,fontStyle:"italic"}}>{tooltip.kartaNazwa}</div>
          {tooltip.dawcy.length===0
            ?<div style={{fontSize:11,color:"var(--muted)"}}>Nikt nie ma duplikatu</div>
            :tooltip.dawcy.map(d=><div key={d} style={{fontSize:12,color:"#0c6",padding:"1px 0"}}>✓ {d}</div>)
          }
        </div>,
        document.body
      )}
    </div>
  );
}

const OSIAGNIECIA_DEF=[
  {id:"kolekcjoner",ikona:"🏆",nazwa:"Kolekcjoner",opis:"Zamknij 5 talii",check:(s)=>s.zamkniete>=5},
  {id:"mega_kolekcjoner",ikona:"👑",nazwa:"Mega Kolekcjoner",opis:"Zamknij 10 talii",check:(s)=>s.zamkniete>=10},
  {id:"legenda",ikona:"🌟",nazwa:"Legenda gangu",opis:"Zamknij wszystkie talie",check:(s,total)=>s.zamkniete>=total},
  {id:"hojny",ikona:"🎁",nazwa:"Hojny dawca",opis:"Potwierdź 10 wymian",check:(s)=>s.wyslanychKart>=10},
  {id:"mega_hojny",ikona:"💝",nazwa:"Filantrop",opis:"Potwierdź 25 wymian",check:(s)=>s.wyslanychKart>=25},
  {id:"kompletny",ikona:"💎",nazwa:"Perfekcjonista",opis:"Miej ponad 90% kart jednego typu",check:(s)=>s.pctKart>=90},
  {id:"duplikator",ikona:"📦",nazwa:"Magazynier",opis:"Miej 10+ duplikatów",check:(s)=>s.duplikaty>=10},
  {id:"speedrun",ikona:"⚡",nazwa:"Speedrunner",opis:"Potwierdź wymianę w pierwszym dniu",check:(s)=>s.szybkiePotw>0},
];

function OsiagnieciaWidget({talie,czlonkowie,posiadane,duplikaty,zalogowany,selfLegacyId}) {
  const osoba=czlonkowie.find(c=>selfLegacyId===undefined?normalizuj(c.nazwa)===normalizuj(zalogowany.login):c.id===selfLegacyId);
  if(!osoba) return null;

  const zamkniete=talie.filter(t=>t.karty.every(k=>posiadane[`${osoba.id}_${t.id}_${k.nazwa}`])).length;
  const duplikatyCount=Object.keys(duplikaty).filter(k=>k.startsWith(osoba.id)).length;
  const allKarty=talie.reduce((s,t)=>s+t.karty.length,0);
  const posKarty=talie.reduce((s,t)=>s+t.karty.filter(k=>posiadane[`${osoba.id}_${t.id}_${k.nazwa}`]).length,0);
  const stats={zamkniete,duplikaty:duplikatyCount,pctKart:allKarty?Math.round((posKarty/allKarty)*100):0,wyslanychKart:0,szybkiePotw:0};

  const odblokowane=OSIAGNIECIA_DEF.filter(a=>a.check(stats,talie.length));
  if(!odblokowane.length) return null;

  return (
    <div style={{background:"rgba(255,215,0,0.06)",border:"1px solid #b8860b33",borderRadius:8,padding:"8px 12px",marginBottom:10}}>
      <div style={{fontSize:11,color:"#b8860b",marginBottom:6}}>🏆 Twoje osiągnięcia</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
        {odblokowane.map(a=>(
          <span key={a.id} title={a.opis} style={{fontSize:11,padding:"3px 8px",background:"rgba(255,215,0,0.1)",border:"1px solid #b8860b55",borderRadius:12,color:"var(--accent)",cursor:"default"}}>
            {a.ikona} {a.nazwa}
          </span>
        ))}
      </div>
    </div>
  );
}
