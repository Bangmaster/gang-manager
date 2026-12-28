// Static trusted GANGI stylesheet, delivered with the same JS as its markup.
// Keep selectors unique to GANGI; no user-supplied content in CSS.
export const GANGI_STYLES = `
.gs-summary{background:var(--family-panel,rgba(255,215,0,.065));border:1px solid var(--family-line,rgba(255,215,0,.3));border-radius:12px;padding:12px;margin:10px 0 16px;min-width:0}
.gs-title{font-size:15px;font-weight:bold;color:var(--accent);overflow-wrap:anywhere;margin-bottom:8px}
.gs-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;min-width:0}
.gs-metrics>div{background:rgba(255,255,255,.035);border:1px solid rgba(150,150,150,.13);padding:8px;border-radius:7px;min-width:0}
.gs-metrics small{font-size:11px;color:var(--muted);display:block;line-height:1.35;overflow-wrap:anywhere}
.gs-metrics strong{font-size:15px;display:block;margin:4px 0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;line-height:1.2}
.gs-summary .gs-metrics strong{font-size:19px}
.gs-benchmark{font-size:12px;line-height:1.5;margin-top:10px}
.gs-ranking-head{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}
.gs-ranking-head label{font-size:12px;color:var(--muted)}
.gs-ranking-head select{display:block;width:100%;min-height:44px;margin-top:4px}
.gs-ranking{display:grid;gap:9px;min-width:0}
.gs-gang{min-width:0;border:1px solid var(--border);border-radius:10px;padding:10px;background:rgba(0,0,0,.14)}
.gs-own{border-color:var(--family-line,rgba(255,215,0,.55));background:var(--family-surface,rgba(255,215,0,.055))}
.gs-gang-toggle{display:flex;align-items:center;width:100%;gap:7px;min-height:44px;text-align:left;background:transparent;color:var(--text);border:0;cursor:pointer;padding:0 0 7px;box-sizing:border-box}
.gs-gang-toggle strong{flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px}
.gs-rank{color:var(--muted);font-size:11px;white-space:nowrap}
.gs-dot{width:9px;height:9px;border-radius:50%;flex:none}
.gs-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;font-size:10px;color:var(--muted);margin-top:8px;overflow-wrap:anywhere}
.gs-explain{font-size:12px;line-height:1.5;color:var(--muted);margin-top:12px}
.gs-explain summary{cursor:pointer;color:var(--accent);padding:7px 0}
.gs-player-table{table-layout:fixed}
.gs-player-table th:first-child{width:42%}
.gs-player-table th:not(:first-child),.gs-player-table td:not(:first-child){text-align:right;padding:5px 2px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.gs-player-table tr{border-bottom:1px solid rgba(150,150,150,.13)}
.gs-history-row{display:flex;gap:6px;flex-wrap:wrap;font-size:12px;align-items:center;padding:5px 0;border-bottom:1px solid rgba(150,150,150,.1)}
.gs-history-row>span{flex:1 1 50px;min-width:0;overflow-wrap:anywhere}
.gs-duels{display:grid;gap:8px;min-width:0}
.gs-duel-card{padding:9px;border:1px solid var(--border);border-radius:8px;min-width:0}
.gs-duel-header{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:12px;margin-bottom:8px}
.gs-duel-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.gs-duel-player{padding:8px;background:rgba(255,255,255,.035);border-radius:6px;display:flex;flex-direction:column;gap:4px;min-width:0;overflow-wrap:anywhere;font-size:12px}
.gs-duel-player small{color:var(--muted);font-size:10px}
.gs-duel-player strong{font-size:15px;font-variant-numeric:tabular-nums}
.gs-duel-player:first-child{border:1px solid var(--family-line,rgba(255,215,0,.2))}
.gs-duel-player:first-child small{color:var(--accent)}
@media(min-width:700px){.gs-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}.gs-summary .gs-metrics{grid-template-columns:repeat(4,minmax(0,1fr))}.gs-ranking-head{flex-direction:row;align-items:end;justify-content:space-between}.gs-ranking-head label{min-width:240px}}
@media(max-width:359px){.gs-gang{padding:7px}.gs-metrics>div{padding:6px}.gs-metrics strong{font-size:14px}.gs-summary .gs-metrics strong{font-size:16px}}

/* GANGI 2.2: 6 wartości w trzech parach, bez bocznego przewijania. */
.gs-view-switch{display:flex;gap:6px;margin:6px 0 10px}
.gs-view-switch button{flex:1;min-height:44px;background:rgba(255,255,255,.035);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:13px;font-weight:bold;cursor:pointer}
.gs-view-switch button[aria-pressed=true]{border-color:var(--family-line,#bfa12d);color:var(--accent);background:var(--family-surface,rgba(255,215,0,.09))}
.gs-quick{min-width:0;font-variant-numeric:tabular-nums}
.gs-quick-grid{display:grid;grid-template-columns:minmax(0,1.2fr) repeat(3,minmax(0,1fr));align-items:center;gap:4px;padding:6px 3px;box-sizing:border-box;width:100%;text-align:right}
.gs-quick-head{font-size:10px;line-height:1.35;color:var(--muted);border-bottom:1px solid var(--border)}
.gs-quick-head span{min-width:0;overflow-wrap:anywhere}
.gs-quick-head span:first-child{text-align:left}
.gs-quick-item{border-bottom:1px solid rgba(150,150,150,.19);min-width:0}
.gs-quick-own{background:var(--family-surface,rgba(255,215,0,.08));box-shadow:inset 2px 0 var(--family-tone,#ffd700)}
.gs-quick-row{font-family:inherit;border:0;border-radius:0;background:transparent;color:var(--text);cursor:pointer;min-height:57px}
.gs-quick-row:focus-visible{outline:2px solid var(--family-tone,#ffd700);outline-offset:-2px}
.gs-quick-name{min-width:0;text-align:left;overflow-wrap:anywhere}
.gs-quick-name small{display:flex;align-items:center;gap:4px;color:var(--muted);font-size:10px;line-height:1.2}
.gs-quick-name strong{display:block;font-size:12px;line-height:1.2}
.gs-quick-own .gs-quick-name strong{color:var(--accent)}
.gs-quick-values{display:flex;flex-direction:column;gap:4px;line-height:1.25;min-width:0;font-size:11px;overflow-wrap:anywhere}
.gs-quick-values b{font-size:12px}
.gs-quick-values>span{color:var(--muted)}
.gs-quick-detail{padding:5px 3px 10px;min-width:0}
.gs-quick-note{font-size:11px;color:var(--muted);margin-top:8px;line-height:1.4}
@media(min-width:700px){.gs-quick-grid{grid-template-columns:minmax(0,1.7fr) repeat(3,minmax(0,1fr));gap:12px;padding:8px}.gs-quick-values,.gs-quick-values b,.gs-quick-name strong{font-size:14px}.gs-quick-head{font-size:12px}}
@media(max-width:359px){.gs-quick-grid{gap:3px;padding-inline:2px}.gs-quick-values,.gs-quick-values b,.gs-quick-name strong{font-size:11px}.gs-quick-head{font-size:9px}}

.gs-gap-box{padding:9px;margin:8px 0;border:1px solid var(--family-line,rgba(255,215,0,.2));border-radius:8px;font-size:12px;line-height:1.55;overflow-wrap:anywhere}.gs-gap-box>strong{color:var(--accent)}.gs-gap-box>div{color:var(--muted)}.gs-gap-box b{color:var(--text)}.gs-metric-switch{margin-top:-4px}.gs-metric-switch button{font-size:12px}

.gs-review{color:#fa0;font-size:12px;line-height:1.45;overflow-wrap:anywhere}.gs-review summary{cursor:pointer;min-height:32px}.gs-review p,.gs-review small{color:var(--muted);font-size:11px}.gs-review small{display:block;margin:4px 0}.gs-review-item{padding:9px 5px;border-top:1px solid var(--border)}.gs-review-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:6px 0}.gs-review button{min-height:44px;background:var(--family-surface,rgba(255,215,0,.06));color:var(--accent);border:1px solid var(--border);border-radius:7px;white-space:normal;overflow-wrap:anywhere}.gs-review-actions button:first-child{color:#00e676}.gs-review button:disabled{opacity:.5}.gs-review label{display:block;margin:6px 0}.gs-review select{display:block;width:100%;max-width:100%;min-height:44px;box-sizing:border-box}.gs-review-decision{display:flex;flex-direction:column;gap:4px;border-top:1px solid var(--border);padding:6px 0}

`;
