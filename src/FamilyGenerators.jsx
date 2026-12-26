import React from "react";
import {canUseGenerators,GENERATORS,generatorLabel} from "./familyGenerators.mjs";
import "./familyGenerators.css";
import ExchangeIntelligencePanel from "./ExchangeIntelligencePanel";
export function GeneratorsPanel({user,onOpen}){
 if(!canUseGenerators(user))return null;
 return <section className="fg-panel" aria-label="Generatory rozpisek">
  <h2>Generatory rozpisek</h2>
  <div className="fg-grid">{GENERATORS.map(g=><button type="button" className="fg-tile" key={g.id} data-generator={g.id} onClick={()=>onOpen(g.id)}>
   <span className="fg-icon" aria-hidden="true">{g.icon}</span><strong>{g.label}</strong><span className="fg-description">{g.description}</span>
  </button>)}</div>
  <ExchangeIntelligencePanel user={user}/>
 </section>;
}
export function GeneratorToolbar({user,tab,type,onBack}){
 if(!canUseGenerators(user))return null;
 return <div className="fg-toolbar"><button type="button" onClick={onBack}>‹ Generatory</button><strong>{generatorLabel(tab,type)}</strong></div>;
}
