// Testreihe für die neue Lernvideo-Tafel (Excalidraw-Basis). Aufruf: node neu.test.mjs [filter]
// Bedient die fertige Version aus dem Bau-Ordner unter /lernvideo-tafel/neu/ – wie später auf GitHub Pages.
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const BUILD = process.env.TAFEL_BUILD || 'C:/Users/uchus/lernvideo-tafel-bau/excalidraw/excalidraw-app/build';
const BASE = '/lernvideo-tafel/neu/';
const SHOTS = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel/tests-screenshots';
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith(BASE)) { res.writeHead(404); return res.end('nicht hier'); }
  u = u.slice(BASE.length) || 'index.html';
  let f = path.join(BUILD, u); if (!f.startsWith(path.normalize(BUILD))) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { if (path.extname(u)) { res.writeHead(404); return res.end('fehlt'); } f = path.join(BUILD, 'index.html'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`, URL0 = ORIGIN + BASE;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const IPAD_Q = { width: 1180, height: 820 }, IPAD_H = { width: 820, height: 1180 }, PC = { width: 1366, height: 768 };
const IGNORE = /Permissions policy violation: unload|favicon/;

async function open(vp = PC, dsf = 1, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dsf, ...ctxOpts }); const p = await ctx.newPage();
  p.errs = []; p.hosts = new Set();
  p.on('pageerror', e => p.errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) p.errs.push('console: ' + m.text().slice(0, 200)); });
  p.on('request', r => { const h = new globalThis.URL(r.url()).host; if (!/^127\.0\.0\.1/.test(h) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) p.hosts.add(h); });
  await p.goto(URL0, { waitUntil: 'networkidle', timeout: 120000 });
  await p.waitForSelector('.excalidraw', { timeout: 60000 }); await p.waitForTimeout(1200);
  p.ctx = ctx; return p;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
function ok(c, m) { if (!c) throw new Error(m); }
const T = []; const test = (n, f) => T.push({ n, f });
const draw = async (p, key, x0, y0, x1, y1, steps = 20) => { await p.keyboard.press(key); await p.mouse.move(x0, y0); await p.mouse.down(); for (let k = 1; k <= steps; k++) await p.mouse.move(x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps + (key === 'p' ? Math.sin(k / 2) * 12 : 0)); await p.mouse.up(); };
const sceneCount = p => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('excalidraw') || '[]').filter(e => !e.isDeleted).length; } catch { return -1; } });

test('Lädt ohne Fehler, Titel und Sprache, eigener Name', async () => {
  const p = await open();
  ok(await p.title() === 'Lernvideo-Tafel', 'Titel: ' + await p.title());
  const lang = await p.evaluate(() => document.documentElement.lang);
  ok(/^de/.test(lang), 'Sprache nicht deutsch: ' + lang);
  ok(/Menü|Werkzeuge|Formen|Hilfe|Szene/i.test(await p.evaluate(() => document.body.innerText)), 'Oberfläche nicht auf Deutsch');
  const txt = await p.evaluate(() => document.body.innerText);
  ok(/Lernvideo-Tafel/.test(txt), 'Eigener Name fehlt auf dem Startbildschirm');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Keine Verbindungen zu fremden Servern (Laden, Zeichnen, Menü, Hilfe, Bibliothek)', async () => {
  const p = await open();
  await draw(p, 'p', 400, 400, 700, 420); await draw(p, 'r', 800, 300, 1000, 450, 6);
  await p.click('.main-menu-trigger, [data-testid="main-menu-trigger"]').catch(() => { }); await wait(500); await p.keyboard.press('Escape');
  await p.keyboard.press('?'); await wait(600); await p.keyboard.press('Escape');
  await wait(2500);
  ok(p.hosts.size === 0, 'Fremde Server angefragt: ' + [...p.hosts].join(', '));
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Keine Excalidraw-Werbung, kein Teilen, keine Excalidraw-Links im Menü', async () => {
  const p = await open();
  const top = await p.evaluate(() => document.body.innerText);
  ok(!/Excalidraw\+|Try Excalidraw|14-day/i.test(top), 'Excalidraw+-Werbung sichtbar');
  ok(!(await p.locator('button:has-text("Teilen"), .collab-button').count()), 'Teilen-Knopf (Excalidraw-Server) sichtbar');
  await p.click('.main-menu-trigger, [data-testid="main-menu-trigger"]'); await wait(500);
  const menu = await p.evaluate(() => (document.querySelector('.dropdown-menu') || document.body).innerText);
  ok(!/Excalidraw\+|GitHub|Discord|Registrieren|Anmelden|Sign up|Sign in|Folge uns|Follow/i.test(menu), 'Excalidraw-Links im Menü: ' + menu.replace(/\s+/g, ' ').slice(0, 200));
  ok(!/Live-Zusammenarbeit/.test(menu), 'Live-Zusammenarbeit (Excalidraw-Server) im Menü');
  await p.keyboard.press('Escape');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Befehlspalette ohne Excalidraw-Links', async () => {
  const p = await open();
  await p.keyboard.press('Control+/'); await wait(700);
  const pal = await p.evaluate(() => (document.querySelector('.command-palette-dialog') || document.body).innerText);
  ok(/./.test(pal), 'Befehlspalette öffnet nicht');
  ok(!/GitHub|Discord|YouTube|Excalidraw\+|Folge uns|Follow us/i.test(pal), 'Excalidraw-Links in der Befehlspalette');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Zeichnen bleibt nach Neuladen erhalten', async () => {
  const p = await open();
  await draw(p, 'p', 300, 400, 600, 420); await draw(p, 'r', 700, 300, 900, 450, 6); await draw(p, 'o', 300, 550, 450, 650, 6);
  await wait(1500); const n = await sceneCount(p); ok(n >= 3, 'Nicht gespeichert: ' + n);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('.excalidraw'); await wait(1200);
  ok(await sceneCount(p) === n, 'Nach Neuladen fehlt etwas');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('App-Manifest und Symbole unter /neu/', async () => {
  const p = await open();
  const m = await p.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); if (!l) return null; const r = await fetch(l.href); return { url: r.url, j: await r.json() }; });
  ok(m && m.j.name === 'Lernvideo-Tafel', 'Manifest-Name: ' + (m && m.j.name));
  ok(m.url.includes(BASE), 'Manifest nicht unter /neu/: ' + m.url);
  for (const ic of m.j.icons) { const st = await p.evaluate(u => fetch(u).then(r => r.status), new globalThis.URL(ic.src, m.url).href); ok(st === 200, 'Symbol fehlt: ' + ic.src); }
  const links = await p.evaluate(() => [...document.querySelectorAll('link[rel*=icon]')].map(l => l.href));
  ok(links.every(h => h.includes(BASE)), 'Favicon zeigt auf falschen Pfad: ' + links.join(', '));
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Screenshots iPad hoch/quer und Computer', async () => {
  for (const [vp, n] of [[IPAD_H, 'ipad-hoch'], [IPAD_Q, 'ipad-quer'], [PC, 'computer']]) {
    const p = await open(vp, n === 'computer' ? 1 : 2); await p.screenshot({ path: `${SHOTS}/neu-${n}.png` });
    ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
  }
});

const filt = process.argv[2] || ''; let pass = 0, fail = 0;
for (const t of T) { if (filt && !t.n.includes(filt)) continue; const t0 = Date.now();
  try { await t.f(); pass++; console.log(`  ok   ${t.n} (${Date.now() - t0} ms)`); } catch (e) { fail++; console.log(`  FEHLER ${t.n}\n         ${String(e.message).split('\n').join('\n         ')}`); } }
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
await browser.close(); server.close(); process.exit(fail ? 1 : 0);
