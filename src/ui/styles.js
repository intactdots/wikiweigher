export const STYLES = `
.cx-card, .cx-pill {
  font-family: Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; letter-spacing: -0.05px; box-sizing: border-box;
  --cx-acc: #0078d4;
  --cv:#ffffff; --s1:#f5f6f8; --s2:#eceef1; --ink:#14161b; --imut:#2b3038; --mut:#666c76; --sub:#6b717b;
  --line:#e3e5ea; --line2:#cfd2d9; --ok:#1f9a3c; --warn:#b3781c;
  --acc2: color-mix(in srgb, var(--cx-acc), #000000 6%);
  --acc-soft: color-mix(in srgb, var(--cx-acc) 12%, transparent);
  --acc-line: color-mix(in srgb, var(--cx-acc) 38%, transparent);
  --shadow: 0 10px 34px rgba(15,18,26,.16), 0 2px 8px rgba(15,18,26,.08);
}
@media (prefers-color-scheme: dark) {
  .cx-card:not([data-theme="light"]), .cx-pill:not([data-theme="light"]) {
    --cv:#0f1011; --s1:#141516; --s2:#18191a; --ink:#f7f8f8; --imut:#d0d6e0; --mut:#8a8f98; --sub:#7f848d;
    --line:#23252a; --line2:#34343a; --ok:#27a644; --warn:#e5a33d;
    --acc2: color-mix(in srgb, var(--cx-acc), #ffffff 45%);
    --shadow: 0 16px 44px rgba(0,0,0,.55), 0 2px 10px rgba(0,0,0,.45);
  }
}
.cx-card[data-theme="dark"], .cx-pill[data-theme="dark"] {
  --cv:#0f1011; --s1:#141516; --s2:#18191a; --ink:#f7f8f8; --imut:#d0d6e0; --mut:#8a8f98; --sub:#7f848d;
  --line:#23252a; --line2:#34343a; --ok:#27a644; --warn:#e5a33d;
  --acc2: color-mix(in srgb, var(--cx-acc), #ffffff 45%);
  --shadow: 0 16px 44px rgba(0,0,0,.55), 0 2px 10px rgba(0,0,0,.45);
}
.cx-card * { box-sizing: border-box; }
.cx-card { width: 306px; background:var(--cv); color:var(--ink); border:1px solid var(--line); border-radius:14px; overflow:hidden; box-shadow:var(--shadow); font-size:13px; }
.cx-head { display:flex; align-items:center; gap:8px; padding:11px 13px; background:var(--s1); border-bottom:1px solid var(--line); cursor:grab; user-select:none; touch-action:none; }
.cx-head:active { cursor:grabbing; }
.cx-head-title { display:inline-flex; align-items:center; gap:7px; font-weight:600; font-size:13px; letter-spacing:-0.2px; }
.cx-head-title svg, .cx-pill-logo svg { display:block; border-radius:5px; }
.cx-spacer { flex:1; }
.cx-icon-btn { display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; padding:0; border:none; background:none; color:var(--sub); cursor:pointer; border-radius:6px; }
.cx-icon-btn:hover { background:var(--s2); color:var(--ink); }
.cx-best { padding:14px 15px; border-bottom:1px solid var(--line); }
.cx-best-label { font-size:11.5px; color:var(--acc2); font-weight:600; }
.cx-best-main { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:10px; align-items:center; margin-top:2px; min-height:32px; }
.cx-best-title { line-height:1.25; overflow-wrap:anywhere; }
.cx-best-name { font-size:17px; font-weight:650; letter-spacing:-0.3px; color:var(--ink); }
.cx-best-own { font-size:12px; color:var(--sub); margin-inline-start:7px; }
.cx-best-title .cx-badge { margin-inline-start:6px; }
.cx-open { display:inline-flex; align-items:center; gap:5px; border:none; background:var(--cx-acc); color:var(--cx-ink,#fff); cursor:pointer; font-size:12.5px; font-weight:600; padding:7px 12px; border-radius:8px; font-family:inherit; }
.cx-open:hover { filter:brightness(1.08); }
.cx-now { display:inline-flex; align-items:center; gap:5px; font-size:12px; color:var(--mut); }
.cx-now svg { width:14px; height:14px; color:var(--acc2); }
.cx-open svg { width:13px; height:13px; }
.cx-best-reason { font-size:11.5px; color:var(--mut); margin-top:2px; line-height:1.45; }
.cx-translate { display:inline-flex; align-items:center; gap:6px; margin-top:11px; padding:6px 11px; border:1px solid var(--line2); background:var(--cv); color:var(--acc2); border-radius:8px; cursor:pointer; font-size:11.5px; font-weight:500; font-family:inherit; }
.cx-translate:hover { background:var(--s1); }
.cx-translate svg { width:13px; height:13px; }
.cx-sourced { display:flex; align-items:center; gap:7px; margin-top:12px; padding:9px 11px; border-radius:9px; background:var(--acc-soft); flex-wrap:wrap; }
.cx-sourced-icon { display:inline-flex; color:var(--cx-acc); }
.cx-sourced-icon svg { width:13px; height:13px; }
.cx-sourced-label { font-size:11.5px; color:var(--mut); font-weight:600; }
.cx-sourced-link { display:inline-flex; align-items:center; gap:4px; border:none; background:none; color:var(--acc2); font-size:12px; padding:0; font-family:inherit; font-weight:650; text-align:start; }
button.cx-sourced-link { cursor:pointer; }
.cx-sourced-link svg { width:12px; height:12px; }
.cx-loading { padding:16px 15px; color:var(--mut); font-size:12px; border-bottom:1px solid var(--line); display:flex; align-items:center; gap:9px; }
.cx-loading::before { content:""; width:13px; height:13px; border-radius:50%; border:2px solid var(--line2); border-top-color:var(--cx-acc); animation:cxspin .7s linear infinite; flex:none; }
@keyframes cxspin { to { transform:rotate(360deg); } }
.cx-colhead, .cx-row { display:grid; grid-column:1/-1; grid-template-columns:minmax(84px,1fr) minmax(40px,auto) minmax(34px,auto) minmax(34px,auto); grid-template-columns:subgrid; align-items:center; min-height:32px; }
.cx-colhead { position:sticky; top:0; z-index:1; background:var(--cv); padding:4px 6px 0; font-size:11.5px; color:var(--sub); font-weight:600; white-space:nowrap; }
.cx-colhead span:nth-child(n+3) { text-align:end; }
.cx-rows { padding:0 8px 8px; display:grid; grid-template-columns:minmax(84px,1fr) minmax(40px,auto) minmax(34px,auto) minmax(34px,auto); column-gap:7px; align-content:start; max-height:232px; overflow-y:auto; overflow-x:hidden; scrollbar-width:thin; scrollbar-color:var(--line2) transparent; }
.cx-rows::-webkit-scrollbar { width:8px; }
.cx-rows::-webkit-scrollbar-track { background:transparent; }
.cx-rows::-webkit-scrollbar-thumb { background:var(--line2); border-radius:10px; border:2px solid transparent; background-clip:padding-box; }
.cx-rows::-webkit-scrollbar-thumb:hover { background:var(--mut); background-clip:padding-box; }
.cx-row { border:none; background:none; padding:3px 6px; margin:0; border-radius:8px; cursor:pointer; text-align:start; color:inherit; font:inherit; }
.cx-row:hover { background:var(--s1); }
.cx-row-name { min-width:0; font-size:12px; line-height:14px; color:var(--imut); overflow-wrap:break-word; }
.cx-keep { white-space:nowrap; }
.cx-you { display:inline-block; margin-inline-start:6px; padding:0 5px; border-radius:4px; background:color-mix(in srgb, var(--cx-acc) 18%, transparent); color:var(--acc2); font-size:10.5px; font-weight:600; line-height:14px; white-space:nowrap; }
.cx-badge { font-size:11px; line-height:0; margin-inline-start:4px; }
.cx-badge-featured { color:#eab308; }
.cx-badge-good { color:var(--sub); }
.cx-bar { height:4px; min-width:40px; background:color-mix(in srgb, var(--cx-acc) 26%, transparent); }
.cx-bar-fill { display:block; height:4px; background:var(--cx-acc); }
.cx-row.cx-current { background:var(--acc-soft); }
.cx-num { font-size:11px; text-align:end; color:var(--mut); font-variant-numeric:tabular-nums; }
.cx-row:hover .cx-row-name { color:var(--cx-acc); }
.cx-card :focus-visible, .cx-pill:focus-visible { outline:2px solid var(--cx-acc); outline-offset:2px; border-radius:7px; }
@media (prefers-reduced-motion: reduce) {
  .cx-loading::before { animation:none; opacity:.55; }
  .cx-card, .cx-pill, .cx-row, .cx-open, .cx-translate, .cx-error-btn { transition:none !important; }
}
@media (forced-colors: active) {
  .cx-card, .cx-pill { border:1px solid CanvasText; }
  .cx-bar-fill { background:Highlight; }
}
.cx-error { padding:14px 15px 13px; border-bottom:1px solid var(--line); }
.cx-error-head { display:flex; align-items:center; gap:8px; color:var(--warn); font-size:12px; font-weight:600; }
.cx-error-msg { margin:7px 0 11px; color:var(--imut); font-size:12px; line-height:1.5; }
.cx-error-acts { display:flex; gap:8px; }
.cx-error-btn { border:1px solid var(--line2); background:var(--s2); color:var(--imut); cursor:pointer; font-size:11.5px; font-weight:600; padding:6px 12px; font-family:inherit; border-radius:7px; }
.cx-error-btn:hover { background:var(--s1); border-color:var(--cx-acc); }
.cx-error-btn.cx-error-pri { background:var(--cx-acc); border-color:var(--cx-acc); color:#fff; }
.cx-error-btn.cx-error-pri:hover { filter:brightness(1.1); }
.cx-rate { display:grid; grid-template-columns:auto 1fr auto; align-items:start; gap:5px 7px; margin:2px 10px 8px; padding:8px 10px; border-radius:9px; background:var(--acc-soft); font-size:11.5px; }
.cx-rate-star { color:var(--cx-acc); font-size:12px; }
.cx-rate-text { color:var(--imut); }
.cx-rate-acts { grid-column:2 / -1; display:flex; gap:10px; margin-inline-start:-4px; }
.cx-rate-text b, .cx-rate-text small { display:block; font-weight:500; }
.cx-rate-text small { font-size:11px; font-weight:400; color:var(--mut); }
.cx-rate-btn { border:none; background:none; color:var(--acc2); cursor:pointer; font-size:11.5px; font-weight:600; padding:2px 4px; font-family:inherit; border-radius:5px; }
.cx-rate-btn:hover { background:var(--s2); }
.cx-rate-btn.cx-rate-pri { color:var(--cx-acc); }
.cx-rate-x { width:20px; height:20px; }
.cx-foot { display:flex; align-items:center; gap:6px; padding:9px 14px; border-top:1px solid var(--line); background:var(--s1); }
.cx-foot-note { font-size:10px; color:var(--sub); }
.cx-pill { display:inline-flex; align-items:center; gap:8px; background:var(--s1); border:1px solid var(--line); border-radius:20px; padding:8px 14px; cursor:grab; color:var(--ink); box-shadow:var(--shadow); font-size:12px; font-weight:500; user-select:none; touch-action:none; }
.cx-pill:active { cursor:grabbing; }
.cx-pill > span:last-child svg { display:block; color:var(--acc2); width:15px; height:15px; }
`;
