// Zeichnet mit echtem Stiftdruck (wie Apple Pencil) jeden Stift und macht Nahaufnahmen. Aufruf: node stifte-qualitaet.mjs
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const BUILD = 'C:/Users/uchus/lernvideo-tafel-bau/excalidraw/excalidraw-app/build', BASE = '/lernvideo-tafel/neu/', SHOTS = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel/tests-screenshots';
const server = http.createServer((req, res) => { let u = decodeURIComponent(req.url.split('?')[0]); if (!u.startsWith(BASE)) { res.writeHead(404); return res.end(); } u = u.slice(BASE.length) || 'index.html'; let f = path.join(BUILD, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(BUILD, 'index.html'); const t = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream'; res.writeHead(200, { 'content-type': t }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'msedge', headless: true });
for (const theme of ['hell', 'dunkel']) {
  const p = await b.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
  await p.goto(`http://127.0.0.1:${server.address().port}${BASE}`, { waitUntil: 'networkidle' }); await p.waitForSelector('.tafel-pen'); await p.waitForTimeout(800);
  if (theme === 'dunkel') { await p.keyboard.press('Alt+Shift+D'); await p.waitForTimeout(400); }
  const cdp = await p.context().newCDPSession(p);
  const pen = (type, x, y, force) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force });
  const pens = ['kuli', 'fueller', 'pinsel', 'blei', 'kreide', 'marker'];
  for (const [i, id] of pens.entries()) {
    await p.click(`.tafel-pen[data-pen="${id}"]`); await p.mouse.move(900, 780);
    const y0 = 250 + i * 85, word = k => [300 + k * 6, y0 + Math.sin(k / 3.2) * 22 + (k % 40 < 20 ? 0 : 6)];
    let [x, y] = word(0); await pen('mousePressed', x, y, 0.15);
    for (let k = 1; k <= 90; k++) { [x, y] = word(k); const f = 0.15 + 0.8 * Math.sin(Math.PI * k / 90); await pen('mouseMoved', x, y, f); }
    await pen('mouseReleased', x, y, 0.1);
  }
  await p.keyboard.press('v'); await p.mouse.click(1100, 790); await p.waitForTimeout(600);
  await p.screenshot({ path: `${SHOTS}/neu-qualitaet-${theme}.png`, clip: { x: 280, y: 210, width: 600, height: 520 } });
  await p.screenshot({ path: `${SHOTS}/neu-qualitaet-nah-${theme}.png`, clip: { x: 290, y: 450, width: 260, height: 120 }, scale: 'device' });
  const els = await p.evaluate(() => JSON.parse(localStorage.getItem('excalidraw') || '[]').filter(e => e.type === 'freedraw').map(e => (e.customData?.pen || 'excalidraw') + ':druck=' + !e.simulatePressure));
  console.log(theme, els.join(' '));
  await p.close();
}
await b.close(); server.close();
