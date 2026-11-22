(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const src = $('src'), gutter = $('gutter'), out = $('out'), status = $('status');
const engineSel = $('engine'), exSel = $('example');

const EXAMPLES = [
['Start simple', 'digraph {\n  rankdir=LR\n  a -> b -> c\n  a -> c [label="shortcut"]\n}\n'],
['Login flow', 'digraph login {\n  node [shape=box style=rounded]\n  start [shape=circle label="Start"]\n  form [label="Show login form"]\n  check [shape=diamond label="Password\\ncorrect?"]\n  ok [label="Open dashboard"]\n  fail [label="Show error"]\n  start -> form -> check\n  check -> ok [label="yes"]\n  check -> fail [label="no"]\n  fail -> form\n}\n'],
['Team tree', 'graph org {\n  node [shape=box style="filled" fillcolor="#e8f0ff"]\n  Lead -- Alice\n  Lead -- Ben\n  Alice -- Chen\n  Alice -- Dina\n  Ben -- Eli\n}\n'],
['Clusters', 'digraph system {\n  compound=true\n  subgraph cluster_web {\n    label="Web"\n    browser -> api\n  }\n  subgraph cluster_data {\n    label="Data"\n    db [shape=cylinder]\n    cache [shape=cylinder]\n  }\n  api -> cache\n  api -> db\n}\n'],
['Table label', 'digraph tables {\n  node [shape=plaintext]\n  users [label=<\n    <table border="0" cellborder="1" cellspacing="0">\n      <tr><td bgcolor="#dddddd"><b>users</b></td></tr>\n      <tr><td port="id">id</td></tr>\n      <tr><td>name</td></tr>\n    </table>>]\n  orders [label=<\n    <table border="0" cellborder="1" cellspacing="0">\n      <tr><td bgcolor="#dddddd"><b>orders</b></td></tr>\n      <tr><td>id</td></tr>\n      <tr><td port="uid">user_id</td></tr>\n    </table>>]\n  orders:uid -> users:id\n}\n']
];
EXAMPLES.forEach((e, i) => exSel.add(new Option(e[0], String(i))));

const enc = new TextEncoder(), dec = new TextDecoder();
function toHash(text, engine) {
  let bin = '';
  enc.encode(text).forEach((b) => { bin += String.fromCharCode(b); });
  return 'e=' + engine + '&g=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromHash() {
  try {
    const p = new URLSearchParams(location.hash.slice(1));
    const g = p.get('g');
    if (g === null) return null;
    const bin = atob(g.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const e = p.get('e');
    return { text: dec.decode(bytes), engine: [...engineSel.options].some((o) => o.value === e) ? e : 'dot' };
  } catch (e) { return null; }
}

function setStatus(msg, err) { status.textContent = msg; status.className = 'ed-status' + (err ? ' err' : ''); }
let badLine = 0;
function drawGutter() {
  const n = src.value.split('\n').length;
  let h = '';
  for (let i = 1; i <= n; i++) h += (i === badLine ? '<span class="bad">' + i + '</span>' : i) + '\n';
  gutter.innerHTML = h;
  gutter.scrollTop = src.scrollTop;
}
src.addEventListener('scroll', () => { gutter.scrollTop = src.scrollTop; });

let viz = null, svgText = '', timer = 0, seq = 0;
function render() {
  if (!viz) return;
  const my = ++seq;
  let r;
  try { r = viz.render(src.value, { format: 'svg', engine: engineSel.value }); }
  catch (e) { r = { status: 'failure', errors: [{ message: String((e && e.message) || e) }] }; }
  if (my !== seq) return;
  if (r.status === 'success') {
    svgText = r.output; badLine = 0;
    out.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
    out.hidden = false;
    const w = (r.errors || []).filter((x) => x.level === 'warning');
    setStatus(w.length ? 'Drawn. Warning: ' + w[0].message : 'Drawn.', false);
  } else {
    const msg = (r.errors && r.errors[0] && r.errors[0].message) || 'Could not draw this graph.';
    const m = /line\s+(\d+)/i.exec(msg);
    badLine = m ? Number(m[1]) : 0;
    setStatus((badLine ? 'Line ' + badLine + ': ' : '') + msg, true);
  }
  drawGutter();
}
function later() {
  clearTimeout(timer);
  timer = setTimeout(() => { render(); history.replaceState(null, '', '#' + toHash(src.value, engineSel.value)); }, 300);
}
src.addEventListener('input', () => { badLine = 0; drawGutter(); later(); });
engineSel.addEventListener('change', later);
exSel.addEventListener('change', () => { src.value = EXAMPLES[Number(exSel.value)][1]; badLine = 0; drawGutter(); later(); });
src.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.preventDefault();
    src.setRangeText('  ', src.selectionStart, src.selectionEnd, 'end');
    src.dispatchEvent(new Event('input'));
  }
});

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('b-svg').addEventListener('click', () => {
  if (!svgText) return setStatus('Nothing to export yet. Fix the error first.', true);
  download(new Blob([svgText], { type: 'image/svg+xml' }), 'graph.svg');
});
$('b-png').addEventListener('click', () => {
  if (!svgText) return setStatus('Nothing to export yet. Fix the error first.', true);
  const img = new Image();
  img.onload = () => {
    const k = 2, c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => { if (b) download(b, 'graph.png'); else setStatus('PNG export failed.', true); }, 'image/png');
  };
  img.onerror = () => setStatus('PNG export failed.', true);
  img.src = out.src;
});
$('b-share').addEventListener('click', async () => {
  history.replaceState(null, '', '#' + toHash(src.value, engineSel.value));
  try { await navigator.clipboard.writeText(location.href); setStatus('Share link copied. It holds your graph in the address.', false); }
  catch (e) { setStatus('Copy the address from your browser bar: it is the share link.', false); }
});

const start = fromHash();
src.value = start ? start.text : EXAMPLES[1][1];
exSel.value = '1';
if (start) engineSel.value = start.engine;
drawGutter();
window.addEventListener('hashchange', () => {
  const s = fromHash();
  if (s && (s.text !== src.value || s.engine !== engineSel.value)) {
    src.value = s.text; engineSel.value = s.engine; drawGutter(); render();
  }
});

const s = document.createElement('script');
s.src = 'viz-global.js';
s.onload = () => { Viz.instance().then((v) => { viz = v; render(); }, () => setStatus('Could not start the drawing engine.', true)); };
s.onerror = () => setStatus('Could not load the drawing engine.', true);
document.head.appendChild(s);
})();
