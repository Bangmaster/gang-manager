import React from "react";
import "./gameMirror.css";

export const FAMILY_HEADER_IMAGE = 'url("/static/game-mirror/header-family-friend.webp")';

// Shared shell for every signed-in view; navigation and actions belong to App.
export default function FamilyHeader({metadata,actions}){
 return <div className="gm-header" style={{
  backgroundColor:"#080808","--gm-artwork":FAMILY_HEADER_IMAGE,
  borderBottom:"2px solid #b8860b",display:"flex",justifyContent:"space-between",
  alignItems:"center",flexWrap:"wrap",gap:8,position:"sticky",top:0,zIndex:100,
  transform:"translateZ(0)",willChange:"transform",
 }}>
  <div className="gm-header-copy"><div className="gm-app-title">⚔ FAMILY — MENADŻER</div>{metadata}</div>
  <div className="gm-header-actions" style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",minWidth:0,maxWidth:"100%"}}>{actions}</div>
 </div>;
}
