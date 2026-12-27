// Isolated DORADCA FAMILY SIMPLE profile. Application source frozen at candidate SHA.
const fs=require("node:fs"),path=require("node:path");
const candidate="17a9a8c63950d391e46e15bc4eb06231c12a47c8",branch="preview/exchange-intelligence-2-0-simple-offline";
const profiles={
 generators:{
  entry:"tests/family-generators-offline.jsx",test:"tests/family-generators-offline.test.mjs",
  output:"build-family-generators-offline",filename:"FAMILY-EXCHANGE-INTELLIGENCE-2.0-SIMPLE-TESTER.html",
  title:"FAMILY — EXCHANGE INTELLIGENCE",required:["FamilyGenerators.jsx","familyGenerators.mjs","FamilyAppearance.jsx","ExchangeIntelligencePanel.jsx","exchangeIntelligenceMetrics.mjs","exchangeIntelligenceDetails.mjs","exchangeIntelligenceInsights.mjs","ExchangeIntelligenceInsights.jsx","exchange-intelligence-offline-stub.mjs"],
  aliases:["./exchangeIntelligenceCapture.mjs$"],stub:"tests/exchange-intelligence-offline-stub.mjs",
  css:root=>' *{box-sizing:border-box}body{margin:0;background:#0a0a12;color:#f0e6d3;font:14px/1.35 Georgia,serif}.demo-shell{max-width:900px;margin:auto;height:100dvh;display:flex;flex-direction:column;overflow:hidden}.demo-header{background:#080808;border-bottom:1px solid var(--family-line,#715c36);padding:10px 12px;color:var(--family-tone,#e8bc5c)}.demo-header h1{font-size:23px;margin:0}.demo-header p{margin:0;color:var(--muted);font-size:11px}.demo-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:8px 12px;border-bottom:1px solid var(--border)}.demo-controls label{font-size:12px;min-width:0;display:grid;gap:4px}.demo-controls button,.demo-controls select,.demo-screen button{font:inherit;min-height:44px;min-width:0;border:1px solid var(--border);background:var(--card);color:var(--accent);border-radius:8px;padding:7px}.demo-scroll{flex:1;min-height:0;overflow:auto;overflow-x:hidden}.demo-content{padding:14px;max-width:900px;margin:0 auto}.demo-screen{border:1px solid var(--border);background:var(--card);padding:14px;border-radius:10px}.demo-screen h2{color:var(--accent);margin:0 0 8px;font-size:17px}.demo-screen p,.demo-note{color:var(--muted);font-size:12px;overflow-wrap:anywhere}.demo-note{margin-top:16px}.demo-shell .family-nav{flex-shrink:0}\n'+["src/familyAppearance.css","src/familyGenerators.css","src/exchangeIntelligence.css"].map(file=>fs.readFileSync(path.join(root,file),"utf8")).join("\n")
 }
};
const workflow=".github/workflows/family-tester-engine.yml";
const changed=["scripts/family-tester-engine.cjs","scripts/family-tester-config.cjs","tests/family-tester-engine.test.cjs","tests/family-tester-browser.mjs","tests/family-generators-offline.jsx","tests/family-generators-offline.test.mjs",".github/workflows/family-tester-engine.yml","vercel.json","tests/exchange-intelligence-offline-stub.mjs"];
module.exports={candidate,branch,profiles,workflow,changed};

