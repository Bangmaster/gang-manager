import React from "react";
import "./gameMirror.css";

export const FAMILY_HEADER_IMAGE = 'url("/static/game-mirror/header-family-friend.webp")';

// One vector crown for the brand and navigation, independent of emoji fonts.
export function FamilyCrown({size=24}){
 return <svg className="gm-family-crown" aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 32 28" fill="none">
  <path d="M3 7l7 6 6-10 6 10 7-6-4 15H7L3 7Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
  <path d="M8 25h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  <circle cx="3" cy="5" r="2" fill="currentColor"/><circle cx="16" cy="2.5" r="2" fill="currentColor"/><circle cx="29" cy="5" r="2" fill="currentColor"/>
  <path d="M10 19h12" stroke="#503713" strokeWidth="1.3" strokeLinecap="round"/>
 </svg>;
}

function Laurel({right=false}){
 return <svg className={"gm-laurel"+(right?" gm-laurel-right":"")} aria-hidden="true" focusable="false" viewBox="0 0 32 56" fill="currentColor">
  <path d="M30 54C8 44 6 22 17 2" fill="none" stroke="currentColor" strokeWidth="1.4"/>
  <path d="M12 14Q3 10 9 2Q17 5 12 14M10 23Q0 21 3 12Q12 14 10 23M12 33Q1 32 2 23Q12 23 12 33M17 43Q5 43 4 34Q14 33 17 43M25 51Q12 54 11 44Q21 43 25 51M13 21Q19 10 24 15Q24 23 13 21M15 31Q23 19 28 24Q27 33 15 31M20 42Q28 31 32 36Q31 44 20 42"/>
 </svg>;
}

// Shared shell for every signed-in view; navigation and actions belong to App.
export default function FamilyHeader({metadata,actions,compact=false}){
 return <div className={"gm-header"+(compact?" gm-header-compact":"")} style={{
  backgroundColor:"#080808","--gm-artwork":FAMILY_HEADER_IMAGE,
  borderBottom:"1px solid var(--family-line,#8e713d)",justifyContent:"space-between",
  alignItems:"center",flexWrap:"wrap",gap:8,position:"sticky",top:0,zIndex:100,
  transform:"translateZ(0)",willChange:"transform",
 }}>
  <div className="gm-header-copy"><div className="gm-app-title">
   <FamilyCrown size={29}/>
   <div className="gm-brand-row"><Laurel/><span className="gm-brand-word">FAMILY</span><Laurel right/></div>
   <div className="gm-brand-subtitle">GANG MANAGER</div>
  </div>{metadata}</div>
  <div className="gm-header-actions" style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",minWidth:0,maxWidth:"100%"}}>{actions}</div>
 </div>;
}
