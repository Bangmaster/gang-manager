import React,{useState,useRef} from "react";
import {ASSET_KEYS,familyIdentityAsset} from "./familyIdentities.mjs";
import {prepareIdentityAssignment,prepareIdentityRestoreReview} from "./identityManagement.mjs";
import FamilyIdentityImage from "./FamilyIdentityImage";
const control={width:"100%",minWidth:0,boxSizing:"border-box",minHeight:44,padding:"7px 10px",background:"var(--card-solid,#17171e)",color:"var(--text,#eee)",border:"1px solid var(--family-line,#655334)",borderRadius:6,fontSize:14};
const action={...control,background:"var(--family-surface,#302719)",color:"var(--family-tone,#e5c27b)",fontWeight:"bold"};
function Editor({review,save,onMessage,initialMemberId}){
 const [memberId,setMemberId]=useState(()=>review.members.some(m=>m.id===initialMemberId)?initialMemberId:""),[assetKey,setAssetKey]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false),member=review.members.find(m=>m.id===memberId),asset=familyIdentityAsset(assetKey);
 const occupied=key=>review.members.some(m=>m.id!==memberId&&m.claimedKey===key);
 const submit=async key=>{
  if(lock.current||!member||(key!==null&&(!asset||occupied(key)||key===member.currentKey))||(key===null&&!member.hasBinding))return;
  if(key===null&&!window.confirm("Usunąć przypisanie grafiki dla "+member.name+"?"))return;
  lock.current=true;setBusy(true);onMessage("");
  try{
   const result=await save({key:review.key,memberId:member.id,assetKey:key,confirmed:true});
   if(result!==true&&result!=="bez_zmian")throw Error("Nie zapisano. Sprawdź dane i spróbuj ponownie.");
   onMessage(result==="bez_zmian"?"Bez zmian.":key===null?"Usunięto przypisanie.":"Zapisano przypisanie.");
  }catch(e){onMessage(e?.message||"Nie zapisano przypisania.");}
  finally{lock.current=false;setBusy(false);}
 };
 return <div style={{display:"grid",gap:9,minWidth:0}}>
  <label style={{display:"grid",gap:4,minWidth:0,fontSize:12}}>Członek FAMILY
   <select aria-label="Członek IDENTITIES" style={control} disabled={busy} value={memberId} onChange={e=>{setMemberId(e.target.value);setAssetKey("");onMessage("");}}>
    <option value="">Wybierz członka</option>{review.members.map(m=><option key={m.id} value={m.id}>{m.name} — {m.currentKey|| (m.hasBinding?"do sprawdzenia":"🟠 Brak grafiki")}</option>)}
   </select>
  </label>
  {member&&<>
   <div style={{overflowWrap:"anywhere",fontSize:12}}>Obecna grafika: <strong>{member.currentKey|| (member.hasBinding?"wymaga weryfikacji":"brak")}</strong></div>
   <label style={{display:"grid",gap:4,minWidth:0,fontSize:12}}>Zestaw grafik
    <select aria-label="Grafika IDENTITIES" style={control} disabled={busy} value={assetKey} onChange={e=>{setAssetKey(e.target.value);onMessage("");}}>
     <option value="">Wybierz grafikę</option>{ASSET_KEYS.map(k=><option key={k} value={k} disabled={occupied(k)}>{k}{occupied(k)?" — zajęta":""}</option>)}
    </select>
   </label>
   {asset&&<div data-testid="identity-assignment-preview" style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:8,alignItems:"center",fontSize:12}}>
    <div style={{minWidth:0}}><div>Portret</div><div style={{width:"100%",maxWidth:112,aspectRatio:"3/4",overflow:"hidden",borderRadius:6,border:"1px solid var(--family-line,#655334)"}}><FamilyIdentityImage asset={asset.portrait} className="identity-assignment-art" fallback={<span>Brak podglądu</span>}/></div></div>
    <div style={{minWidth:0}}><div>Emblemat</div><div style={{width:"100%",maxWidth:72,aspectRatio:"1",overflow:"hidden",borderRadius:6,border:"1px solid var(--family-line,#655334)"}}><FamilyIdentityImage asset={asset.emblem} className="identity-assignment-art" fallback={<span>Brak podglądu</span>}/></div><div style={{marginTop:8,overflowWrap:"anywhere"}}>{assetKey}</div></div>
   </div>}
   <button type="button" style={{...action,opacity:busy||!asset||occupied(assetKey)||assetKey===member.currentKey?0.5:1}} disabled={busy||!asset||occupied(assetKey)||assetKey===member.currentKey} onClick={()=>submit(assetKey)}>Zapisz grafikę</button>
   {member.hasBinding&&<button type="button" style={{...control,color:"#ff8585",borderColor:"#a34a4a"}} disabled={busy} onClick={()=>submit(null)}>Usuń przypisanie</button>}
  </>}
 </div>;
}
function RestoreReview({review,save}){
 const [selected,setSelected]=useState([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const submit=async()=>{
  if(lock.current||!selected.length)return;
  lock.current=true;setBusy(true);setMessage("");
  try{
   if(await save({key:review.key,memberIds:selected,confirmed:true})!==true)throw Error("Nie zapisano przypisań.");
   setMessage("Zapisano przypisania.");
  }catch(e){setMessage(e?.message||"Nie zapisano przypisań.");}
  finally{lock.current=false;setBusy(false);}
 };
 return <div style={{borderTop:"1px solid var(--family-line,#655334)",marginTop:12,paddingTop:10,display:"grid",gap:6,minWidth:0}}>
  <strong style={{fontSize:13,color:"var(--family-tone,#e5c27b)"}}>Odzyskiwanie grafik z backupu</strong>
  <div style={{fontSize:12}}>Sprawdź zgodne propozycje. Zaznacz tylko właściwe osoby. Potwierdzenia historycznych walk nie zostaną odtworzone.</div>
  {review.candidates.length>0?<><button type="button" style={control} disabled={busy} onClick={()=>setSelected(selected.length===review.candidates.length?[]:review.candidates.map(c=>c.memberId))}>{selected.length===review.candidates.length?"Odznacz wszystkie":"Zaznacz wszystkie"}</button>
   {review.candidates.map(c=><label key={c.memberId} style={{display:"flex",gap:8,alignItems:"center",minHeight:44,fontSize:12,overflowWrap:"anywhere"}}><input type="checkbox" checked={selected.includes(c.memberId)} disabled={busy} onChange={e=>setSelected(s=>e.target.checked?[...s,c.memberId]:s.filter(id=>id!==c.memberId))}/><span>{c.nickname} — {c.assetKey}</span></label>)}
   <button type="button" style={action} disabled={busy||!selected.length} onClick={submit}>Potwierdź przypisania ({selected.length})</button></>:<div style={{fontSize:12}}>Brak zgodnych, wolnych przypisań do odzyskania.</div>}
  {message&&<p role="status" style={{fontSize:12}}>{message}</p>}
 </div>;
}
// No write adapter = no panel. The application adapter remains local-emulator only.
export default function IdentityAssignmentPanel({role,data,ready,save,initialMemberId="",restoreBackup,saveRestore,selectRestoreBackup}){
 const [message,setMessage]=useState(""),[fileMessage,setFileMessage]=useState("");
 if(role!=="admin"||typeof save!=="function")return null;
 const review=prepareIdentityAssignment(data,ready,role);
 const recovery=typeof saveRestore==="function"?prepareIdentityRestoreReview(data,restoreBackup,ready,role):null;
 const readBackup=async e=>{
  const file=e.target.files?.[0];e.target.value="";if(!file)return;
  selectRestoreBackup(null);setFileMessage("");
  try{
   if(file.size>16*1024*1024)throw Error("Plik jest za duży (limit 16 MiB).");
   const backup=JSON.parse(await file.text()),source=backup?.main??backup?.dane;
   if(!Array.isArray(source?.czlonkowie))throw Error("Brak składu w kopii.");
   const main={czlonkowie:source.czlonkowie,eventMembershipV1:source.eventMembershipV1??null,...(Object.prototype.hasOwnProperty.call(source,"eventImportRestoreRevision")?{eventImportRestoreRevision:source.eventImportRestoreRevision}:{})};
   selectRestoreBackup({main});setFileMessage("Wczytano propozycje. Plik nie zmienił danych w bazie.");
  }catch(err){setFileMessage(err?.message||"Nie odczytano kopii.");}
 };
 return <section aria-label="FAMILY IDENTITIES — zarządzanie" style={{padding:12,border:"1px solid var(--family-line,#655334)",background:"var(--family-surface,#201b15)",borderRadius:8,marginBottom:14,minWidth:0,color:"#eee"}}>
  <style>{".identity-assignment-art{display:block;width:100%;height:100%}.identity-assignment-art img{display:block;width:100%;height:100%;object-fit:contain}"}</style>
  <h3 style={{fontSize:14,color:"var(--family-tone,#e5c27b)",margin:"0 0 6px"}}>FAMILY IDENTITIES</h3>
  {review?<><p style={{fontSize:12,margin:"0 0 10px"}}>Przypisano grafiki: {review.members.filter(m=>m.currentKey).length}/{review.members.length}. Wybierz członka i zestaw. Zapis dotyczy portretu, emblematu i MVP.</p><Editor key={review.key+":"+initialMemberId} review={review} save={save} onMessage={setMessage} initialMemberId={initialMemberId}/>{message&&<p role="status" style={{fontSize:12,overflowWrap:"anywhere"}}>{message}</p>}</>:<p role="status" style={{fontSize:12}}>Brak aktualnego, jednoznacznego składu. Zarządzanie wstrzymane.</p>}
  {typeof selectRestoreBackup==="function"&&<div style={{display:"grid",gap:6,marginTop:12,fontSize:12}}><label>Wybierz backup do odzyskania grafik<input aria-label="Backup grafik IDENTITIES" type="file" accept=".json,application/json" style={control} disabled={!ready} onChange={readBackup}/></label>{fileMessage&&<p role="status">{fileMessage}</p>}{restoreBackup&&!recovery&&<p>Brak zgodnej kopii sprzed przywrócenia lub aktualnych danych. Niczego nie zapisano.</p>}</div>}
  {recovery&&<RestoreReview key={recovery.key} review={recovery} save={saveRestore}/>}
 </section>;
}
