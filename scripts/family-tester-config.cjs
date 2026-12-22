// Pilot profiles; keep the actual application sources and module-specific fixtures intact.
const fs=require("node:fs"),path=require("node:path");
const candidate="2c7150c963381cc1275794680d7438a6f98d1310", branch="preview/family-tester-engine";
const profiles={
 calendar:{
  entry:"tests/smart-calendar-offline.jsx",test:"tests/smart-calendar-offline.test.mjs",
  output:"build-smart-calendar-offline",filename:"FAMILY-SMART-CALENDAR-TESTER.html",
  title:"FAMILY — SMART CALENDAR tester",required:["CalendarView","calendarEvents"],
  css:root=>'body{margin:0;background:#101113;color:#f5f2e9;font:15px/1.45 system-ui,sans-serif}.demo-shell{--accent:#e5b95e;--bg:#101113;--card:#181a1d;--card-solid:#202126;--text:#f5f2e9;--muted:#a8a6a0;--border:#504632;box-sizing:border-box;max-width:480px;margin:auto;padding:12px}.demo-header{color:#e5b95e;display:grid;gap:4px;margin-bottom:12px}.demo-controls{border:1px solid #504632;border-radius:10px;padding:10px;margin-bottom:12px}.demo-controls label{display:grid;gap:5px;font-size:12px;color:#a8a6a0}.demo-controls select,.demo-controls button{background:#242018;color:#e5c27c;border:1px solid #695332;border-radius:8px;padding:9px;font:inherit;min-width:0}.demo-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px}.demo-buttons button{font-size:12px;min-height:42px}.demo-buttons [aria-pressed=true]{border-color:#f68a8a;color:#f68a8a}.demo-footer{font-size:11px;color:#a8a6a0;margin-top:14px;overflow-wrap:anywhere}\n'+fs.readFileSync(path.join(root,"src/calendarEvents.css"),"utf8")
 },
 gangi:{
  entry:"tests/gangi-colors-offline.jsx",test:"tests/gangi-colors-offline.test.mjs",
  output:"build-gangi-colors-offline",filename:"FAMILY-GANGI-COLOR-TESTER.html",
  title:"FAMILY — GANGI COLOR EDITION",required:["GangiClassicView","GangiView","GangiColorControls"],
  css:()=>'*{box-sizing:border-box}body{margin:0;background:#101113;color:#f5f2e9;font:15px/1.45 system-ui,sans-serif}.demo-shell{--accent:#ffd700;--bg:#101113;--card:#181a1d;--card-solid:#181a1d;--text:#f5f2e9;--muted:#a8a6a0;--border:#504632;max-width:520px;margin:auto;padding:12px}.demo-header{color:#ffd700;display:grid;gap:4px;margin-bottom:12px}.demo-header small{color:#b4b1a9;font-size:12px}button,input,select{font-family:inherit}',
  runtime:"automatic",aliases:["./firebase$","./WalkiView$","./versionGuard$"],
  stub:"tests/gangi-colors-offline-stubs.js"
 }
};
const workflow=".github/workflows/family-tester-engine.yml";
const changed=["scripts/family-tester-config.cjs","scripts/family-tester-engine.cjs",workflow,"tests/family-tester-engine.test.cjs","tests/family-tester-browser.mjs","tests/smart-calendar-offline.jsx","tests/smart-calendar-offline.test.mjs","tests/gangi-colors-offline.jsx","tests/gangi-colors-offline.test.mjs","tests/gangi-colors-offline-stubs.js","vercel.json"];
module.exports={candidate,branch,profiles,workflow,changed};
