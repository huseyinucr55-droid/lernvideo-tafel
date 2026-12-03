// Textmarker-Untersuchung: Bilder während und nach dem Markieren in verschiedenen Lagen.
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const APP = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel', OUT = APP + '/tests-screenshots';
const server = http.createServer((q, r) => { if (q.url.startsWith('/favicon')) { r.writeHead(204); return r.end(); } const f = path.join(APP, q.url.split('?')[0].replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await (await b.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
await p.evaluate(() => {
  const el = document.getElementById('live'), T = window.__tafel;
  window.__pen = (pts, up = true, id = 3) => { const ev = (t, c) => new PointerEvent(t, { pointerId: id, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: .6, buttons: t === 'pointerup' ? 0 : 1, bubbles: true }); const q = pts.map(([x, y]) => T.pageToClient(0, x, y)); el.dispatchEvent(ev('pointerdown', q[0])); q.slice(1).forEach(c => el.dispatchEvent(ev('pointermove', c))); if (up) el.dispatchEvent(ev('pointerup', q.at(-1))); };
  window.__sel = t => document.querySelector(`[data-tool="${t}"]`).click();
  window.__word = (x0, y0) => { const a = []; for (let k = 0; k <= 120; k++) { const t = k / 120 * Math.PI * 5; a.push([x0 + k * 2.2, y0 + Math.sin(t) * 16]); } return a; };
});
const shot = async n => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: `${OUT}/m-${n}.png`, clip: { x: 150, y: 150, width: 700, height: 480 } }); };
await p.evaluate(() => { __sel('kuli'); __pen(__word(80, 120)); __pen(__word(80, 260)); });
await p.evaluate(() => { __sel('marker'); __pen([...Array(41)].map((_, k) => [70 + k * 7, 125]), false); });
await shot('1-waehrend-ueber-schrift');
await p.evaluate(() => { const T = window.__tafel, c = T.pageToClient(0, 350, 125); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); });
await shot('2-nach-absetzen');
// zweiter Marker kreuzt den ersten (Überlappung)
await p.evaluate(() => { document.querySelector('#props [data-color="#ff8fab"]').click(); __pen([...Array(41)].map((_, k) => [200, 60 + k * 6]), false, 4); });
await shot('3-zweiter-waehrend');
await p.evaluate(() => { const T = window.__tafel, c = T.pageToClient(0, 200, 300); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: 4, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); });
await shot('4-zweiter-nach');
// Zoom-Wechsel erzwingt Neuzeichnen (chronologische Reihenfolge)
await p.evaluate(() => { window.__tafel.scrollToPage(0); }); await p.mouse.move(600, 400); await p.keyboard.down('Control'); await p.mouse.wheel(0, -40); await p.mouse.wheel(0, 40); await p.keyboard.up('Control'); await p.waitForTimeout(400);
await shot('5-nach-neuzeichnen');
// Marker mit Schleife über sich selbst
await p.evaluate(() => { document.querySelector('#props [data-color="#7ee081"]').click(); const a = []; for (let k = 0; k <= 80; k++) { const t = k / 80 * Math.PI * 3; a.push([400 + Math.cos(t) * 40 + k * 1.2, 330 + Math.sin(t) * 30]); } __pen(a); });
await shot('6-schleife');
console.log('Fehler:', errs.length ? errs : 'keine');
await b.close(); server.close();
