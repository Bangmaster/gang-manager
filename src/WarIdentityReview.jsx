import React,{useState} from "react";
import {confirmWarIdentityReview} from "./warIdentityLab.mjs";
// Rendered only if isolated identityLab is explicitly injected. No DB calls here.
export default function WarIdentityReview({review,onConfirm,disabled}){
 const eligible=review.rows.filter(r=>r.memberId!==null);
 const [selected,setSelected]=useState(()=>eligible.map(r=>r.memberId));
 const [checked,setChecked]=useState(false);
 const toggle=id=>{setChecked(false);onConfirm(null);setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);};
 return <fieldset className="war-identity-review" disabled={disabled}>
  <legend>🛡 Weryfikacja FAMILY · LAB</legend>
  <div role="status">{selected.length}/{review.rows.length} wybrane · {review.rows.length-eligible.length} niepewne</div>
  <p>Porównaj z ekranem gry. Potwierdź osoby, które rzeczywiście brały udział w tej walce jako członkowie FAMILY. Zapis bez personalizacji pozostaje dostępny.</p>
  {review.rows.map((r,i)=><label key={i} className="war-identity-review-row"><input type="checkbox" aria-label={"Przypisanie "+r.nickname} disabled={!r.memberId} checked={!!r.memberId&&selected.includes(r.memberId)} onChange={()=>toggle(r.memberId)}/><span><b>{r.nickname}</b><small>OCR: {r.ocr} · {r.damage.toLocaleString("pl-PL")} DMG</small>{r.reason&&<small className="war-identity-review-warning">{r.reason} — bez personalizacji</small>}</span></label>)}
  <label className="war-identity-review-row"><input type="checkbox" aria-label="Potwierdzam tożsamość wybranych graczy" disabled={!selected.length} checked={checked} onChange={e=>{setChecked(e.target.checked);onConfirm(confirmWarIdentityReview(review,selected,e.target.checked));}}/><span>Potwierdzam tożsamość wybranych graczy na podstawie sprawdzonego wyniku.</span></label>
  <div role="status">{checked?"Zapis walki utrwali wybrane potwierdzenia.":"Zapis walki bez potwierdzeń."}</div>
 </fieldset>;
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
`;
