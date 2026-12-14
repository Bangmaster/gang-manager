import React from "react";
import FamilyIdentityImage from "./FamilyIdentityImage";

export function WarIdentityEmblem({asset,kind="row",fallback=null}){
 return asset?<FamilyIdentityImage asset={asset} className={"war-identity-emblem war-identity-"+kind} fallback={fallback}/>:fallback;
}
export function WarMvpCard({winner}){
 if(!winner?.asset)return null;
 return <section className="war-identity-mvp" aria-label="MVP walki">
  <div className="war-identity-mvp-label">♛ FAMILY · MVP WALKI</div>
  <FamilyIdentityImage asset={winner.asset} className="war-identity-scene" fallback={<span className="war-identity-scene-fallback">🥇</span>}/>
  <div className="war-identity-mvp-copy"><strong>{winner.row.nazwa}</strong><b>{winner.row.obrazenia.toLocaleString("pl-PL")} DMG</b></div>
 </section>;
}
// Included in the trusted inline style element, including when external CSS is blocked.
export const WAR_IDENTITY_STYLES=`
.war-identity-mvp{box-sizing:border-box;min-width:0;margin:0 0 12px;border:1px solid #bd9751;border-radius:12px;overflow:hidden;background:linear-gradient(145deg,#33291a,#111214);color:#f3d48b;text-align:center;box-shadow:0 3px 12px #0006}
.war-identity-mvp-label{font-size:11px;font-weight:800;letter-spacing:1px;padding:8px;overflow-wrap:anywhere}
.war-identity-scene{position:relative;display:grid;place-items:center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);aspect-ratio:16/9;width:100%;overflow:hidden;background:#171411}
.war-identity-scene img{display:block;width:100%;height:100%;object-fit:contain}
.war-identity-scene:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,#0d0e10a0,transparent 35%);pointer-events:none}
.war-identity-scene-fallback{font-size:48px}
.war-identity-mvp-copy{display:grid;gap:3px;padding:9px;overflow-wrap:anywhere}
.war-identity-mvp-copy strong{font-size:clamp(16px,5vw,24px);color:#efcc81}
.war-identity-mvp-copy b{font-size:clamp(18px,5vw,26px);color:#fff;font-variant-numeric:tabular-nums}
.war-identity-emblem{display:inline-grid;place-items:center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);vertical-align:middle;flex:none;box-sizing:border-box;max-width:100%;overflow:hidden}
.war-identity-emblem img{width:100%;height:100%;display:block;object-fit:contain}
.war-identity-row{width:20px;height:20px;margin-right:4px}
.war-identity-podium{width:42px;height:42px}
.family-battle-medal[data-rank="1"] .war-identity-podium{width:54px;height:54px}
.war-podium-card[data-rank="1"] .war-identity-podium{width:68px;height:68px}
.war-identity-emblem .family-battle-art{width:100%;max-width:100%;height:100%}
@media(max-width:360px){.war-identity-row{width:16px;height:16px;margin-right:3px}}
`;
