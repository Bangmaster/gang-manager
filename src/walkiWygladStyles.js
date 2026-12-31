// WALKI layout: navigation, framed form and folding battle list. Trusted inline CSS, like the other WALKI styles.
export const WALKI_WYGLAD_STYLES=`
.family-walki-view{--w-panel:var(--family-panel,#101012);--w-surface:var(--family-surface,#30271a);--w-line:var(--family-line,#715c36);--w-tone:var(--family-tone,#efce85);--w-muted:var(--family-muted,#b0a695);--w-ink:var(--family-ink,#eee);--w-soft:color-mix(in srgb,var(--w-line) 45%,var(--w-panel))}
.wk-nav{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px;padding:4px;margin-bottom:12px;border:1px solid var(--w-line);border-radius:12px;background:var(--w-panel)}
.wk-nav button{font:inherit;font-size:12px;line-height:1.2;min-width:0;min-height:56px;padding:7px 0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;border:1px solid transparent;border-radius:9px;background:none;color:var(--w-muted);cursor:pointer}
.wk-nav button[aria-current]{border-color:var(--w-tone);background:var(--w-surface);color:var(--w-tone)}
.wk-nav svg,.wk-strzalka{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.wk-tytul{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;color:var(--w-ink);font-size:13px}
.wk-tytul h2{margin:0;font-size:22px;line-height:1.2;color:var(--w-tone)}
.wk-tytul b,.wk-chip{font-weight:bold}.wk-w{color:#93d0a8}.wk-p{color:#f0a0a0}
.wk-tytul button{font:inherit;min-height:44px;padding:0 4px;border:0;background:none;color:var(--w-tone);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.wk-pomoc{margin:0 0 12px;padding:0 0 0 20px;color:var(--w-ink);font-size:14px;line-height:1.5}
.wk-ramka{box-sizing:border-box;margin-bottom:12px;border:1px solid var(--w-line);border-radius:10px;background:var(--w-panel);color:var(--w-ink);font-size:14px;line-height:1.4;overflow:hidden}
.wk-ramka>header{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:4px 13px;box-sizing:border-box;background:var(--w-surface);border-bottom:1px solid var(--w-line);font-size:13px}
.wk-ramka>header h3{margin:0;font-size:15px;color:var(--w-tone)}
.wk-tresc{padding:13px;display:grid;grid-template-columns:minmax(0,1fr);gap:11px}
.wk-tresc p{margin:0;font-size:13px;color:var(--w-muted)}
.wk-pole{display:grid;gap:5px;font-size:13px;color:var(--w-muted)}
.wk-pole input,.wk-minuty input{box-sizing:border-box;width:100%;min-height:44px;padding:8px 11px;font:inherit;font-size:16px;color:var(--w-ink);background:var(--w-surface);border:1px solid var(--w-line);border-radius:8px}
.wk-minuty{display:grid;grid-template-columns:minmax(0,1fr) 76px;gap:10px;align-items:center}
.wk-minuty input{text-align:center;color:var(--w-tone)}.wk-minuty small{display:block;font-size:12px;color:var(--w-muted)}
.wk-dwa,.wk-trzy{display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}.wk-trzy{grid-template-columns:repeat(3,minmax(0,1fr))}
.wk-jeden{grid-template-columns:minmax(0,1fr)}
.wk-btn{box-sizing:border-box;min-width:0;min-height:44px;padding:8px 6px;display:flex;align-items:center;justify-content:center;gap:6px;text-align:center;font:inherit;font-size:14px;line-height:1.25;color:var(--w-tone);background:var(--w-surface);border:1px solid var(--w-line);border-radius:8px;cursor:pointer;overflow-wrap:anywhere}
.wk-trzy .wk-btn{font-size:13px}
.wk-btn[aria-pressed=false]{color:var(--w-ink);background:var(--w-panel)}
.wk-btn[aria-pressed=true]{border-color:var(--w-tone);font-weight:bold}
.wk-btn.wk-w[aria-pressed=true]{color:#93d0a8;border-color:#93d0a8;background:#0f2a1d}
.wk-btn.wk-p[aria-pressed=true]{color:#f0a0a0;border-color:#f0a0a0;background:#33151a}
.wk-btn.wk-glowny{background:var(--w-tone);border-color:var(--w-tone);color:#17120a;font-weight:bold}
.wk-btn:disabled,.wk-btn.wk-stop{background:var(--w-panel);border-color:var(--w-soft);color:var(--w-muted);font-weight:normal;cursor:default}
.wk-btn.wk-usun{color:#f0a0a0;border-color:#8d4a4a;background:var(--w-panel)}
.wk-plik{position:relative}
.wk-plik input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:inherit;font-size:16px}
.wk-plik:focus-within,.wk-btn:focus-visible,.wk-nav button:focus-visible,.wk-wiersz:focus-visible,.wk-zwin:focus-visible,.wk-tytul button:focus-visible{outline:2px solid var(--w-tone);outline-offset:2px}
.family-battle.wk-zwinieta{margin:0 0 10px;border:1px solid var(--w-line);border-radius:10px;background:var(--w-panel);box-shadow:none;overflow:hidden}
.family-battle.wk-zwinieta:has(+ .wk-zwinieta){margin-bottom:0;border-bottom-color:var(--w-soft);border-bottom-left-radius:0;border-bottom-right-radius:0}
.wk-zwinieta + .wk-zwinieta{border-top:0;border-top-left-radius:0;border-top-right-radius:0}
.wk-wiersz{box-sizing:border-box;width:100%;min-height:62px;padding:9px 12px;display:grid;grid-template-columns:40px minmax(0,1fr) auto 26px 12px;gap:10px;align-items:center;text-align:left;font:inherit;font-size:14px;line-height:1.3;color:var(--w-ink);background:none;border:0;cursor:pointer}
.wk-wiersz .family-battle-art{width:40px}
.wk-wiersz strong{display:block;font-size:15px;overflow-wrap:anywhere}.wk-wiersz small{display:block;font-size:12px;color:var(--w-muted);overflow-wrap:anywhere}
.wk-wiersz>span:nth-of-type(3){color:var(--w-tone);white-space:nowrap}
.wk-chip{width:26px;height:26px;display:grid;place-items:center;border-radius:7px;font-size:13px;background:var(--w-surface);color:var(--w-muted)}
.wk-chip.wk-w{background:#0f2a1d;color:#93d0a8}.wk-chip.wk-p{background:#33151a;color:#f0a0a0}
.wk-strzalka{color:var(--w-muted)}
.wk-zwin{flex:none;width:44px;height:44px;margin:-8px 0;display:grid;place-items:center;border:0;background:none;color:#eee;cursor:pointer}
.wk-zwin .wk-strzalka{color:inherit}
.wk-body{padding:12px 13px}
.wk-edycja{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-top:10px;padding:11px;border:1px solid var(--w-line);border-radius:8px;background:var(--w-surface)}
.wk-edycja .wk-btn{background:var(--w-panel)}
.wk-body .family-battle-details-toggle{margin:0}
.family-walki-view .family-battle-level-row select{color:var(--w-ink);background:var(--w-panel);border:1px solid var(--w-line);border-radius:4px;min-height:30px}
.family-walki-view .family-battle-level-row input[type=checkbox]{width:20px;height:20px;accent-color:var(--w-tone)}
.wk-pusto{padding:28px 14px;text-align:center;color:var(--w-ink);border:1px solid var(--w-line);border-radius:10px;background:var(--w-panel)}
.wk-pusto small{display:block;margin-top:6px;font-size:13px;color:var(--w-muted)}
.wk-sezony{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-bottom:12px}
.wk-strategia{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 12px}
@media(max-width:359px){.wk-nav button{font-size:11px}.wk-wiersz{gap:7px;padding:9px 9px}.wk-tresc{padding:11px}}
`;
