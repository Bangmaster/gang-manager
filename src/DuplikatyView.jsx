import React,{useState} from 'react';
import {normalizuj} from './DaneView';
// Original DANE duplicate search, shared by legacy and secure read-only shell.
export default function DuplikatyView({talie,czlonkowie,duplikaty}) {
  const [szukaj,setSzukaj]=useState("");
  const [filtrTyp,setFiltrTyp]=useState("wszystkie"); // wszystkie | złota | diamentowa
  const [filtrTalia,setFiltrTalia]=useState("wszystkie");

  // Zbierz wszystkie duplikaty w jeden flat list
  const wszystkieDup=[];
  talie.forEach(talia=>{
    talia.karty.forEach(karta=>{
      const posiadacze=[];
      czlonkowie.forEach(czl=>{
        const val=duplikaty[`${czl.id}_${talia.id}_${karta.nazwa}`];
        // Duplikaty mogą być zapisane jako true (1 dup) lub liczba (2,3...)
        const ile = val===true ? 1 : (parseInt(val)||0);
        if(ile>0) posiadacze.push({nick:czl.nazwa,ile});
      });
      if(posiadacze.length>0){
        wszystkieDup.push({
          taliaNazwa:talia.nazwa,taliaId:talia.id,taliaNum:talia.numer,
          kartaNazwa:karta.nazwa,kartaTyp:karta.typ,
          posiadacze,
          lacznie:posiadacze.reduce((s,p)=>s+p.ile,0),
        });
      }
    });
  });

  // Filtruj
  const frazy=szukaj.split("\n").map(l=>normalizuj(l.trim())).filter(l=>l.length>0);
  const filtered=wszystkieDup.filter(d=>{
    if(filtrTyp!=="wszystkie"&&d.kartaTyp!==filtrTyp) return false;
    if(filtrTalia!=="wszystkie"&&d.taliaId!==filtrTalia) return false;
    if(frazy.length>0){
      const pasuje=frazy.some(f=>
        normalizuj(d.kartaNazwa).includes(f)||
        normalizuj(d.taliaNazwa).includes(f)||
        d.posiadacze.some(p=>normalizuj(p.nick).includes(f))
      );
      if(!pasuje) return false;
    }
    return true;
  }).sort((a,b)=>b.lacznie-a.lacznie);

  const lacznie=filtered.reduce((s,d)=>s+d.lacznie,0);

  return (
    <div>
      <div style={{background:"rgba(255,215,0,0.06)",border:"1px solid #b8860b33",borderRadius:8,padding:"10px 14px",marginBottom:14}}>
        <div style={{fontSize:14,fontWeight:"bold",color:"var(--accent)",marginBottom:2}}>🔄 Wszystkie duplikaty w gangu</div>
        <div style={{fontSize:11,color:"#aaa"}}>Karty które ktoś posiada w nadmiarze i może wysłać innym</div>
      </div>

      {/* Filtry */}
      <div style={{background:"rgba(0,0,0,0.25)",border:"1px solid var(--border)",borderRadius:10,padding:12,marginBottom:12}}>
        <textarea
          value={szukaj} onChange={e=>setSzukaj(e.target.value)}
          placeholder={"🔍 Wpisz nazwy kart — każda w osobnej linii:\n\nWystępy mimów\nAkrobatyczne popisy\nSztuka kredowa"}
          rows={4}
          style={{width:"100%",padding:"8px 12px",background:"var(--card-solid)",border:"1px solid #333",borderRadius:6,color:"#fff",fontSize:12,marginBottom:10,boxSizing:"border-box",resize:"vertical",fontFamily:"inherit",lineHeight:1.5}}
        />
        <div style={{fontSize:10,color:"#555",marginBottom:10}}>
          💡 Jedna nazwa per linijka — znajdzie karty pasujące do którejkolwiek z wpisanych fraz
        </div>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {[
            {id:"wszystkie",label:"Wszystkie"},
            {id:"złota",label:"⭐ Złote"},
            {id:"diamentowa",label:"💎 Diamentowe"},
          ].map(f=>(
            <button key={f.id} onClick={()=>setFiltrTyp(f.id)} style={{
              padding:"4px 12px",borderRadius:20,fontSize:11,cursor:"pointer",
              background:filtrTyp===f.id?"rgba(255,215,0,0.15)":"var(--card)",
              border:filtrTyp===f.id?"1px solid #ffd700":"1px solid var(--border)",
              color:filtrTyp===f.id?"var(--accent)":"var(--muted)",
            }}>{f.label}</button>
          ))}
          <select value={filtrTalia} onChange={e=>setFiltrTalia(e.target.value)} style={{
            padding:"4px 10px",borderRadius:20,fontSize:11,cursor:"pointer",
            background:"var(--card)",border:"1px solid var(--border)",color:"var(--muted)",
            outline:"none",
          }}>
            <option value="wszystkie">Wszystkie talie</option>
            {talie.map(t=><option key={t.id} value={t.id}>#{t.numer} {t.nazwa}</option>)}
          </select>
        </div>
      </div>

      {/* Statystyki */}
      <div style={{display:"flex",gap:10,marginBottom:12,flexWrap:"wrap"}}>
        <div style={{background:"rgba(255,215,0,0.08)",border:"1px solid #b8860b44",borderRadius:8,padding:"8px 14px",flex:1,minWidth:100}}>
          <div style={{fontSize:18,fontWeight:"bold",color:"var(--accent)"}}>{filtered.length}</div>
          <div style={{fontSize:10,color:"var(--muted)"}}>różnych kart</div>
        </div>
        <div style={{background:"rgba(0,200,100,0.08)",border:"1px solid #0c644",borderRadius:8,padding:"8px 14px",flex:1,minWidth:100}}>
          <div style={{fontSize:18,fontWeight:"bold",color:"#0c6"}}>{lacznie}</div>
          <div style={{fontSize:10,color:"var(--muted)"}}>duplikatów łącznie</div>
        </div>
      </div>

      {/* Lista duplikatów */}
      {filtered.length===0?(
        <div style={{textAlign:"center",padding:40,color:"#555"}}>
          <div style={{fontSize:32,marginBottom:8}}>🔍</div>
          <div style={{fontSize:13}}>Brak duplikatów{frazy.length>0?` dla ${frazy.length} ${frazy.length===1?"frazy":"fraz"}`:""}</div>
        </div>
      ):(
        filtered.map((d,i)=>(
          <div key={i} style={{background:"rgba(0,0,0,0.25)",border:"1px solid var(--border)",borderRadius:8,padding:"10px 12px",marginBottom:6}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6,flexWrap:"wrap"}}>
              <span style={{fontSize:10,color:d.kartaTyp==="złota"?"var(--accent)":"#87CEEB"}}>
                {d.kartaTyp==="złota"?"⭐":"💎"}
              </span>
              <span style={{flex:1,fontSize:13,fontWeight:"bold",color:"var(--text)"}}>{d.kartaNazwa}</span>
              <span style={{fontSize:11,color:"var(--muted)"}}>#{d.taliaNum} {d.taliaNazwa}</span>
              <span style={{
                fontSize:12,fontWeight:"bold",padding:"2px 10px",borderRadius:12,
                background:"rgba(0,200,100,0.15)",border:"1px solid #0c644",color:"#0c6",
              }}>×{d.lacznie}</span>
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
              {d.posiadacze.map((p,j)=>(
                <span key={j} style={{
                  fontSize:11,padding:"3px 10px",borderRadius:14,
                  background:"var(--card)",border:"1px solid var(--border)",color:"#bbb",
                }}>
                  {p.nick}
                  {p.ile>1&&<span style={{marginLeft:4,color:"var(--accent)",fontWeight:"bold"}}>×{p.ile}</span>}
                </span>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
