import React,{useState,useRef,useEffect} from 'react';
import {normalizuj} from './DaneView';
import {withConfirmationWrite} from './versionGuard';
// Existing round view, legacy services injected only by old App. Secure reads use supplied history.
export default function AktywnaWymianaView({aktywnaWymiana,zalogowany,czlonkowie,talie,posiadane,duplikaty,typWymiany,isAdmin:requestedAdmin,zapiszAktywna,zapiszPotwierdzenie,zapiszWymianyAkt,zapiszKarte,readOnly=false,selfDisplayNick=null,secureHistory=null,services={}}) {
  const {pobierzHistorieWymian,zapiszHistorieWymian,zapiszAutoBackup,playSound,launchConfetti,obliczFaze,liczKartyOsoby,obliczProg,pobierzNagrode,TRUDNE_NUMERY,opisFazy,TEKSTY_ROZPISKI,LogiRozpiskiPanel,logiRozpiski,brakujaceLogiRozpiski}=services;
  const isAdmin=requestedAdmin&&!readOnly;
  const [zamykanie,setZamykanie]=useState(false);
  const [podmienIdx,setPodmienIdx]=useState(null);
  const [streak, setStreak] = useState(0);
  const [zapisPotw,setZapisPotw]=useState(false);
  const blokadaPotw=useRef(false);
  const [lokalnePotw,setLokalnePotw]=useState(null);
  const [komunikatPotw,setKomunikatPotw]=useState("");
  const rundaId=aktywnaWymiana?.idRozpiski||aktywnaWymiana?.data;
  const rundaWersja=Number(aktywnaWymiana?.wersjaRozpiski||0);
  useEffect(()=>{
    if(!lokalnePotw) return;
    const {id,wersja,nick,wartosc}=lokalnePotw;
    if(id!==rundaId || wersja!==rundaWersja) {setLokalnePotw(null);setKomunikatPotw("");return;}
    const m=aktywnaWymiana?.potwierdzone||{};
    const aktualny=!!(m[nick]??Object.entries(m).find(([k])=>normalizuj(k)===normalizuj(nick))?.[1]);
    if(aktualny===wartosc) setLokalnePotw(null);
  },[aktywnaWymiana,lokalnePotw,rundaId,rundaWersja]);

  useEffect(()=>{
    if(!lokalnePotw) return;
    const timer=setTimeout(()=>{
      setLokalnePotw(null);
      setKomunikatPotw("Zapis potwierdzony przez serwer, ale widok nie został zsynchronizowany. Odśwież aplikację przed następną zmianą.");
    },15000);
    return ()=>clearTimeout(timer);
  },[lokalnePotw]);

  const loginLowerHook = normalizuj(zalogowany.login);
  useEffect(() => {
    if (!aktywnaWymiana) return;
    if(readOnly){
      let s=0;
      if(selfDisplayNick!==null&&Array.isArray(secureHistory)){
        for(const w of secureHistory){
          if(Object.hasOwn(w.potwierdzone||{},selfDisplayNick)&&w.potwierdzone[selfDisplayNick]===true)s++;
          else break;
        }
      }
      setStreak(s);return;
    }
    const wymianyNick = Object.keys(
      (aktywnaWymiana.wymiany||[]).reduce((acc,w)=>{acc[w.od]=1;return acc;},{})
    ).find(nick => normalizuj(nick) === loginLowerHook) || zalogowany.login;
    pobierzHistorieWymian().then(historia => {
      let s = 0;
      for (const w of historia) {
        const kPotw = Object.keys(w.potwierdzone||{}).find(k => normalizuj(k) === normalizuj(wymianyNick));
        if (kPotw && w.potwierdzone[kPotw]) s++;
        else break;
      }
      setStreak(s);
    }).catch(()=>{});
  }, [aktywnaWymiana, loginLowerHook, zalogowany.login, readOnly, selfDisplayNick, secureHistory]); // eslint-disable-line react-hooks/exhaustive-deps

  if(!aktywnaWymiana) return (
    <div style={{textAlign:"center",padding:50,color:"#555"}}>
      <div style={{fontSize:40,marginBottom:10}}>📭</div>
      <div style={{fontSize:14,color:"var(--muted)"}}>Brak aktywnej wymiany</div>
      <div style={{fontSize:11,color:"#555",marginTop:6}}>Admin generuje wymianę w zakładce ⚡ Generuj i publikuje ją tutaj</div>
    </div>
  );

  const {wymiany,data,potwierdzone={}} = aktywnaWymiana;
  const typAkt=aktywnaWymiana.typWymiany||typWymiany;

  // Dopasowanie nicku bez uwzględnienia wielkości liter
  const loginLower = normalizuj(zalogowany.login);
  const mojNick = readOnly ? selfDisplayNick : Object.keys(
    wymiany.reduce((acc,w)=>{acc[w.od]=1;return acc;},{})
  ).find(nick => normalizuj(nick) === loginLower) || zalogowany.login;
  // Klucz potwierdzenia też szukamy case-insensitive + bez polskich znaków



  const ocz={id:aktywnaWymiana.idRozpiski||data,wersja:Number(aktywnaWymiana.wersjaRozpiski||0)};
  const statusNadawcy=n=>lokalnePotw?.id===ocz.id&&lokalnePotw?.wersja===ocz.wersja&&lokalnePotw?.nick===n ? lokalnePotw.wartosc : !!(potwierdzone[n] ?? Object.entries(potwierdzone).find(([k])=>normalizuj(k)===normalizuj(n))?.[1]);
  const czyPotwierdzilem=mojNick!==null&&statusNadawcy(mojNick);
  const bezpiecznePotw=async(nick,wartosc)=>{
    if(readOnly||blokadaPotw.current || lokalnePotw) return false;
    blokadaPotw.current=true;setZapisPotw(true);
    try{
      const wynik=await zapiszPotwierdzenie(nick,wartosc,ocz);
      if(wynik===true || wynik==="bez_zmian"){
        setLokalnePotw({...ocz,nick,wartosc});
        setKomunikatPotw(wartosc?"✅ Wysyłka zapisana na serwerze. Nie klikaj ponownie.":"✅ Cofnięcie zapisane na serwerze.");
      }
      return wynik;
    }
    finally{blokadaPotw.current=false;setZapisPotw(false);}
  };
  const poNadawcach=Object.create(null);
  wymiany.forEach((w,i)=>{
    if(!poNadawcach[w.od]) poNadawcach[w.od]=[];
    poNadawcach[w.od].push({...w,_idx:i});
  });
  const mojePozycje = mojNick===null?null:poNadawcach[mojNick];
  const potwierdzonychCount=Object.keys(poNadawcach).filter(statusNadawcy).length;


  const wszystkichNadawcow=Object.keys(poNadawcach).length;

  const potwierdz=()=>withConfirmationWrite(async()=>{
    if(readOnly)return;
    zapiszAutoBackup("potwierdzenie");
    // 1. Oznacz jako potwierdzone (tylko moje pole) — efekty dopiero po udanym zapisie
    const zapisano = await bezpiecznePotw(mojNick,true);
    if(zapisano!==true) return;
    playSound("success");
    launchConfetti(2000);

    // 2. Automatycznie zaznacz kartę jako posiadaną przez odbiorcę w danych gangu
    if(mojePozycje&&zapiszKarte){
      for(const w of mojePozycje){
        const odbiorca=czlonkowie.find(c=>normalizuj(c.nazwa)===normalizuj(w.do));
        const talia=talie.find(t=>normalizuj(t.nazwa)===normalizuj(w.talia));
        if(odbiorca&&talia){
          const karta=talia.karty.find(k=>normalizuj(k.nazwa)===normalizuj(w.karta));
          if(karta){
            const key=`${odbiorca.id}_${talia.id}_${karta.nazwa}`;
            if(!posiadane[key]) await zapiszKarte("posiadane", key, true);
          }
        }
      }
    }
  });
  const potwierdzeZaKogos=(nadawca,wartoscPotw)=>withConfirmationWrite(async()=>{
    const zapisano = await bezpiecznePotw(nadawca,wartoscPotw);
    if(zapisano!==true) return;
    // Jeśli admin potwierdza (nie cofa) — zaznacz kartę w danych gangu
    if(wartoscPotw&&zapiszKarte){
      const wymianyNadawcy=poNadawcach[nadawca]||[];
      for(const w of wymianyNadawcy){
        const odbiorca=czlonkowie.find(c=>normalizuj(c.nazwa)===normalizuj(w.do));
        const talia=talie.find(t=>normalizuj(t.nazwa)===normalizuj(w.talia));
        if(odbiorca&&talia){
          const karta=talia.karty.find(k=>normalizuj(k.nazwa)===normalizuj(w.karta));
          if(karta){
            const key=`${odbiorca.id}_${talia.id}_${karta.nazwa}`;
            if(!posiadane[key]) await zapiszKarte("posiadane", key, true);
          }
        }
      }
    }
  });
  const cofnijPotwierdzenie=()=>withConfirmationWrite(async()=>{
    await bezpiecznePotw(mojNick,false);
  });

  const zamknijWymiane=async()=>{
    if(readOnly)return;
    if(!window.confirm("Zamknąć aktywną wymianę? Zniknie dla wszystkich.")) return;
    setZamykanie(true);
    try { await zapiszAktywna(null); } catch(e) { alert(e.message); } finally {setZamykanie(false);}
  };

  // Znajdź alternatywy dla dawcy (karta wpadła z paczki)
  const znajdzAlternatywy=(dawcaNazwa,wykluczonaWymiana)=>{
    const dawca=czlonkowie.find(c=>c.nazwa===dawcaNazwa);
    if(!dawca||!talie) return [];
    const typ=typAkt==="złote"?"złota":"diamentowa";
    const oppTyp=typAkt==="złote"?"diamentowa":typAkt==="event"?null:"złota";

    // Zbuduj mapę: kto już dostaje jaką kartę (z pominięciem podmienianej wymiany)
    const juzOtrzymuje=new Set();
    // Symuluj posiadane PO wszystkich wymianach (bez podmienianej)
    const symPosiadane={...posiadane};
    wymiany.forEach((w,i)=>{
      if(i!==wykluczonaWymiana._idx){
        juzOtrzymuje.add(`${w.do}_${w.talia}_${w.karta}`);
        // Zaznacz kartę jako posiadaną w symulacji
        const odbiorca=czlonkowie.find(c=>c.nazwa===w.do);
        const talia=talie.find(t=>t.nazwa===w.talia);
        if(odbiorca&&talia){
          const karta=talia.karty.find(k=>k.nazwa===w.karta);
          if(karta) symPosiadane[`${odbiorca.id}_${talia.id}_${karta.nazwa}`]=true;
        }
      }
    });

    const kandydaci=[];
    czlonkowie.forEach(odbiorca=>{
      if(odbiorca.id===dawca.id) return;
      talie.forEach(talia=>{
        const kartyT=talia.karty.filter(k=>k.typ===typ);
        const kartyO=talia.karty.filter(k=>k.typ===oppTyp);
        const brakT=kartyT.filter(k=>!posiadane[`${odbiorca.id}_${talia.id}_${k.nazwa}`]);
        const brakO=kartyO.filter(k=>!posiadane[`${odbiorca.id}_${talia.id}_${k.nazwa}`]);
        brakT.forEach(karta=>{
          if(!duplikaty[`${dawca.id}_${talia.id}_${karta.nazwa}`]) return;
          if(juzOtrzymuje.has(`${odbiorca.nazwa}_${talia.nazwa}_${karta.nazwa}`)) return;
          const faza=obliczFaze(brakT.length,brakO.length,typWymiany);
          const zamknieTalie=brakT.length===1&&brakO.length===0;
          // Prog liczony PO wszystkich wymianach w planie (symulacja) — pomijany w evencie
          const liczbaPoWymianach=liczKartyOsoby(odbiorca.id,talie,symPosiadane);
          const liczbaPoTejKarcie=liczbaPoWymianach+(posiadane[`${odbiorca.id}_${talia.id}_${karta.nazwa}`]?0:1);
          let progBonus=0,brakujeDoProg=null,nastepnyProg=null;
          if(typAkt!=="event"){
            const progInfo=obliczProg(liczbaPoWymianach);
            const progPrzed=obliczProg(liczbaPoWymianach);
            const progPo=obliczProg(liczbaPoTejKarcie);
            const nowyProgTaKarta=progPo.ostatniProg?.prog>(progPrzed.ostatniProg?.prog||0);
            progBonus=nowyProgTaKarta?(progPo.ostatniProg?.ammo||0):0;
            brakujeDoProg=progInfo.brakujeDoProg;
            nastepnyProg=progInfo.nastepnyProg;
          }
          kandydaci.push({
            od:dawcaNazwa,do:odbiorca.nazwa,karta:karta.nazwa,talia:talia.nazwa,
            nagroda:pobierzNagrode(talia,odbiorca?.krag||1,typAkt==="event"),faza,brakTCount:brakT.length,
            brakOCount:brakO.length,trudna:TRUDNE_NUMERY.includes(talia.numer),
            zamknieTalie,progBonus,brakujeDoProg,nastepnyProg,
          });
        });
      });
    });
    return kandydaci.sort((a,b)=>{
      if(b.zamknieTalie!==a.zamknieTalie) return (b.zamknieTalie?1:0)-(a.zamknieTalie?1:0);
      if(b.progBonus!==a.progBonus) return b.progBonus-a.progBonus;
      const fa=a.faza, fb=b.faza;
      if(fa!==fb) return fa-fb;
      if(b.nagroda!==a.nagroda) return b.nagroda-a.nagroda;
      return a.brakTCount-b.brakTCount;
    }).slice(0,8);
  };

  const podmienWymiane=async(staryIdx,nowaWymiana)=>{
    if(readOnly)return;
    const noweWymiany=[...wymiany];
    noweWymiany[staryIdx]={...nowaWymiana};
    // Resetuj potwierdzenie dawcy bo musi wysłać inną kartę (zapis tylko tych pól)
    if(await zapiszWymianyAkt(noweWymiany,nowaWymiana.od,ocz)) setPodmienIdx(null);
    else alert("Rozpiska zmieniła się lub zapis nie powiódł się.");
  };

  const usunWymiane=async(idx)=>{
    if(readOnly)return;
    const noweWymiany=wymiany.filter((_,i)=>i!==idx);
    if(!await zapiszWymianyAkt(noweWymiany,null,ocz)) {alert("Rozpiska zmieniła się lub zapis nie powiódł się.");return;}
    if(podmienIdx===idx) setPodmienIdx(null);
  };

  return (
    <div>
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
        {typAkt==="złote"?"⭐ WYMIANA ZŁOTYCH":typAkt==="event"?"🎉 WYMIANA EVENTOWA":"💎 WYMIANA DIAMENTOWYCH"}
      </div>
      {/* Nagłówek */}
      <div style={{background:"linear-gradient(135deg,rgba(0,200,100,0.1),rgba(0,100,50,0.1))",border:"1px solid #0c6",borderRadius:10,padding:14,marginBottom:14}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
          <div>
            <div style={{fontSize:15,fontWeight:"bold",color:"#0c6"}}>📤 Aktywna wymiana</div>
            <div style={{fontSize:11,color:"var(--muted)",marginTop:2}}>
              {typAkt==="złote"?"⭐ Złote":"💎 Diamentowe"} • {new Date(data).toLocaleString("pl-PL")} • {wymiany.length} wymian
            </div>
          </div>
          {isAdmin&&(
            <div style={{display:"flex",gap:6}}>
              <button onClick={async()=>{
                const historia = await pobierzHistorieWymian();
                const wpis={
                  id:Date.now(),
                  data:aktywnaWymiana.data||new Date().toISOString(),
                  typWymiany:aktywnaWymiana.typWymiany,
                  wymiany:aktywnaWymiana.wymiany||[],
                  potwierdzone:aktywnaWymiana.potwierdzone||{},
                  idRozpiski:aktywnaWymiana.idRozpiski||aktywnaWymiana.data,
                  logiPotwierdzen:logiRozpiski(aktywnaWymiana),
                  potwierdzonychCount:Object.values(aktywnaWymiana.potwierdzone||{}).filter(Boolean).length,
                  lacznieWymian:(aktywnaWymiana.wymiany||[]).length,
                };
                await zapiszHistorieWymian([wpis,...historia].slice(0,50));
                alert("✅ Zarchiwizowano!");
              }} style={{padding:"5px 12px",background:"rgba(135,206,235,0.15)",border:"1px solid #87CEEB88",borderRadius:6,color:"#87CEEB",cursor:"pointer",fontSize:11}}>
                📥 Archiwizuj
              </button>
              <button onClick={zamknijWymiane} disabled={zamykanie} style={{padding:"5px 12px",background:"rgba(255,50,50,0.15)",border:"1px solid #f5544488",borderRadius:6,color:"#f55",cursor:"pointer",fontSize:11}}>
                {zamykanie?"⏳":"🗑"} Zamknij
              </button>
            </div>
          )}
        </div>
        <div style={{marginTop:12}}>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"#aaa",marginBottom:4}}>
            <span>Potwierdzenia: <strong style={{color:"#0c6"}}>{potwierdzonychCount}</strong>/{wszystkichNadawcow}</span>
            <span>{Math.round((potwierdzonychCount/Math.max(1,wszystkichNadawcow))*100)}%</span>
          </div>
          <div style={{height:8,background:"rgba(0,0,0,0.3)",borderRadius:4,overflow:"hidden"}}>
            <div style={{height:"100%",width:`${(potwierdzonychCount/Math.max(1,wszystkichNadawcow))*100}%`,background:"linear-gradient(90deg,#0c6,#0fa)",transition:"width 0.5s",borderRadius:4}}/>
          </div>
        </div>
      </div>

      {/* Tekst rozpiski */}
      <div style={{fontSize:11,color:"#555",fontStyle:"italic",marginBottom:8,padding:"5px 10px",background:"rgba(255,255,255,0.02)",borderRadius:5,borderLeft:"2px solid #333"}}>
        {readOnly?'Podgląd zabezpieczonej rozpiski — zapisy jeszcze niepodłączone.':TEKSTY_ROZPISKI[Math.floor(Date.now()/3600000)%TEKSTY_ROZPISKI.length]}
      </div>

      {/* Moja wymiana */}
      {mojePozycje?(
        <div style={{background:czyPotwierdzilem?"rgba(0,200,100,0.1)":"rgba(255,215,0,0.1)",border:`2px solid ${czyPotwierdzilem?"#0c6":"var(--accent)"}`,borderRadius:10,padding:14,marginBottom:14}}>
          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8,flexWrap:"wrap"}}>
            <div style={{fontSize:13,fontWeight:"bold",color:czyPotwierdzilem?"#0c6":"var(--accent)",flex:1}}>
              {czyPotwierdzilem?"✅ Twoja wymiana — POTWIERDZONA":"👋 Twoja wymiana — wyślij kartę!"}
            </div>
            {streak>0&&(
              <div style={{
                fontSize:11,padding:"3px 10px",borderRadius:12,
                background:streak>=5?"linear-gradient(135deg,#b8860b,#ffd700)":streak>=3?"rgba(255,165,0,0.2)":"rgba(255,255,255,0.08)",
                border:streak>=5?"none":streak>=3?"1px solid #fa055":"1px solid #333",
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
          {readOnly?<p style={{fontSize:12,color:"var(--muted)"}}>Potwierdzanie wysyłek niedostępne w trybie podglądu.</p>:<div style={{marginTop:12}}>
            {!czyPotwierdzilem?(
              <button onClick={potwierdz} disabled={zapisPotw || !!lokalnePotw} style={{
                width:"100%",padding:12,
                background:"linear-gradient(135deg,#0c6,#0fa)",
                border:"none",borderRadius:8,color:"#000",fontSize:14,fontWeight:"bold",
                cursor:"pointer",
                animation:"pulseGreen 1.5s ease-in-out 5",
                boxShadow:"0 0 20px rgba(0,200,100,0.4)",
              }}>
                {zapisPotw?"⏳ Zapisuję na serwerze...":"✅ Potwierdzam — wysłałem kartę!"}
              </button>
            ):(
              <button onClick={cofnijPotwierdzenie} disabled={zapisPotw || !!lokalnePotw} style={{width:"100%",padding:8,background:"var(--card)",border:"1px solid #333",borderRadius:8,color:"var(--muted)",fontSize:12,cursor:"pointer"}}>
                ↩️ Cofnij potwierdzenie
              </button>
            )}
          </div>}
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
          {isAdmin&&<span style={{fontSize:10,color:"var(--muted)",fontWeight:"normal",marginLeft:8}}>— ✅/⏳ kliknij żeby zaznaczyć • 🔄 podmień jeśli karta wpadła z paczki</span>}
        </div>

        {Object.entries(poNadawcach).sort(([a],[b])=>(potwierdzone[b]?1:0)-(potwierdzone[a]?1:0)).map(([nadawca,ws])=>{
          const potw=statusNadawcy(nadawca);
          return (
            <div key={nadawca} style={{background:potw?"rgba(0,200,100,0.06)":"rgba(255,255,255,0.02)",borderLeft:`3px solid ${potw?"#0c6":"#333"}`,borderRadius:6,marginBottom:6,overflow:"hidden"}}>
              {/* Nagłówek nadawcy */}
              <div style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px"}}>
                {isAdmin?(
                  <button disabled={zapisPotw || !!lokalnePotw} onClick={()=>potwierdzeZaKogos(nadawca,!potw)}
                    style={{fontSize:16,background:"none",border:"none",cursor:"pointer",padding:0}}
                    title={potw?"Cofnij potwierdzenie":"Potwierdź za tę osobę"}>
                    {potw?"✅":"⏳"}
                  </button>
                ):(
                  <span style={{fontSize:16}}>{potw?"✅":"⏳"}</span>
                )}
                <div style={{flex:1}}>
                  <div style={{fontSize:12,fontWeight:"bold",color:potw?"#0c6":"#aaa"}}>{nadawca}</div>
                </div>
              </div>

              {/* Wymiany tego nadawcy */}
              {ws.map((w)=>{
                const pokazPodmien=podmienIdx===w._idx;
                const alternatywy=isAdmin&&pokazPodmien?znajdzAlternatywy(nadawca,w):[];
                return (
                  <div key={w._idx}>
                    <div style={{display:"flex",alignItems:"center",gap:6,padding:"5px 10px 5px 38px",borderTop:"1px solid #12122a",flexWrap:"wrap"}}>
                      <span style={{fontSize:11,color:"var(--muted)"}}>→</span>
                      <span style={{fontSize:12,color:"var(--text)",flex:1}}>
                        <strong style={{color:"var(--accent)"}}>{w.karta}</strong>
                        <span style={{color:"var(--muted)",fontSize:11}}> do </span>
                        <strong>{w.do}</strong>
                        <span style={{fontSize:10,color:"#555",marginLeft:6}}>[{w.talia}]</span>
                      </span>
                      {isAdmin&&(
                        <div style={{display:"flex",gap:4}}>
                          <button onClick={()=>setPodmienIdx(pokazPodmien?null:w._idx)} style={{
                            padding:"2px 8px",fontSize:10,borderRadius:4,cursor:"pointer",
                            background:pokazPodmien?"rgba(255,215,0,0.2)":"rgba(255,165,0,0.08)",
                            border:`1px solid ${pokazPodmien?"var(--accent)":"#fa055"}`,
                            color:pokazPodmien?"var(--accent)":"#fa0",
                          }}>🔄 Podmień</button>
                          <button onClick={()=>usunWymiane(w._idx)} style={{padding:"2px 6px",fontSize:10,borderRadius:4,cursor:"pointer",background:"rgba(255,50,50,0.08)",border:"none",color:"#f5544488"}}>✕</button>
                        </div>
                      )}
                    </div>

                    {/* Panel alternatyw */}
                    {isAdmin&&pokazPodmien&&(
                      <div style={{padding:"8px 10px 10px 38px",background:"rgba(255,165,0,0.05)",borderTop:"1px solid #fa022"}}>
                        <div style={{fontSize:11,color:"#fa0",marginBottom:6}}>
                          🔄 Karta <strong>{w.karta}</strong> wpadła {w.do} z paczki? Wybierz alternatywę dla <strong>{nadawca}</strong>:
                        </div>
                        {alternatywy.length===0?(
                          <div style={{fontSize:11,color:"#555"}}>Brak alternatyw — {nadawca} nie ma innych duplikatów których ktoś potrzebuje</div>
                        ):alternatywy.map((alt,ai)=>(
                          <div key={ai} style={{
                            display:"flex",alignItems:"center",gap:6,padding:"6px 0",
                            borderBottom:"1px solid #12122a22",flexWrap:"wrap",
                            background:alt.zamknieTalie?"rgba(0,200,100,0.05)":alt.progBonus?"rgba(255,165,0,0.03)":"transparent",
                          }}>
                            {alt.zamknieTalie&&(
                              <span style={{fontSize:10,padding:"2px 8px",borderRadius:8,background:"rgba(0,200,100,0.2)",border:"1px solid #0c6",color:"#0c6",fontWeight:"bold",width:"100%",marginBottom:2}}>
                                🏆 ZAMKNIE TALIĘ — +{alt.nagroda?.toLocaleString()} amunicji!
                              </span>
                            )}
                            {!alt.zamknieTalie&&alt.progBonus>0&&(
                              <span style={{fontSize:10,padding:"2px 8px",borderRadius:8,background:"rgba(255,165,0,0.15)",border:"1px solid #fa055",color:"#fa0",fontWeight:"bold",width:"100%",marginBottom:2}}>
                                🎯 PRÓG {alt.nastepnyProg?.prog} kart — brakuje {alt.brakujeDoProg} do progu (+{alt.progBonus.toLocaleString()} ammo)
                              </span>
                            )}
                            <span style={{fontSize:10,padding:"1px 6px",borderRadius:8,background:"var(--card)",color:opisFazy(alt.faza,typWymiany)?.k||"#aaa"}}>
                              F{Math.floor(alt.faza/10)}.{alt.faza%10||"0"}
                            </span>
                            <span style={{fontSize:11,flex:1,color:"var(--text)"}}>
                              <strong style={{color:"var(--accent)"}}>{alt.karta}</strong>
                              <span style={{color:"var(--muted)"}}> → {alt.do}</span>
                              <span style={{fontSize:10,color:"#555",marginLeft:4}}>[{alt.talia}]</span>
                            </span>
                            {!alt.zamknieTalie&&!alt.progBonus&&<span style={{fontSize:10,color:"#fa0"}}>🎯{alt.nagroda?.toLocaleString()}</span>}
                            <button onClick={()=>podmienWymiane(w._idx,alt)} style={{
                              padding:"3px 10px",fontSize:11,fontWeight:"bold",borderRadius:4,cursor:"pointer",
                              background:alt.zamknieTalie?"rgba(0,200,100,0.25)":alt.progBonus?"rgba(255,165,0,0.2)":"rgba(0,200,100,0.15)",
                              border:`1px solid ${alt.zamknieTalie?"#0c6":alt.progBonus?"#fa0":"#0c644"}`,
                              color:alt.zamknieTalie?"#0c6":alt.progBonus?"#fa0":"#0c6",
                            }}>✓ Wybierz</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!readOnly&&zalogowany.rola==="admin"&&<LogiRozpiskiPanel logi={logiRozpiski(aktywnaWymiana)} brakujace={brakujaceLogiRozpiski(aktywnaWymiana)}/>}
    </div>
  );
}
