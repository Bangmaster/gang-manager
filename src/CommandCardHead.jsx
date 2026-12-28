import React from "react";
import {NavIcon} from "./FamilyAppearance";

// Title bar of a COMMAND card. Looks like the active tab of the navigation bar and reuses its icons.
const OWN={
 alert:<path d="M12 4 3 20h18L12 4Zm0 7v4m0 2.5v.5"/>,
 calendar:<><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></>,
};
export function CommandIcon({id}){
 return OWN[id]?<svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{OWN[id]}</svg>:<NavIcon id={id}/>;
}
export default function CommandCardHead({icon,title,children}){
 return <div className="cc-section-head"><span className="cc-card-icon" aria-hidden="true"><CommandIcon id={icon}/></span><h3>{title}</h3>{children}</div>;
}
