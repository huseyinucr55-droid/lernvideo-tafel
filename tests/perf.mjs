// Leistungsmessung: Wie lange blockiert die App beim Schreiben? (CPU 4x gebremst, ungefähr Tablet-Niveau)
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const APP = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel';
const server = http.createServer((q, r) => { const f = path.join(APP, q.url.split('?')[0].replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: false });
const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
// Volles Notizbuch: 30 Seiten mit je 250 Strichen (Kuli, Füller, Kreide, Bleistift)
await p.evaluate(() => { const T = window.__tafel, b = T.book, tools = ['kuli', 'fueller', 'kreide', 'blei', 'kuli'];
  const pages = []; for (let n = 0; n < 30; n++) { const els = []; for (let s = 0; s < 250; s++) { const x0 = 40 + (s % 10) * 72, y0 = 40 + Math.floor(s / 10) * 42, pts = []; for (let k = 0; k < 40; k++) pts.push([x0 + k * 1.6, y0 + Math.sin(k / 4 + s) * 12, .5]); els.push({ id: 's' + n + '_' + s, k: 's', t: tools[s % 5], c: '#1c1c1e', w: 2.5, st: 'solid', pr: true, seed: s + 1, pts }); } pages.push({ id: 'pp' + n, w: 794, h: 1123, bg: 'kariert', els }); }
  window.__tafel.__setPages ? 0 : 0; b.pages = pages; });
await p.evaluate(() => { document.getElementById('undo'); }); // nichts
await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
// Seiten direkt setzen und speichern lassen
await p.evaluate(() => new Promise(r => { const T = window.__tafel, tools = ['kuli', 'fueller', 'kreide', 'blei', 'kuli'], pages = []; for (let n = 0; n < 30; n++) { const els = []; for (let s = 0; s < 250; s++) { const x0 = 40 + (s % 10) * 72, y0 = 40 + Math.floor(s / 10) * 42, pts = []; for (let k = 0; k < 40; k++) pts.push([x0 + k * 1.6, y0 + Math.sin(k / 4 + s) * 12, .5]); els.push({ id: 's' + n + '_' + s, k: 's', t: tools[s % 5], c: '#1c1c1e', w: 2.5, st: 'solid', pr: true, seed: s + 1, pts }); } pages.push({ id: 'pp' + n, w: 794, h: 1123, bg: 'kariert', els }); } T.setPagesForTest(pages); setTimeout(r, 500); }));
const t0 = Date.now(); await p.waitForFunction(() => document.getElementById('save').textContent === 'Gespeichert', null, { timeout: 60000 }); console.log('Einmaliges Erstspeichern von 30 vollen Seiten:', Date.now() - t0, 'ms (ohne Bremse)');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const res = await p.evaluate(async () => {
  const T = window.__tafel, el = document.getElementById('live'), out = {};
  const frame = () => new Promise(r => requestAnimationFrame(() => r()));
  // lange Tasks messen
  const longs = []; const po = new PerformanceObserver(l => l.getEntries().forEach(e => longs.push(e.duration))); po.observe({ type: 'longtask', buffered: false });
  const stroke = async (y, tool) => { document.querySelector(`[data-tool="${tool}"]`).click(); const pts = []; for (let k = 0; k <= 120; k++) { const c = T.pageToClient(0, 60 + k * 5, y + Math.sin(k / 6) * 15); pts.push(c); }
    const ev = (t, c) => new PointerEvent(t, { pointerId: 5, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: .6, buttons: t === 'pointerup' ? 0 : 1, bubbles: true });
    el.dispatchEvent(ev('pointerdown', pts[0])); let mv = 0;
    for (let k = 1; k < pts.length; k++) { const t0 = performance.now(); el.dispatchEvent(ev('pointermove', pts[k])); mv += performance.now() - t0; if (k % 4 === 0) await frame(); }
    const t1 = performance.now(); el.dispatchEvent(ev('pointerup', pts.at(-1))); const up = performance.now() - t1; await frame(); return { mv: mv / pts.length, up }; };
  const r = []; for (const [i, tool] of [['kuli'], ['fueller'], ['kreide'], ['blei'], ['marker'], ['kuli']].map((x, i) => [i, x[0]])) r.push([tool, await stroke(150 + i * 120, tool)]);
  out.strokes = r.map(([t, x]) => `${t}: Bewegung ${x.mv.toFixed(2)} ms, Absetzen ${x.up.toFixed(1)} ms`);
  await new Promise(r => setTimeout(r, 2500)); // Speichern abwarten
  const s0 = performance.now(); T.markDirtyForTest(); await T.saveNow(); out.save = (performance.now() - s0).toFixed(0) + ' ms';
  po.disconnect(); out.longtasks = longs.length + ' lange Aufgaben, längste ' + Math.max(0, ...longs).toFixed(0) + ' ms, Summe ' + longs.reduce((a, b) => a + b, 0).toFixed(0) + ' ms';
  return out; });
console.log(res.strokes.join('\n')); console.log('Speichern (ganzes Notizbuch):', res.save); console.log(res.longtasks);
await b.close(); server.close();
