// The OG B0T Control desktop app's one page (explorer.ts serves it). OG B0T's own theme: dark glass cards,
// the primary violet for buttons, emerald / rose / amber only for good / bad / careful, no blue text.
export const EXPLORER_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OG B0T Control</title>
<style>
:root{--bg:#070a1a;--card:rgba(14,18,40,.88);--border:rgba(255,255,255,.1);--fg:#f5f7fb;--muted:#c9cfdc;
--primary:#5a4ff0;--coin:#dfe3ea;--good:#34d399;--bad:#fb7185;--care:#fbbf24;--r:14px}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:var(--fg);
background:radial-gradient(1200px 600px at 10% -10%,#1b1f4d 0,transparent 60%),radial-gradient(900px 500px at 110% 10%,#2a0f2e 0,transparent 55%),var(--bg)}
.app{display:grid;grid-template-columns:220px 1fr;height:100%}
nav{border-right:1px solid var(--border);padding:18px 12px;background:rgba(5,7,20,.6)}
.brand{font-weight:900;letter-spacing:.06em;font-size:18px;margin:4px 8px 22px}.brand small{display:block;color:var(--muted);font-weight:600;font-size:11px;letter-spacing:.2em}
nav button{display:block;width:100%;text-align:left;background:none;border:0;color:var(--muted);padding:10px 12px;border-radius:10px;font:600 14px inherit;cursor:pointer}
nav button.on,nav button:hover{background:rgba(90,79,240,.18);color:var(--fg)}
main{overflow:auto;padding:22px 26px}
h1{font-size:22px;font-weight:900;letter-spacing:.02em;margin:0 0 14px}h2{font-size:13px;text-transform:uppercase;letter-spacing:.14em;color:var(--muted);margin:0 0 10px}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--r);padding:16px;box-shadow:0 10px 30px rgba(0,0,0,.35);margin-bottom:16px}
.status{font-size:20px;font-weight:800}.muted{color:var(--muted);font-size:12px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.btn{background:var(--primary);color:#fff;border:0;border-radius:10px;padding:9px 14px;font:700 13px inherit;cursor:pointer}
.btn.o{background:transparent;border:1px solid var(--border);color:var(--fg)}.btn.bad{background:transparent;border:1px solid rgba(251,113,133,.5);color:var(--bad)}
.btn:disabled{opacity:.45;cursor:default}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.tile{background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:12px;padding:12px}.tile b{display:block;font-size:22px;color:var(--coin)}
.good{color:var(--good)}.bad{color:var(--bad)}.care{color:var(--care)}
input,select{background:rgba(255,255,255,.05);border:1px solid var(--border);color:var(--fg);border-radius:10px;padding:8px 10px;font:inherit}
select option{background:#0e1228}
.tbl{overflow:auto;max-height:calc(100vh - 290px);border:1px solid var(--border);border-radius:12px}
table{border-collapse:collapse;width:max-content;min-width:100%}th,td{padding:7px 10px;border-bottom:1px solid var(--border);white-space:nowrap;max-width:280px;overflow:hidden;text-overflow:ellipsis;text-align:left;font-size:12.5px}
th{position:sticky;top:0;background:#11153a;color:var(--muted);font-weight:700}tr:hover td{background:rgba(90,79,240,.1);cursor:pointer}
pre{white-space:pre-wrap;word-break:break-word;font:12px/1.5 Consolas,monospace;margin:0}
.drawer{position:fixed;right:0;top:0;bottom:0;width:min(520px,95vw);background:#0b0e24;border-left:1px solid var(--border);padding:18px;overflow:auto;transform:translateX(100%);transition:.2s}
.drawer.on{transform:none}.switch{display:inline-flex;align-items:center;gap:8px;font-weight:700;cursor:pointer}
.switch i{width:42px;height:24px;border-radius:99px;background:#333a55;position:relative;display:inline-block}.switch i:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:.15s}
.switch.on i{background:var(--good)}.switch.on i:after{left:21px}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#151a44;border:1px solid var(--border);padding:10px 16px;border-radius:10px;display:none}
</style></head><body>
<div class="app">
<nav><div class="brand">OG B0T CONTROL<small>SIGNAL ENGINE</small></div>
<button data-v="dash" class="on">Dashboard</button><button data-v="data">Data explorer</button><button data-v="log">Engine log</button>
<p class="muted" style="margin:24px 12px 0">Stored trade and learning data is kept forever and is read-only here. Export any view to CSV.</p></nav>
<main>
<section id="dash">
<h1>Dashboard</h1>
<div class="card"><div class="row" style="justify-content:space-between">
<div><div class="status" id="st">Loading…</div><div class="muted" id="st2"></div><div class="muted care" id="st3"></div></div>
<label class="switch" id="conn"><i></i><span>Connection</span></label></div>
<div class="row" style="margin-top:14px">
<button class="btn" data-cmd="scan">▶ Scan now</button><button class="btn o" data-cmd="update">⟳ Update engine</button>
<button class="btn o" data-cmd="restart" data-ask="Restart this PC in 60 seconds?">Restart PC</button>
<button class="btn bad" data-cmd="shutdown" data-ask="Shut down this PC in 60 seconds? The cloud runs the signals until it's back.">Shut down PC</button>
<button class="btn o" data-cmd="cancel">Cancel shutdown</button></div></div>
<div class="card"><h2>Last 7 days</h2><div class="tiles" id="week"></div></div>
<div class="card"><h2>Stored data</h2><div class="tiles" id="counts"></div></div>
<div class="card"><h2>Storage on this PC</h2><p class="muted" id="stor"></p><div class="tbl" style="max-height:none"><table id="folders"></table></div></div>
</section>
<section id="data" hidden>
<h1>Data explorer</h1>
<div class="card"><div class="row">
<select id="tbl"></select><input id="q" placeholder="Search…" style="min-width:200px"><select id="col"></select>
<input type="date" id="from"><input type="date" id="to">
<button class="btn" id="go">Search</button><button class="btn o" id="csv">Export CSV</button></div>
<p class="muted" id="hint" style="margin:8px 0 0"></p></div>
<div class="row" style="justify-content:space-between;margin-bottom:8px"><span class="muted" id="cnt"></span>
<span class="row"><button class="btn o" id="prev">‹ Newer</button><button class="btn o" id="next">Older ›</button></span></div>
<div class="tbl"><table id="grid"></table></div>
</section>
<section id="log" hidden><h1>Engine log</h1><div class="card"><pre id="logtxt"></pre></div></section>
</main></div>
<div class="drawer" id="drawer"><div class="row" style="justify-content:space-between"><h2>Record</h2><button class="btn o" id="close">Close</button></div><pre id="rec"></pre></div>
<div class="toast" id="toast"></div>
<script>
const $=s=>document.querySelector(s), el=(t,txt)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;return e};
const toast=m=>{const t=$("#toast");t.textContent=m;t.style.display="block";clearTimeout(t._h);t._h=setTimeout(()=>t.style.display="none",3500)};
const api=async(p,o)=>{const r=await fetch(p,o);if(!r.ok)throw new Error(await r.text());return r.headers.get("content-type")?.includes("json")?r.json():r.text()};
const ago=i=>{const s=i?Math.round((Date.now()-Date.parse(i))/1e3):NaN;return isNaN(s)?"never":s<90?s+"s ago":s<5400?Math.round(s/60)+" min ago":Math.round(s/3600)+" h ago"};
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>{document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("on",x===b));
 for(const s of ["dash","data","log"])$("#"+s).hidden=s!==b.dataset.v; if(b.dataset.v==="log")loadLog(); if(b.dataset.v==="data"&&!grid.loaded)search()});
let state=null;
async function loadState(){try{state=await api("/api/state");const b=state.beat||{},l=state.local||{};
 $("#st").textContent=state.running?"🟢 Running on this PC":state.stopped?"⏸️ Connection off: the cloud runs the signals":"🔴 Not holding the signals: the cloud runs them";
 $("#st2").textContent="Heartbeat "+ago(b.at)+(b.scan?" · scan "+ago(b.scan.at)+(b.scan.ok?"":" (failed)"):"")+(b.watch?" · watch "+ago(b.watch.at)+(b.watch.ok?"":" (failed)"):"")+" · version "+(l.version||"?")+" · up "+(l.uptime||"?")+(l.store?" · learning data on this PC: "+l.store.shadows.toLocaleString("en-GB")+" shadows, "+l.store.mb+" MB":" · learning data in the cloud");
 $("#st3").textContent=(b.powerAt?"Power change at "+new Date(b.powerAt).toLocaleTimeString("en-GB")+". ":"")+(b.cmdNote?"Last order: "+b.cmdNote:"");
 $("#conn").classList.toggle("on",!state.stopped);}catch(e){$("#st").textContent="Can't reach the engine: "+e.message}}
async function loadOverview(){try{const o=await api("/api/overview"),T=await tables();const c=$("#counts");c.replaceChildren();
 for(const t of T){const d=el("div");d.className="tile";d.append(el("b",(o.counts[t.id]||0).toLocaleString("en-GB")),el("span",t.label));c.append(d)}
 const w=$("#week");w.replaceChildren();const add=(n,v,cl)=>{const d=el("div");d.className="tile";const b=el("b",v);if(cl)b.className=cl;d.append(b,el("span",n));w.append(d)};
 const wins=(o.week.win||0)+(o.week.tp||0)+(o.week.tp1||0)+(o.week.tp2||0)+(o.week.tp3||0),loss=(o.week.loss||0)+(o.week.sl||0);
 for(const[k,v]of Object.entries(o.week))add(k,v,/win|tp/.test(k)?"good":/loss|sl/.test(k)?"bad":"");
 add("Pips",o.pips,o.pips>=0?"good":"bad"); if(wins+loss)add("Win rate",Math.round(wins*100/(wins+loss))+"%","")}catch(e){}}
async function loadStorage(){try{const s=await api("/api/storage"),f=$("#folders"),h=el("tr");for(const c of ["Folder","Where","Files","Size"])h.append(el("th",c));const rows=[h];
 for(const x of s.folders){const tr=el("tr");tr.append(el("td",x.name),el("td",x.path),el("td",x.files.toLocaleString("en-GB")),el("td",x.mb+" MB"));tr.onclick=()=>{navigator.clipboard?.writeText(x.path);toast("Folder path copied")};rows.push(tr)}
 f.replaceChildren(...rows);const st=s.store,c=s.cloud;
 $("#stor").textContent=(st?"Learning data: "+st.shadows.toLocaleString("en-GB")+" shadow trades · last backup "+ago(st.backupAt):"Learning data: in the cloud (this PC's Node can't open a database)")+(c?" · cloud copy "+ago(c.liveAt)+" · every table copied "+ago(c.nightlyAt):"")+". Tap a folder to copy its path."}catch(e){}}
$("#conn").onclick=async()=>{const on=!!state?.stopped;await api("/api/cmd",{method:"POST",body:JSON.stringify({cmd:on?"connection-on":"connection-off"})});toast(on?"Connection on":"Connection off: the cloud takes over");loadState()};
document.querySelectorAll("[data-cmd]").forEach(b=>b.onclick=async()=>{if(b.dataset.ask&&!confirm(b.dataset.ask))return;b.disabled=true;
 try{const r=await api("/api/cmd",{method:"POST",body:JSON.stringify({cmd:b.dataset.cmd})});toast(r.note||"Done")}catch(e){toast(e.message)}b.disabled=false;loadState()});
let T=null;async function tables(){return T??=await api("/api/tables")}
const grid={page:0,loaded:false};
(async()=>{const t=await tables(),s=$("#tbl");for(const x of t){const o=el("option",x.label);o.value=x.id;s.append(o)}s.onchange=()=>{fillCols();grid.page=0;search()};fillCols()})();
function fillCols(){const t=T.find(x=>x.id===$("#tbl").value),c=$("#col");c.replaceChildren(el("option","All columns"));c.firstChild.value="";
 for(const k of t.search){const o=el("option",k);o.value=k;c.append(o)}$("#hint").textContent=t.hint}
const params=()=>new URLSearchParams({table:$("#tbl").value,q:$("#q").value,col:$("#col").value,from:$("#from").value,to:$("#to").value,page:grid.page});
async function search(){grid.loaded=true;const g=$("#grid");g.replaceChildren(el("tr",""));$("#cnt").textContent="Loading…";
 try{const r=await api("/api/rows?"+params());const cols=[...new Set(r.rows.flatMap(x=>Object.keys(x)))];
 const h=el("tr");for(const c of cols)h.append(el("th",c));const rows=[h];
 for(const x of r.rows){const tr=el("tr");for(const c of cols){const v=x[c];tr.append(el("td",v==null?"":typeof v==="object"?JSON.stringify(v):String(v)))}tr.onclick=()=>{$("#rec").textContent=JSON.stringify(x,null,2);$("#drawer").classList.add("on")};rows.push(tr)}
 g.replaceChildren(...rows);const from=r.page*100;$("#cnt").textContent=r.count?(from+1)+"–"+(from+r.rows.length)+" of "+r.count.toLocaleString("en-GB"):"Nothing matches";
 $("#prev").disabled=r.page===0;$("#next").disabled=from+r.rows.length>=r.count}catch(e){$("#cnt").textContent=e.message}}
$("#go").onclick=()=>{grid.page=0;search()};$("#q").onkeydown=e=>{if(e.key==="Enter"){grid.page=0;search()}};
$("#prev").onclick=()=>{grid.page--;search()};$("#next").onclick=()=>{grid.page++;search()};
$("#csv").onclick=()=>{location.href="/api/export?"+params()};$("#close").onclick=()=>$("#drawer").classList.remove("on");
async function loadLog(){try{$("#logtxt").textContent=(await api("/api/log"))||"Nothing logged yet."}catch(e){}}
loadState();loadOverview();loadStorage();setInterval(loadState,5000);setInterval(loadOverview,60000);setInterval(loadStorage,60000);setInterval(()=>{if(!$("#log").hidden)loadLog()},5000);
</script></body></html>`;
