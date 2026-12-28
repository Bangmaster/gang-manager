import React from 'react';
// Original AktywnaWymiana (V1) presentation, with guarded EVENT actions injected.
// This component contains no Firebase calls, writes or algorithm decisions.
export default function ActiveExchangeView({typAkt,typWymiany,data,wymiany,isAdmin,archiwizuj,zamknijWymiane,zamykanie,potwierdzonychCount,wszystkichNadawcow,message,mojePozycje,czyPotwierdzilem,streak=0,potwierdz,zapisPotw,lokalnePotw,cofnijPotwierdzenie,komunikatPotw,poNadawcach,potwierdzone,statusNadawcy,potwierdzeZaKogos,podmienIdx,setPodmienIdx,znajdzAlternatywy,usunWymiane,podmienWymiane,opisFazy,logPanel,eventGuard=false,legacyEvent=false,lastRound=false,closeDisabled=false,actionsDisabled=false,eventStatus=null,eventMore=null}){
  return (
    <div className={eventGuard?'event-v1-active':undefined} data-testid={eventGuard?'ev4-active':undefined}>
      {/* Badge typu wymiany */}
      <div style={{
        display:"flex",alignItems:"center",justifyContent:"center",gap:8,
        padding:"9px 14px",marginBottom:10,borderRadius:10,fontWeight:"bold",fontSize:13,
        ...(typAkt==="złote"
          ? {background:"linear-gradient(135deg,rgba(184,134,11,0.25),rgba(255,215,0,0.1))",border:"1px solid #ffd70055",color:"#ffd700"}
          : typAkt==="event"
          ? {background:"linear-gradient(135deg,rgba(0,200,100,0.2),rgba(0,230,118,0.1))",border:"1px solid #00e67655",color:"#00e676"}
          : {background:"linear-gradient(135deg,rgba(26,58,143,0.25),rgba(135,206,235,0.1))",border:"1px solid #87CEEB55",color:"#87CEEB"}
        )
      }}>
        {typAkt==="złote"?"⭐ WYMIANA ZŁOTYCH":typAkt==="event"?"🎉 WYMIANA EVENTOWA":typAkt==="diamentowe"?"💎 WYMIANA DIAMENTOWYCH":"⚠️ NIEZNANY TYP WYMIANY"}
      </div>
      {/* Nagłówek */}
      <div style={{background:"linear-gradient(135deg,rgba(0,200,100,0.1),rgba(0,100,50,0.1))",border:"1px solid #0c6",borderRadius:10,padding:14,marginBottom:14}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
          <div>
            <div style={{fontSize:15,fontWeight:"bold",color:"#0c6"}}>📤 Aktywna wymiana</div>
            <div style={{fontSize:11,color:"var(--muted)",marginTop:2}}>
              {typAkt==="złote"?"⭐ Złote":eventGuard?"🎉 EVENT V4 · "+(lastRound?"FINAŁ":"STANDARD"):legacyEvent?"🎉 EVENT":typAkt==="diamentowe"?"💎 Diamentowe":"Nieznany typ"} • {new Date(data).toLocaleString("pl-PL")} • {wymiany.length} wymian
            </div>
          </div>
          {isAdmin&&(
            <div style={{display:"flex",gap:6}}>
              {!eventGuard&&<button onClick={archiwizuj} style={{padding:"5px 12px",background:"rgba(135,206,235,0.15)",border:"1px solid #87CEEB88",borderRadius:6,color:"#87CEEB",cursor:"pointer",fontSize:11}}>
                📥 Archiwizuj
              </button>}
              <button onClick={zamknijWymiane} disabled={zamykanie||(eventGuard&&closeDisabled)} aria-label={eventGuard?"Zakończ i archiwizuj":undefined} style={{padding:"5px 12px",background:"rgba(255,50,50,0.15)",border:"1px solid #f5544488",borderRadius:6,color:"#f55",cursor:"pointer",fontSize:11}}>
                {zamykanie?"⏳":eventGuard?"📥":"🗑"} {eventGuard?"Zakończ i archiwizuj":"Zamknij"}
              </button>
            </div>
          )}
        </div>
        <div style={{marginTop:12}}>
          <div data-testid={eventGuard?"ev4-active-count":undefined} style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"var(--family-muted,#aaa)",marginBottom:4}}>
            <span>Potwierdzenia: <strong style={{color:"#0c6"}}>{potwierdzonychCount}</strong>/{wszystkichNadawcow}</span>
            <span>{Math.round((potwierdzonychCount/Math.max(1,wszystkichNadawcow))*100)}%</span>
          </div>
          <div role={eventGuard?"progressbar":undefined} aria-label={eventGuard?"Postęp wysyłek":undefined} aria-valuemin={eventGuard?0:undefined} aria-valuemax={eventGuard?Math.max(1,wszystkichNadawcow):undefined} aria-valuenow={eventGuard?potwierdzonychCount:undefined} style={{height:8,background:"rgba(0,0,0,0.3)",borderRadius:4,overflow:"hidden"}}>
            <div style={{height:"100%",width:`${(potwierdzonychCount/Math.max(1,wszystkichNadawcow))*100}%`,background:"linear-gradient(90deg,#0c6,#0fa)",transition:"width 0.5s",borderRadius:4}}/>
          </div>
        </div>
      </div>

      {/* Tekst rozpiski */}
      <div style={{fontSize:11,color:"var(--family-muted,#555)",fontStyle:"italic",marginBottom:8,padding:"5px 10px",background:"rgba(255,255,255,0.02)",borderRadius:5,borderLeft:"2px solid #333"}}>
        {message}
      </div>

      {eventStatus}
      {/* Moja wymiana */}
      {mojePozycje?(
        <div style={{background:czyPotwierdzilem?"rgba(0,200,100,0.1)":"var(--family-surface,rgba(255,215,0,0.1))",border:`2px solid ${czyPotwierdzilem?"#0c6":"var(--accent)"}`,borderRadius:10,padding:14,marginBottom:14}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8,flexWrap:"wrap"}}>
            <div style={{fontSize:13,fontWeight:"bold",color:czyPotwierdzilem?"#0c6":"var(--accent)",flex:1}}>
              {czyPotwierdzilem?"✅ Twoja wymiana — POTWIERDZONA":"👋 Twoja wymiana — wyślij kartę!"}
            </div>
            {streak>0&&(
              <div style={{
                fontSize:11,padding:"3px 10px",borderRadius:12,
                background:streak>=5?"linear-gradient(135deg,#b8860b,#ffd700)":streak>=3?"rgba(255,165,0,0.2)":"rgba(255,255,255,0.08)",
                border:streak>=5?"none":streak>=3?"1px solid #fa055":"1px solid var(--family-line,#333)",
                color:streak>=5?"#000":streak>=3?"#fa0":"var(--muted)",
                fontWeight:"bold",animation:streak>=5?"pulseGold 2s infinite":"none",
              }}>
                {streak>=10?"🔥":streak>=5?"⚡":streak>=3?"✨":""}
                {streak} wymian z rzędu
              </div>
            )}
          </div>
          {mojePozycje.map((w,i)=>(
            <div key={i} style={{fontSize:13,color:"var(--text)",padding:"5px 0",borderBottom:"1px solid #12122a"}}>
              Wyślij <strong style={{color:"var(--accent)"}}>{w.karta}</strong> do <strong style={{color:"#0c6"}}>{w.do}</strong>
              <span style={{fontSize:11,color:"var(--muted)",marginLeft:6}}>[{w.talia}]</span>
            </div>
          ))}
          <div style={{marginTop:12}}>
            {!czyPotwierdzilem?(
              <button onClick={potwierdz} disabled={zapisPotw || !!lokalnePotw || actionsDisabled} aria-label={eventGuard?"Potwierdź wysyłkę":undefined} style={{
                width:"100%",padding:12,
                background:"linear-gradient(135deg,#0c6,#0fa)",
                border:"none",borderRadius:8,color:"#000",fontSize:14,fontWeight:"bold",
                cursor:"pointer",
                animation:"pulseGreen 1.5s ease-in-out 5",
                boxShadow:"0 0 20px rgba(0,200,100,0.4)",
              }}>
                {zapisPotw?"⏳ Zapisuję na serwerze...":"✅ Potwierdzam — wysłałem kartę!"}
              </button>
            ):eventGuard?null:(
              <button onClick={cofnijPotwierdzenie} disabled={zapisPotw || !!lokalnePotw} style={{width:"100%",padding:8,background:"var(--card)",border:"1px solid var(--family-line,#333)",borderRadius:8,color:"var(--muted)",fontSize:12,cursor:"pointer"}}>
                ↩️ Cofnij potwierdzenie
              </button>
            )}
          </div>
        </div>
      ):(
        <div style={{background:"var(--card)",border:"1px solid var(--border)",borderRadius:8,padding:12,marginBottom:14,textAlign:"center",fontSize:12,color:"var(--muted)"}}>
          Nie masz żadnej wymiany do wykonania w tej rundzie
        </div>
      )}

      {komunikatPotw&&<div role="status" style={{padding:10,color:"#0c6",fontWeight:"bold"}}>{komunikatPotw}</div>}
      {/* Status wszystkich — z podmianą dla admina */}
      <div style={{background:"rgba(0,0,0,0.25)",border:"1px solid var(--border)",borderRadius:10,padding:14}}>
        <div style={{fontSize:13,fontWeight:"bold",color:"var(--accent)",marginBottom:10}}>
          📋 Status wszystkich wysyłek
          {isAdmin&&<span style={{fontSize:10,color:"var(--muted)",fontWeight:"normal",marginLeft:8}}>{eventGuard?"— ⏳ kliknij żeby potwierdzić • 🔄 podmień jeśli karta wpadła z paczki":"— ✅/⏳ kliknij żeby zaznaczyć • 🔄 podmień jeśli karta wpadła z paczki"}</span>}
        </div>

        {Object.entries(poNadawcach).sort(([a],[b])=>(potwierdzone[b]?1:0)-(potwierdzone[a]?1:0)).map(([nadawca,ws])=>{
          const potw=statusNadawcy(nadawca);
          return (
            <div key={nadawca} data-testid={eventGuard?"ev4-active-row-"+ws[0].rowId:undefined} data-state={eventGuard?(potw?"sent":"pending"):undefined} data-donor={eventGuard?nadawca:undefined} style={{background:potw?"rgba(0,200,100,0.06)":"rgba(255,255,255,0.02)",borderLeft:`3px solid ${potw?"#0c6":"#333"}`,borderRadius:6,marginBottom:6,overflow:"hidden"}}>
              {/* Nagłówek nadawcy */}
              <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px"}}>
                {isAdmin&&(!eventGuard||!potw)?(
                  <button disabled={zapisPotw || !!lokalnePotw || actionsDisabled} onClick={()=>potwierdzeZaKogos(nadawca,!potw)} aria-label={eventGuard?"Potwierdź za "+nadawca:undefined}
                    style={{fontSize:16,background:"none",border:"none",cursor:"pointer",padding:0}}
                    title={potw?"Cofnij potwierdzenie":"Potwierdź za tę osobę"}>
                    {potw?"✅":"⏳"}
                  </button>
                ):(
                  <span aria-label={eventGuard?(potw?"Wysłano":"Oczekuje na wysyłkę"):undefined} style={{fontSize:16}}>{potw?"✅":"⏳"}</span>
                )}
                <div style={{flex:1}}>
                  <div style={{fontSize:12,fontWeight:"bold",color:potw?"#0c6":"var(--family-muted,#aaa)"}}>{nadawca}</div>
                </div>
              </div>

              {/* Wymiany tego nadawcy */}
              {ws.map((w)=>{
                const pokazPodmien=podmienIdx===w._idx;
                const alternatywy=isAdmin&&pokazPodmien&&(!eventGuard||!potw)?znajdzAlternatywy(nadawca,w):[];
                return (
                  <div key={w._idx}>
                    <div style={{display:"flex",alignItems:"center",gap:6,padding:"5px 10px 5px 38px",borderTop:"1px solid #12122a",flexWrap:"wrap"}}>
                      <span style={{fontSize:11,color:"var(--muted)"}}>→</span>
                      <span style={{fontSize:12,color:"var(--text)",flex:1}}>
                        <strong style={{color:"var(--accent)"}}>{w.karta}</strong>
                        <span style={{color:"var(--muted)",fontSize:11}}> do </span>
                        <strong>{w.do}</strong>
                        <span style={{fontSize:10,color:"var(--family-muted,#555)",marginLeft:6}}>[{w.talia}]</span>
                      </span>
                      {isAdmin&&(!eventGuard||!potw)&&(
                        <div style={{display:"flex",gap:4}}>
                          <button onClick={()=>setPodmienIdx(pokazPodmien?null:w._idx)} disabled={actionsDisabled||undefined} aria-label={eventGuard?"Podmień":undefined} style={{
                            padding:"2px 8px",fontSize:10,borderRadius:4,cursor:"pointer",
                            background:pokazPodmien?"var(--family-surface,rgba(255,215,0,0.2))":"rgba(255,165,0,0.08)",
                            border:`1px solid ${pokazPodmien?"var(--accent)":"#fa055"}`,
                            color:pokazPodmien?"var(--accent)":"#fa0",
                          }}>🔄 Podmień</button>
                          <button onClick={()=>usunWymiane(w._idx)} disabled={actionsDisabled||undefined} aria-label={eventGuard?"Usuń":undefined} style={{padding:"2px 6px",fontSize:10,borderRadius:4,cursor:"pointer",background:"rgba(255,50,50,0.08)",border:"none",color:"#f5544488"}}>✕</button>
                        </div>
                      )}
                    </div>

                    {/* Panel alternatyw */}
                    {isAdmin&&pokazPodmien&&(!eventGuard||!potw)&&(
                      <div data-testid={eventGuard?"ev4-alternatives":undefined} style={{padding:"8px 8px 10px 10px",minWidth:0,overflowWrap:"anywhere",background:"rgba(255,165,0,0.05)",borderTop:"1px solid #fa022"}}>
                        <div style={{fontSize:11,color:"#fa0",marginBottom:6}}>
                          🔄 Karta <strong>{w.karta}</strong> wpadła {w.do} z paczki? Wybierz alternatywę dla <strong>{nadawca}</strong>:<div style={{color:"var(--muted)",marginTop:4}}>Przewidywany efekt przy realizacji pozostałych aktualnych wysyłek. {eventGuard?"Kolejność strategiczna EVENT V4 (neutralne zaangażowanie).":legacyEvent?"Kręgi i priorytety talii.":"Najpierw przewidywana znana nagroda AMMO (talia + próg)."}</div>
                        </div>
                        {alternatywy.length===0?(
                          <div style={{fontSize:11,color:"var(--family-muted,#555)"}}>Brak alternatyw — {nadawca} nie ma innych duplikatów których ktoś potrzebuje</div>
                        ):alternatywy.map((alt,ai)=>(
                          <div key={ai} data-testid="replacement-option" style={{
                            display:"grid",gridTemplateColumns:"minmax(0,1fr)",gap:6,padding:"9px 8px",
                            marginBottom:6,borderRadius:6,border:"1px solid var(--family-line,rgba(255,215,0,0.12))",minWidth:0,
                            background:alt.zamknieTalie?"rgba(0,200,100,0.05)":alt.progBonus?"rgba(255,165,0,0.03)":"rgba(255,255,255,0.02)",
                          }}>
                            <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:8}}>
                              <div data-testid="replacement-identity" style={{flex:"1 1 124px",minWidth:0,fontSize:12,color:"var(--text)",overflowWrap:"anywhere",wordBreak:"normal",lineHeight:1.35}}>
                                <div><strong data-testid="replacement-card-name" style={{color:"var(--accent)"}}>{alt.karta}</strong><span style={{color:"var(--muted)"}}> → </span><strong>{alt.do}</strong></div>
                                <div style={{fontSize:11,color:"var(--muted)",marginTop:2}}>{alt.talia}</div>
                              </div>
                              <div style={{flex:"0 0 auto",marginLeft:"auto",maxWidth:"100%"}}>
                                <button onClick={()=>podmienWymiane(w._idx,alt)} disabled={actionsDisabled||undefined} style={{
                              padding:"3px 10px",fontSize:11,fontWeight:"bold",borderRadius:4,cursor:"pointer",
                              background:alt.zamknieTalie?"rgba(0,200,100,0.25)":alt.progBonus?"rgba(255,165,0,0.2)":"rgba(0,200,100,0.15)",
                              border:`1px solid ${alt.zamknieTalie?"#0c6":alt.progBonus?"#fa0":"#0c644"}`,
                              color:alt.zamknieTalie?"#0c6":alt.progBonus?"#fa0":"#0c6",
                            }}>✓ Wybierz</button>
                              </div>
                            </div>
                            <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:5,minWidth:0,overflowWrap:"anywhere"}}>
                            {alt.zamknieTalie&&(
                              <span style={{fontSize:10,padding:"2px 8px",borderRadius:8,background:"rgba(0,200,100,0.2)",border:"1px solid #0c6",color:"#0c6",fontWeight:"bold",width:"100%",boxSizing:"border-box",marginBottom:2}}>
                                🏆 ZAMKNIE TALIĘ — {eventGuard||legacyEvent?"priorytet "+(alt.nagroda??"nieznany"):alt.unknownReward?"nagroda nieznana":"+"+alt.nagroda?.toLocaleString()+" amunicji!"}
                              </span>
                            )}
                            {!eventGuard&&!legacyEvent&&alt.progBonus>0&&(
                              <span style={{fontSize:10,padding:"2px 8px",borderRadius:8,background:"rgba(255,165,0,0.15)",border:"1px solid #fa055",color:"#fa0",fontWeight:"bold",width:"100%",boxSizing:"border-box",marginBottom:2}}>
                                🎯 PRÓG {alt.nastepnyProg?.prog} kart — brakuje {alt.brakujeDoProg} do progu (+{alt.progBonus.toLocaleString()} ammo)
                              </span>
                            )}
                            {!eventGuard&&<span style={{fontSize:10,padding:"1px 6px",borderRadius:8,background:"var(--card)",color:opisFazy(alt.faza,typWymiany)?.k||"var(--family-muted,#aaa)"}}>
                              F{Math.floor(alt.faza/10)}.{alt.faza%10||"0"}
                            </span>}{alt.circle&&<span style={{fontSize:10,color:"#0c6"}}>👑 KOMPLET KRĘGU</span>}

                            </div>
                            <div data-testid="replacement-benefits" style={{display:"grid",gap:3,minWidth:0,overflowWrap:"anywhere",lineHeight:1.35}}>
                            {alt.beforeDeck!==undefined&&<span style={{fontSize:10,color:"var(--family-muted,#aaa)"}}>{alt.beforeDeck}/{alt.deckSize} → {alt.afterDeck}/{alt.deckSize}</span>}{!eventGuard&&!legacyEvent&&alt.immediate!==undefined&&<span style={{fontSize:10,color:"#fa0"}}>{alt.immediate===null?"AMMO: nieznane":"AMMO: +"+alt.immediate.toLocaleString()}</span>}{!alt.zamknieTalie&&!alt.progBonus&&(eventGuard||legacyEvent)&&<span style={{fontSize:10,color:"#fa0"}}>Priorytet przygotowania: {alt.nagroda?.toLocaleString()??"nieznany"}</span>}

                            </div>
                          </div>
                        ))}
                        {eventMore}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {logPanel}
    </div>
  );
}
