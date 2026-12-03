// Bilder MITTEN im Schreiben und direkt nach dem Absetzen (Stiftdruck wie Apple Pencil), um kurze Kästchen/Flackern zu finden.
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const BUILD = 'C:/Users/uchus/lernvideo-tafel-bau/excalidraw/excalidraw-app/build', BASE = '/lernvideo-tafel/neu/', SHOTS = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel/tests-screenshots/waehrend';
fs.mkdirSync(SHOTS, { recursive: true });
const server = http.createServer((req, res) => { let u = decodeURIComponent(req.url.split('?')[0]); if (!u.startsWith(BASE)) { res.writeHead(404); return res.end(); } u = u.slice(BASE.length) || 'index.html'; let f = path.join(BUILD, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(BUILD, 'index.html'); const t = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': t }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'msedge', headless: true });
const p = await b.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
await p.goto(`http://127.0.0.1:${server.address().port}${BASE}`, { waitUntil: 'networkidle' }); await p.waitForSelector('[data-testid="toolbar-pen-kuli"]'); await p.waitForTimeout(800);
const cdp = await p.context().newCDPSession(p);
const pen = (type, x, y, force) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force });
for (const [i, id] of ['kuli', 'fueller', 'pinsel', 'blei', 'kreide', 'marker'].entries()) {
  await p.click(`[data-testid="toolbar-pen-${id}"]`);
  const y0 = 300 + i * 80, pt = k => [250 + k * 7, y0 + Math.sin(k / 3) * 20];
  let [x, y] = pt(0); await pen('mousePressed', x, y, 0.3);
  for (let k = 1; k <= 80; k++) { [x, y] = pt(k); await pen('mouseMoved', x, y, 0.2 + 0.7 * Math.sin(Math.PI * k / 80)); if (k === 40) await p.screenshot({ path: `${SHOTS}/${id}-mitte.png`, clip: { x: 220, y: y0 - 50, width: 640, height: 100 } }); }
  await pen('mouseReleased', x, y, 0);
  await p.screenshot({ path: `${SHOTS}/${id}-sofort.png`, clip: { x: 220, y: y0 - 50, width: 640, height: 100 } });
  await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/${id}-danach.png`, clip: { x: 220, y: y0 - 50, width: 640, height: 100 } });
}
await p.screenshot({ path: `${SHOTS}/gesamt.png` });
await b.close(); server.close(); console.log('fertig');
