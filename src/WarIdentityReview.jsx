import React,{useState,useRef} from "react";
import {confirmWarIdentityReview} from "./warIdentityLab.mjs";
// Rendered only if isolated identityLab is explicitly injected. No DB calls here.
export default function WarIdentityReview({review,onConfirm,disabled,historical=false}){
 const eligible=review.rows.filter(r=>r.memberId!==null);
 const [selected,setSelected]=useState(()=>historical?[]:eligible.map(r=>r.memberId));
 const [checked,setChecked]=useState(false);
 const toggle=id=>{setChecked(false);onConfirm(null);setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);};
 return <fieldset className="war-identity-review" disabled={disabled}>
  <legend>🛡 {historical?"Weryfikacja historyczna FAMILY · LAB":"Weryfikacja FAMILY · LAB"}</legend>
  <div role="status">{selected.length}/{review.rows.length} wybrane · {review.rows.length-eligible.length} niepewne</div>
  <p>{historical?"Porównaj z oryginalnym wynikiem gry. Zaznacz tylko osoby, których tożsamość w chwili tej walki możesz potwierdzić. Sam nick nie jest dowodem.":"Porównaj z ekranem gry. Potwierdź osoby, które rzeczywiście brały udział w tej walce jako członkowie FAMILY. Zapis bez personalizacji pozostaje dostępny."}</p>
  {review.rows.map((r,i)=><label key={i} className="war-identity-review-row"><input type="checkbox" aria-label={"Przypisanie "+r.nickname} disabled={!r.memberId} checked={!!r.memberId&&selected.includes(r.memberId)} onChange={()=>toggle(r.memberId)}/><span><b>{r.nickname}</b><small>OCR: {r.ocr} · {r.damage.toLocaleString("pl-PL")} DMG</small>{r.reason&&<small className="war-identity-review-warning">{r.reason} — bez personalizacji</small>}</span></label>)}
  <label className="war-identity-review-row"><input type="checkbox" aria-label="Potwierdzam tożsamość wybranych graczy" disabled={!selected.length} checked={checked} onChange={e=>{setChecked(e.target.checked);onConfirm(confirmWarIdentityReview(review,selected,e.target.checked));}}/><span>Potwierdzam tożsamość wybranych graczy na podstawie sprawdzonego wyniku.</span></label>
  <div role="status">{historical?(checked?"Gotowe do jawnego zapisu potwierdzeń.":"Brak zmian do chwili zapisu."):(checked?"Zapis walki utrwali wybrane potwierdzenia.":"Zapis walki bez potwierdzeń.")}</div>
 </fieldset>;
}
// No DB calls. A keyed mount resets selections when the reviewed state changes.
export function HistoricalIdentityReview({review,onSave}){
 const [open,setOpen]=useState(false),[confirmation,setConfirmation]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const close=()=>{setOpen(false);setConfirmation(null);setError("");};
 const save=async()=>{
  if(lock.current||!confirmation||confirmation.key!==review.key)return;
  lock.current=true;setBusy(true);setError("");
  try{const ok=await onSave(confirmation);if(ok!==true&&ok!=="ok"&&ok!=="bez_zmian")throw Error("Nie zapisano potwierdzeń.");close();}
  catch{setConfirmation(null);setError("Nie zapisano potwierdzeń. Sprawdź aktualne dane i wybierz osoby ponownie.");setOpen(false);}
  finally{lock.current=false;setBusy(false);}
 };
 return <section className="war-identity-history">
  <p>{review.replaces?"Istnieje zapis potwierdzeń tej walki. Ponowny zapis zastąpi cały dotychczasowy zestaw.":"Brak zapisanych potwierdzeń tej walki."}</p>
  {!open&&<button type="button" className="war-identity-history-button" disabled={busy||!review.rows.some(r=>r.memberId!==null)} onClick={()=>{setOpen(true);setError("");}}>Zweryfikuj tożsamość historyczną</button>}
  {open&&<>
   <WarIdentityReview review={review} onConfirm={setConfirmation} disabled={busy} historical/>
   {review.replaces&&<p role="status">Uwaga: niezaznaczone osoby utracą dotychczasowe potwierdzenia po zapisie.</p>}
   <div className="war-identity-history-actions">
    <button type="button" className="war-identity-history-button" disabled={busy||!confirmation} onClick={save}>{busy?"Zapisywanie…":review.replaces?"Zastąp potwierdzenia":"Zapisz potwierdzenia"}</button>
    <button type="button" className="war-identity-history-button" disabled={busy} onClick={close}>Anuluj weryfikację</button>
   </div>
   <p>Obrażenia, obecność i wynik walki pozostają bez zmian.</p>
  </>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
export const WAR_IDENTITY_REVIEW_STYLES=`
.war-identity-review{min-width:0;margin:8px 0;padding:10px;border:1px solid #927646;border-radius:8px;background:#1a1713;color:#eee;font-size:12px;box-sizing:border-box;overflow-wrap:anywhere}
.war-identity-review legend{font-weight:bold;color:#edcf91;padding:0 4px;max-width:100%}
.war-identity-review p{color:#d0c4ae;line-height:1.45}
.war-identity-review-row{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 0;border-bottom:1px solid #473b29;box-sizing:border-box}
.war-identity-review-row input{flex:0 0 20px;width:20px;height:20px;accent-color:#d6af57}
.war-identity-review-row span{min-width:0;flex:1}
.war-identity-review-row small{display:block;color:#bbb}
.war-identity-review-row .war-identity-review-warning{color:#ffc480}
.war-identity-review [role=status]{color:#e5c27b;font-weight:bold;padding:6px 0}
.war-identity-history{min-width:0;margin-top:12px;padding:8px;border:1px solid #725c37;border-radius:8px;color:#e5c27b;overflow-wrap:anywhere;font-size:12px}
.war-identity-history p{line-height:1.45}
.war-identity-history-actions{display:flex;flex-wrap:wrap;gap:6px}
.war-identity-history-button{min-height:44px;max-width:100%;padding:8px;border:1px solid #927646;border-radius:6px;color:#edcf91;background:#30291c;white-space:normal;overflow-wrap:anywhere}
.war-identity-history-button:disabled{opacity:.5}
.war-identity-history [role=alert]{color:#ffb5a4}
`;
