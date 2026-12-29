// The site's own visual recipe: the darkroom look the design approved, written
// once and applied on every page. Geometry (widths, spacing scale, control
// sizes) is the platform's layout kit in app/frame.css; colour, type, controls
// and the tool's composition are this file. Unlayered CSS wins over the kit.
export const recipeStyles: string = `
:root{
  --ss-measure:62ch;
  --background:#14161a;
  --surface:#1e2126;
  --surface-alt:#262a30;
  --surface-deep:#0e1013;
  --text:#f2f1ee;
  --text-dim:#b9bcc0;
  --text-muted:#b9bcc0;
  --secondary:#8a949e;
  --accent:#f5b21d;
  --accent-deep:#d99a0e;
  --accent-ink:color-mix(in srgb, var(--text) 62%, var(--background));
  --accent-soft:rgba(245,178,29,.12);
  --accent-line:#f5b21d;
  --on-accent:#14161a;
  --line:#33383f;
  --control-line:#646c75;
  --ok:#4cc38a;
  --ok-ink:#14161a;
  --ok-soft:rgba(76,195,138,.12);
  --ok-line:#4cc38a;
  --warn:#f5b21d;
  --warn-ink:#14161a;
  --warn-soft:rgba(245,178,29,.12);
  --warn-line:#f5b21d;
  --bad:#e5484d;
  --bad-ink:#fff;
  --bad-soft:rgba(229,72,77,.14);
  --bad-line:#e5484d;
  --radius:14px;
  --radius-control:8px;
  --font-mono:ui-monospace,'Cascadia Mono','Segoe UI Mono',Menlo,Consolas,monospace;
}
html{background:var(--background);color-scheme:dark;scroll-behavior:smooth;}
body{background:var(--background);color:var(--text);font-family:'Public Sans','Helvetica Neue',Arial,sans-serif;font-size:16px;line-height:1.6;-webkit-font-smoothing:antialiased;}
h1,h2,h3{font-family:'Bricolage Grotesque','Helvetica Neue',Arial,sans-serif;font-weight:700;letter-spacing:-0.01em;color:var(--text);text-wrap:balance;}
p,li{text-wrap:pretty;}
a{color:var(--text);text-decoration-color:rgba(245,178,29,.55);text-underline-offset:2px;}
a:hover{color:var(--accent);}
::selection{background:rgba(245,178,29,.35);}

/* skip link */
.ss-skip{position:fixed;top:-72px;left:12px;z-index:99;background:var(--accent);color:var(--on-accent);padding:10px 16px;border-radius:0 0 8px 8px;font-weight:600;text-decoration:none;transition:top .15s ease-out;}
.ss-skip:focus-visible{top:0;}
.ss-visually-hidden{position:absolute!important;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;padding:0;}

/* chrome */
.ss-header{background:var(--background);border-bottom:1px solid var(--line);}
.ss-header a[aria-current]{color:var(--accent);}
.ss-footer{background:var(--background);border-top:1px solid var(--line);}
.ss-footer-head{font-size:14px;font-weight:600;color:var(--text-dim);margin:0 0 10px;}
.ss-footer-links{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;}
.ss-footer-links a{color:var(--text-dim);font-size:15px;text-decoration:none;}
.ss-footer-links a:hover{color:var(--accent);text-decoration:underline;}
.ss-footer-small{color:var(--secondary);font-size:13px;line-height:1.6;max-width:70ch;}

/* controls */
button,a.ss-primary{font-family:inherit;}
button.ss-primary,a.ss-primary{background:var(--accent);color:var(--on-accent);border:none;font-weight:600;font-size:16px;min-height:48px;padding:0 20px;border-radius:var(--radius-control);display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;cursor:pointer;transition:background-color .2s ease-out,transform .2s ease-out,filter .2s ease-out;}
button.ss-primary:hover,a.ss-primary:hover{background:var(--accent-deep);color:var(--on-accent);}
.ss-face-tool button.ss-primary{min-width:172px;padding:0 28px;}
button.ss-primary:active,a.ss-primary:active{background:#b8830a;color:var(--on-accent);transform:scale(.97);}
button.ss-primary:disabled{filter:saturate(.35) brightness(.75);cursor:not-allowed;}
button.ss-secondary,a.ss-secondary{background:transparent;color:var(--text);border:1px solid var(--control-line);font-weight:600;font-size:16px;min-height:48px;padding:0 18px;border-radius:var(--radius-control);display:inline-flex;align-items:center;justify-content:center;text-decoration:none;cursor:pointer;transition:border-color .2s ease-out,background-color .2s ease-out,transform .2s ease-out,filter .2s ease-out;}
button.ss-secondary:hover,a.ss-secondary:hover{border-color:var(--accent);background:var(--surface-alt);color:var(--text);}
button.ss-secondary:active,a.ss-secondary:active{background:var(--line);color:var(--text);transform:scale(.97);}
button.ss-secondary:disabled{filter:saturate(.35) brightness(.75);cursor:not-allowed;}
button.ss-compact{min-height:44px;padding:0 16px;}
select,input[type=text],input[type=search]{appearance:none;background:var(--surface-alt);color:var(--text);border:1px solid var(--control-line);border-radius:var(--radius-control);min-height:44px;padding:0 34px 0 12px;font:inherit;width:100%;}
select{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23b9bcc0' stroke-width='1.5'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;}
select:hover,input:hover{border-color:var(--accent);}
input::placeholder{color:var(--secondary);opacity:1;}
select:focus-visible,input:focus-visible,button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}
select[data-flash]{animation:select-ring 1.2s ease-out;}
@keyframes select-ring{0%{box-shadow:0 0 0 3px rgba(245,178,29,.55);}70%{box-shadow:0 0 0 6px rgba(245,178,29,0);}100%{box-shadow:0 0 0 0 rgba(245,178,29,0);}}

/* the tool frame */
.ss-tool{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:var(--space-m);}
.ss-tool-part{min-width:0;}
.ss-face-tool .ss-tool-body{gap:var(--space-m);}
/* the result slot: the viewport, and under it the export-moment offer (never covering the face or the free download) */
.ss-result-rail{display:grid;gap:var(--space-s);}
.ss-result-rail>.ss-export-offer,.ss-result-rail>.ss-result-offer{min-width:0;}
@media (min-width:900px){
  .ss-face-tool .ss-tool-body[data-split]{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);align-items:start;}
  .ss-face-tool .ss-tool-body[data-split]>.ss-tool-part:first-child{order:2;}
  /* first-screen fit (P4): input, result, adjust controls, the export offer
     and the options fold share one 1440x900 screen, so the square viewport
     keeps to a size that leaves room for what sits under it in the rail. */
  .ss-face-tool .ss-viewport{width:100%;max-width:320px;margin-inline:auto;}
  /* the export-moment offer card keeps to the rail: title, action and terms on
     the left, bullets and the free-line on the right, so the loop fits one
     900px screen */
  .ss-export-offer>section,.ss-result-offer>section{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);}
  .ss-export-offer>section>:nth-child(1),.ss-result-offer>section>:nth-child(1){grid-area:1/1;}
  .ss-export-offer>section>:nth-child(2),.ss-result-offer>section>:nth-child(2){grid-area:1/2/3/3;}
  .ss-export-offer>section>:nth-child(3),.ss-result-offer>section>:nth-child(3){grid-area:2/1;}
  .ss-export-offer>section>:nth-child(4),.ss-result-offer>section>:nth-child(4){grid-area:3/1;}
  .ss-export-offer>section>:nth-child(5),.ss-result-offer>section>:nth-child(5){grid-area:3/2;}
}

/* the viewport (the result half) */
.ss-viewport{position:relative;background:color-mix(in srgb, var(--surface) 70%, var(--surface-deep));border:1px solid var(--line);border-radius:10px;aspect-ratio:1/1;overflow:hidden;display:grid;place-items:center;}
.ss-placeholder-face{width:42%;max-width:200px;height:auto;color:#3a4148;}
.ss-placeholder-face[data-visible]{display:block;}
.ss-placeholder-face:not([data-visible]){display:none;}
.ss-viewport-hint{position:absolute;left:16px;right:16px;bottom:14px;text-align:center;color:var(--secondary);font-size:13px;margin:0;z-index:1;}
.ss-viewport-face{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;}
.ss-viewport-face[data-visible]{opacity:1;}
[data-state="result"] .ss-viewport-face[data-visible]{animation:face-develop .7s ease-out both;}
@keyframes face-develop{from{opacity:0;filter:blur(14px) saturate(.7);}to{opacity:1;filter:blur(0) saturate(1);}}
.ss-progress{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(14,16,19,.82);padding:24px;text-align:center;z-index:2;}
.ss-progress-label{margin:0;color:var(--text);font-size:14px;line-height:1.5;max-width:36ch;}
.ss-progress-track{width:min(320px,80%);height:6px;border-radius:3px;background:var(--surface-alt);border:1px solid var(--line);overflow:hidden;}
.ss-progress-bar{height:100%;background:var(--accent);border-radius:3px;transition:width .25s ease-out;}
.ss-viewport-error{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(14,16,19,.92);padding:24px;text-align:center;z-index:2;}
.ss-viewport-error p{margin:0;color:var(--text);max-width:36ch;font-size:14px;line-height:1.55;}
 .ss-viewport-note{position:absolute;left:12px;bottom:66px;z-index:1;margin:0;max-width:min(36ch,calc(100% - 24px));padding:10px 14px;background:rgba(14,16,19,.92);border:1px solid var(--line);border-radius:var(--radius-control);color:var(--text);font-size:14px;line-height:1.55;text-align:center;}
.ss-viewport-meta{position:absolute;top:10px;right:10px;display:flex;gap:8px;align-items:center;z-index:1;}
.ss-viewport-dims{font-size:13px;color:var(--text-dim);background:rgba(20,22,26,.8);padding:3px 8px;border-radius:4px;}
code.seed{font-family:var(--font-mono);font-size:13px;color:var(--accent);background:rgba(20,22,26,.8);padding:3px 8px;border-radius:4px;font-variant-numeric:tabular-nums;}
.ss-download{position:absolute;left:10px;bottom:10px;z-index:1;background:var(--accent);color:var(--on-accent);border:none;font-weight:600;font-size:15px;min-height:44px;padding:0 16px;border-radius:var(--radius-control);display:inline-flex;align-items:center;text-decoration:none;cursor:pointer;transition:background-color .2s ease-out,transform .2s ease-out;}
.ss-download:hover{background:var(--accent-deep);color:var(--on-accent);}
.ss-download:active{transform:scale(.97);}
.ss-result-json{position:absolute;right:10px;bottom:10px;z-index:1;font-family:var(--font-mono);font-size:12px;font-variant-numeric:tabular-nums;color:var(--text-dim);background:rgba(20,22,26,.8);padding:3px 8px;border-radius:4px;max-width:calc(100% - 200px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

/* the controls half */
.ss-controls{display:flex;flex-direction:column;gap:var(--space-s);}
.ss-actions{display:flex;flex-direction:column;gap:10px;}
.ss-actions>*{width:100%;}
.ss-actions .ss-primary{width:100%;}
.ss-free-line{margin:0;color:var(--text-dim);font-size:14px;}
.ss-download-note{margin:0;color:var(--secondary);font-size:13px;line-height:1.5;}
.ss-json{margin-top:10px;}
.ss-json summary{cursor:pointer;color:var(--text-dim);font-size:13px;min-height:24px;display:inline-flex;align-items:center;list-style:none;}
.ss-json summary::-webkit-details-marker{display:none;}
.ss-json summary::before{content:"";width:7px;height:7px;margin-right:8px;border-right:2px solid var(--secondary);border-bottom:2px solid var(--secondary);transform:rotate(45deg);transition:transform .2s ease-out;}
.ss-json[open] summary::before{transform:rotate(225deg);}
.ss-json summary:hover{color:var(--text);}
.ss-json pre{margin:8px 0 0;font-family:var(--font-mono);font-size:13px;color:var(--text-dim);background:var(--surface-deep);border:1px solid var(--line);border-radius:8px;padding:10px 12px;overflow:auto;max-height:180px;}

/* seed reuse fold */
.ss-seed-form{display:flex;flex-direction:column;gap:8px;}
.ss-seed-form label{font-size:14px;color:var(--text-dim);}
.ss-seed-row{display:flex;gap:8px;}
.ss-seed-row input{flex:1;min-width:0;}
.ss-seed-row button{flex:none;}

/* comparison tables: the label column carries two-word terms, so it keeps a
   width that fits them instead of wrapping word per line on narrow screens */
.ss-scroll table th{text-align:left;}
.ss-scroll table tbody th{min-inline-size:150px;}
.ss-updated{margin:0;color:var(--secondary);font-size:13px;text-align:center;}
.ss-updated + .ss-section{padding-block-start:calc(var(--ss-section) / 2);}

/* content rhythm */
.ss-hero{background:var(--background);}
.ss-band{background:var(--surface);}
.ss-lead{color:var(--text-dim);text-wrap:balance;}
.ss-points strong{color:var(--text);}
.ss-points li::marker{color:var(--accent);}
.ss-faq summary{cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center;gap:10px;color:var(--text);}
.ss-faq summary::-webkit-details-marker{display:none;}
.ss-faq summary::before{content:"";width:7px;height:7px;flex:none;border-right:2px solid var(--secondary);border-bottom:2px solid var(--secondary);transform:rotate(45deg);transition:transform .2s ease-out;}
.ss-faq details[open] summary::before{transform:rotate(225deg);}
.ss-faq p{color:var(--text-dim);margin:8px 0 0;}
.ss-closing-link{margin-block-start:0;}

@media (prefers-reduced-motion:reduce){
  *{transition-duration:.01ms!important;animation-duration:.01ms!important;}
  html{scroll-behavior:auto;}
}
`;
