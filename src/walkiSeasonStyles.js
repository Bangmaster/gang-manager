// Static trusted stylesheet, delivered with the same JS as the WAR ROOM markup.
// Scoped to this view; independent of the external CRA CSS asset and no user content.
export const WAR_ROOM_STYLES = `
.family-war-room{color:var(--family-ink,#e2ddd0);display:grid;gap:12px;min-width:0;max-width:100%;overflow-wrap:anywhere}
.family-war-room *{box-sizing:border-box}
.war-hero{background:linear-gradient(180deg,#0b0b0bc9,#17120eef),var(--war-art) center/cover;border:1px solid var(--family-line,#a68b4c);border-radius:12px;text-align:center;padding:20px 10px 16px;box-shadow:inset 0 0 25px #0008}
.family-war-room .family-battle-art{display:inline-grid;place-items:center;aspect-ratio:1;width:54px;max-width:100%;min-width:0;vertical-align:middle}
.family-war-room .family-battle-art img{display:block;width:100%;height:auto;max-height:100%;object-fit:contain}
.family-war-room .family-battle-art-fallback{color:var(--family-tone,#e2c47d);font-size:30px;line-height:1}
.family-war-room .war-hero .family-battle-art{width:88px;max-width:88px}
.war-hero h2{color:var(--family-tone,#e9c779);font-size:clamp(21px,5.5vw,32px);letter-spacing:1.6px;margin:6px 0}
.war-hero p,.war-note{font-size:12px;color:var(--family-muted,#c5bdac);line-height:1.5;margin:4px 0}
.war-eyebrow{font-size:10px;font-weight:bold;letter-spacing:2px;color:var(--family-muted,#c7ac75);margin-top:8px}
.war-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.war-kpi{background:linear-gradient(145deg,var(--family-surface,#272118),var(--family-panel,#161514));border:1px solid var(--family-line,#655333);border-radius:9px;padding:12px 6px;text-align:center;display:grid;gap:4px;align-content:center;min-height:84px}
.war-kpi strong{font-size:clamp(19px,5vw,27px);color:var(--family-tone,#e6c77e);font-variant-numeric:tabular-nums}
.war-kpi span,.war-section small{font-size:11px;color:var(--family-muted,#c4b8a4)}
.war-section{margin:0;border:1px solid var(--family-line,var(--family-line,#51432d));background:linear-gradient(145deg,var(--family-surface,#1c1a17),var(--family-panel,#121214));border-radius:10px;min-width:0}
.war-section h3{margin:12px;font-size:14px;color:var(--family-tone,#e3c484)}
.war-section summary{min-height:48px;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;padding:12px;font-size:14px;font-weight:bold;color:var(--family-tone,#e4c581);cursor:pointer;list-style:none}
.war-section summary::-webkit-details-marker{display:none}
.war-section summary:after{content:"▾";margin-left:auto;color:var(--family-tone,#ddc28a)}
.war-section[open]>summary:after{content:"▴"}
.war-section summary:focus-visible,.war-report-toggle:focus-visible,.war-edit:focus-visible{outline:2px solid var(--family-tone,#efd68c);outline-offset:-2px}
.war-content{padding:10px;min-width:0;border-top:1px solid var(--family-line,#403725)}
.war-content div[style*="font-size: 10px"],.war-content div[style*="font-size: 11px"],.war-content span[style*="font-size: 10px"],.war-content span[style*="font-size: 11px"]{font-size:12px!important}
.war-content .war-attendance{grid-template-columns:minmax(0,1fr) repeat(5,minmax(25px,auto))!important;gap:4px!important}
.war-content .war-attendance>div{font-size:11px!important;overflow-wrap:anywhere}
.war-podium{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:5px;padding:0 8px 10px}
.war-podium-1{grid-template-columns:minmax(0,1fr)}.war-podium-2{grid-template-columns:repeat(2,minmax(0,1fr))}
.war-podium-card{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:3px;padding:9px 3px;background:var(--family-surface,#1c1a17);border:1px solid #8a7959;border-radius:8px;min-height:115px;min-width:0}
.war-podium-card b{font-size:12px;max-width:100%}.war-podium-card strong{color:var(--family-tone,#e9cd8c)}.war-podium-card span{font-size:12px}
.war-podium-card[data-rank="1"]{min-height:152px;border-color:#d6af57;background:linear-gradient(#32291a,#191713)}
.family-war-room .war-podium-card[data-rank="1"] .family-battle-art{width:68px}.war-podium-card[data-rank="3"]{border-color:#966e4e}
.war-podium-3 [data-rank="1"]{grid-column:2;grid-row:1}.war-podium-3 [data-rank="2"]{grid-column:1;grid-row:1}.war-podium-3 [data-rank="3"]{grid-column:3;grid-row:1}
.war-trend-row,.war-priority-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;padding:10px 0;border-bottom:1px solid var(--family-line,#403725);font-size:13px}
.war-trend-row>b,.war-priority-row>strong{color:var(--family-tone,#e6c77e)}
.war-trend-row small,.war-priority-row small{grid-column:1/-1}
.war-bar{height:7px;grid-column:1/-1;background:var(--family-surface,#302c26);border-radius:5px;overflow:hidden}.war-bar i{display:block;height:100%;background:linear-gradient(90deg,#8c713e,#e4c581);border-radius:5px}
.war-edit{min-width:44px;min-height:44px;background:var(--family-surface,#352a17);border:1px solid var(--family-line,#7d643a);color:var(--family-tone,#e4c581);border-radius:6px;cursor:pointer}
.war-report-toggle{border:0;color:inherit;font:inherit;width:100%;min-height:44px;text-align:left;overflow-wrap:anywhere}
@media(prefers-reduced-motion:reduce){.family-war-room *{animation:none!important;transition:none!important}}

.war-empty{text-align:center;padding:12px}
.war-content .war-attendance>div{line-height:1.6}
.war-content .war-attendance>div:nth-child(-n+6){color:var(--family-muted,#c5bdac)!important}
.war-content button:not(.war-edit){min-height:44px}
.war-content .war-report-toggle{background:var(--family-surface,#1b1916)}
.family-war-room .war-positive{color:#77d59b;font-style:normal}.family-war-room .war-negative{color:#ff8585;font-style:normal}
.war-balance{display:flex;height:8px;overflow:hidden;border-radius:8px;background:var(--family-surface,#35302a)}.war-balance i:first-child{background:#459b68}.war-balance i:last-child{background:#bb5353}
.war-comparison-row,.war-command-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:9px 0;border-bottom:1px solid var(--family-line,#403725);font-size:13px}.war-comparison-row small{grid-column:1/-1}
.war-command-group{margin:8px 0;padding:8px;border:1px solid var(--family-line,#51432d);border-radius:8px}.war-command-group h4{display:flex;justify-content:space-between;gap:8px;font-size:13px;color:var(--family-tone,#e4c581);margin:0 0 5px}
.war-rank-label{display:grid;gap:6px;color:var(--family-tone,#e4c581);font-size:13px}.war-rank-label select{width:100%;min-height:44px;background:var(--family-surface,#211e18);color:#eee;border:1px solid var(--family-line,#a68b4c);border-radius:8px;padding:8px}.war-rank-value{font-size:13px;color:var(--family-muted,#c5bdac);padding:5px 0}.war-rank-value strong{color:var(--family-tone,#e4c581)}
.war-badge-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.war-badge-card{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:8px 4px;background:var(--family-surface,#1a1815);border:1px solid var(--family-line,#51432d);border-radius:8px;min-width:0}.war-badge-card.earned{border-color:#b39559;background:linear-gradient(#2c2417,#181612)}.war-badge-card b{font-size:12px;color:var(--family-tone,#e4c581)}.war-badge-card small{font-size:11px;overflow-wrap:anywhere}.war-badge{display:inline-block;width:48px;height:54px;flex-shrink:0;vertical-align:middle}.war-badge-card .war-badge{width:64px;height:72px}.war-badge-small{width:22px;height:25px;margin:2px}.war-badge-fallback{font-size:18px}
.family-war-room .war-ranked-player{font-variant-numeric:tabular-nums;margin-bottom:8px!important;min-width:0}
.war-rank-head{display:grid;grid-template-columns:24px minmax(0,1fr) auto;align-items:center;gap:6px;min-height:44px}
.war-rank-head-admin{grid-template-columns:24px minmax(0,1fr) auto 44px}
.war-rank-place{font-weight:bold;font-size:14px}.war-rank-name{font-size:13px;font-weight:bold;color:#eee;min-width:0;overflow-wrap:anywhere}.war-rank-entries{font-size:11px;color:var(--family-muted,#c5bdac);text-align:right;white-space:nowrap}
.family-war-room .war-rank-value{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 8px;padding:8px 0;margin:3px 0 7px;border-top:1px solid var(--family-line,#51432d);border-bottom:1px solid var(--family-line,#51432d);min-height:38px}.war-rank-value small{grid-column:1/-1;color:var(--family-muted,#c5bdac)}.war-rank-value strong{text-align:right;font-size:15px}
.war-rank-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.war-rank-stat{display:grid;align-content:start;gap:4px;padding:7px;min-width:0;min-height:55px;background:#11111155;border-radius:5px}.war-rank-stat span{font-size:11px;color:var(--family-muted,#c5bdac);line-height:1.2}.war-rank-stat strong{font-size:14px;color:var(--family-tone,#e4c581);line-height:1.25;overflow-wrap:anywhere}.war-rank-stat small{font-size:11px;color:var(--family-muted,#c5bdac);line-height:1.2;min-height:13px}.war-rank-level{grid-column:1/-1;grid-template-columns:1fr 1fr;align-items:center;min-height:38px}.war-rank-level strong{text-align:right}.war-rank-level em{font-style:normal}
/* Always visible overview tables, using the existing report palette. */
.war-summary-body{padding:0 6px 6px;min-width:0}
.war-summary-sort{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-bottom:8px}
.war-summary-sort button{min-width:0;min-height:44px;background:var(--family-surface,#211e18);color:var(--family-tone,#e5c27b);border:1px solid var(--family-line,#655334);border-radius:6px;padding:5px;font:inherit;font-size:12px;font-weight:bold}
.war-summary-sort button[aria-pressed=true]{background:var(--family-button,#4b3920);color:var(--family-button-text,#e5c27b);border-color:var(--family-tone,#d6af57)}
.war-summary-sort button:focus-visible{outline:2px solid var(--family-tone,#efd68c);outline-offset:-2px}
.war-overview-table{width:100%;table-layout:fixed;border-collapse:collapse;background:#101012;font-variant-numeric:tabular-nums;font-size:clamp(11px,3vw,14px)}
.war-overview-table th,.war-overview-table td{text-align:right;padding:6px 3px;overflow-wrap:anywhere;line-height:1.25;font-weight:normal}
.war-overview-table thead th{color:var(--family-muted,#c5bdac);border-bottom:1px solid var(--family-line,#655334);font-size:11px;font-weight:bold}
.war-overview-table th[scope=row]{text-align:left;color:#eee}
.war-overview-table tbody tr:nth-child(even){background:var(--family-surface,#211e18)}
.war-damage-table th:first-child{width:8%}.war-damage-table th:nth-child(2){width:29%;text-align:left}.war-damage-table th:nth-child(3){width:24%}.war-damage-table th:nth-child(4){width:23%}
.war-damage-table td:first-child{color:var(--family-muted,#c5bdac)}.war-damage-value{color:#e5c27b;font-weight:bold!important}
.war-attendance th:first-child{width:34%;text-align:left}.war-attendance th:last-child{width:17%}
.war-overview-table .war-positive,.war-overview-table .war-negative,.war-excused{font-weight:bold}.war-excused{color:#e5c27b}
.war-summary-body>.war-note{font-size:11px;padding:4px 2px}
.war-threshold-details{border-top:1px solid var(--family-line,#403725);margin-top:8px}
.war-threshold-details summary{padding:6px 2px;font-size:12px;min-height:48px}
.war-threshold-table th:first-child{width:50%;text-align:left}
.war-social-controls{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}.war-social-controls button,.war-social-save{background:var(--family-surface,#211e18);color:var(--family-tone,#e5c27b);border:1px solid var(--family-line,#655334);border-radius:6px;padding:8px;min-height:44px;font-weight:bold}.war-social-controls button[aria-pressed=true]{background:var(--family-button,#4b3920);color:var(--family-button-text,#e5c27b);border-color:var(--family-tone,#d6af57)}.war-social-save{width:100%;margin-top:8px}
.war-social-sheet{border:1px solid #8b713d;background:#101012;border-radius:7px;padding:5px;min-width:0}.war-social-sheet header{text-align:center;padding:5px 0;color:#e5c27b}.war-social-sheet header img{object-fit:contain;display:block;margin:auto}.war-social-sheet header h3{margin:4px 0;font-size:16px}.war-social-sheet header p,.war-social-sheet header b{font-size:11px;margin:4px 0}.war-social-sheet table{width:100%;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:11px}.war-social-sheet th,.war-social-sheet td{padding:5px 2px;text-align:right;overflow-wrap:anywhere;line-height:1.15}.war-social-sheet th{color:var(--family-muted,#c5bdac);border-bottom:1px solid var(--family-line,#655334);font-size:10px}.war-social-sheet th:first-child{width:7%}.war-social-sheet th:nth-child(2){width:30%}.war-social-sheet th:nth-child(2),.war-social-sheet td:nth-child(2){text-align:left;color:#eee}.war-social-sheet tbody tr:nth-child(even){background:var(--family-surface,#211e18)}.war-social-sheet td:nth-child(3){color:#e5c27b}.war-social-sheet footer{text-align:center;color:var(--family-muted,#c5bdac);font-size:10px;line-height:1.4;padding:7px 0 2px}
`;
