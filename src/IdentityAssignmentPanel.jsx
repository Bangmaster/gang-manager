import React,{useState,useRef} from "react";
import {ASSET_KEYS,familyIdentityAsset} from "./familyIdentities.mjs";
import {prepareIdentityAssignment} from "./identityManagement.mjs";
import FamilyIdentityImage from "./FamilyIdentityImage";
const control={width:"100%",minWidth:0,boxSizing:"border-box",minHeight:44,padding:"7px 10px",background:"var(--card-solid,#17171e)",color:"var(--text,#eee)",border:"1px solid #655334",borderRadius:6,fontSize:14};
const action={...control,background:"#302719",color:"#e5c27b",fontWeight:"bold"};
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
    <div style={{minWidth:0}}><div>Portret</div><div style={{width:"100%",maxWidth:112,aspectRatio:"3/4",overflow:"hidden",borderRadius:6,border:"1px solid #655334"}}><FamilyIdentityImage asset={asset.portrait} className="identity-assignment-art" fallback={<span>Brak podglądu</span>}/></div></div>
    <div style={{minWidth:0}}><div>Emblemat</div><div style={{width:"100%",maxWidth:72,aspectRatio:"1",overflow:"hidden",borderRadius:6,border:"1px solid #655334"}}><FamilyIdentityImage asset={asset.emblem} className="identity-assignment-art" fallback={<span>Brak podglądu</span>}/></div><div style={{marginTop:8,overflowWrap:"anywhere"}}>{assetKey}</div></div>
   </div>}
   <button type="button" style={{...action,opacity:busy||!asset||occupied(assetKey)||assetKey===member.currentKey?0.5:1}} disabled={busy||!asset||occupied(assetKey)||assetKey===member.currentKey} onClick={()=>submit(assetKey)}>Zapisz grafikę</button>
   {member.hasBinding&&<button type="button" style={{...control,color:"#ff8585",borderColor:"#a34a4a"}} disabled={busy} onClick={()=>submit(null)}>Usuń przypisanie</button>}
  </>}
 </div>;
}
// No write adapter = no panel. The only adapter in this stage lives in a synthetic fixture.
export default function IdentityAssignmentPanel({role,data,ready,save,initialMemberId=""}){
 const [message,setMessage]=useState("");
 if(role!=="admin"||typeof save!=="function")return null;
 const review=prepareIdentityAssignment(data,ready,role);
 return <section aria-label="FAMILY IDENTITIES — zarządzanie" style={{padding:12,border:"1px solid #655334",background:"#201b15",borderRadius:8,marginBottom:14,minWidth:0,color:"#eee"}}>
  <style>{".identity-assignment-art{display:block;width:100%;height:100%}.identity-assignment-art img{display:block;width:100%;height:100%;object-fit:contain}"}</style>
  <h3 style={{fontSize:14,color:"#e5c27b",margin:"0 0 6px"}}>FAMILY IDENTITIES</h3>
  {review?<><p style={{fontSize:12,margin:"0 0 10px"}}>Przypisano grafiki: {review.members.filter(m=>m.currentKey).length}/{review.members.length}. Wybierz członka i zestaw. Zapis dotyczy portretu, emblematu i MVP.</p><Editor key={review.key+":"+initialMemberId} review={review} save={save} onMessage={setMessage} initialMemberId={initialMemberId}/>{message&&<p role="status" style={{fontSize:12,overflowWrap:"anywhere"}}>{message}</p>}</>:<p role="status" style={{fontSize:12}}>Brak aktualnego, jednoznacznego składu. Zarządzanie wstrzymane.</p>}
 </section>;
}
