const fs=require("node:fs"),path=require("node:path");
const candidate="fcff18dbe51e853a65c580e444c33daa5dfdd5c6", branch="preview/command-simple-tester";
const profiles={command:{
 entry:"tests/command-simple-offline.jsx",test:"tests/command-simple-offline.test.mjs",output:"build-command-simple-offline",filename:"FAMILY-COMMAND-2.0-TESTER.html",
 title:"FAMILY — COMMAND 2.0 SIMPLE",required:["CommandCenter","BossAssistant","levelProgress","CalendarView","playerProfile"],
 css:root=>'*{box-sizing:border-box}body{margin:0;background:#101113;color:#eee;font:14px/1.4 system-ui,sans-serif}.demo-shell{max-width:520px;margin:auto;padding:8px;min-width:0;--accent:#e6c27b;--text:#ddd;--muted:#aaa;--border:#57451c;--card:#17171e;--card-solid:#17171e;--bg:#101113}.demo-controls{display:grid;gap:7px;margin-bottom:10px;padding:8px;border:1px solid #55462d;border-radius:8px}.demo-controls strong{color:#e6c27b}.demo-controls label{display:grid;gap:3px}.demo-shell button,.demo-shell input,.demo-shell select{font:inherit;max-width:100%;min-width:0}.demo-controls select,.demo-controls button,.demo-evidence button{color:#e6c27b;background:#242018;border:1px solid #695332;border-radius:6px;padding:8px;min-height:44px;width:100%}.demo-evidence{padding:10px;margin-top:8px;overflow-wrap:anywhere;border:1px solid #55462d;border-radius:8px}.demo-evidence p{margin:6px 0}.demo-controls small{color:#aaa;overflow-wrap:anywhere}\n'+["commandCenter.css","bossAssistant.css","leadership.css","calendarEvents.css"].map(f=>fs.readFileSync(path.join(root,"src",f),"utf8")).join("\n")
}};
const workflow=".github/workflows/family-tester-engine.yml";
const changed=["scripts/family-tester-config.cjs","scripts/family-tester-engine.cjs",".github/workflows/family-tester-engine.yml","tests/family-tester-engine.test.cjs","tests/family-tester-browser.mjs","tests/command-simple-offline.jsx","tests/command-simple-offline.test.mjs","vercel.json"];
module.exports={candidate,branch,profiles,workflow,changed};
