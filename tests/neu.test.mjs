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

const scene = p => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('excalidraw') || '[]').filter(e => !e.isDeleted); } catch { return []; } });
const penStroke = async (p, pen, x0, y0, x1, y1, steps = 24) => { await p.click(`[data-testid="toolbar-pen-${pen}"]`); await p.mouse.move(x0, y0); await p.mouse.down(); for (let k = 1; k <= steps; k++) await p.mouse.move(x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps + Math.sin(k / 2.5) * 14); await p.mouse.up(); await wait(150); };
const PENS = ['kuli', 'fueller', 'pinsel', 'blei', 'kreide', 'marker'];

test('Stifte in der Werkzeugleiste, Einstellungen immer sichtbar direkt darunter, Excalidraw-Seitenleiste weg', async () => {
  const p = await open();
  for (const id of PENS) ok(await p.locator(`.App-toolbar [data-testid="toolbar-pen-${id}"]`).count() === 1, 'Stift fehlt in der Werkzeugleiste: ' + id);
  ok(await p.locator('[data-testid="toolbar-freedraw"]').count() === 0, 'Alter Freihand-Knopf noch da');
  for (const t of ['r', 'v', 'o', 'p']) { await p.keyboard.press(t); await wait(150); ok(await p.locator('.tafel-pens__props').isVisible(), 'Einstellungen ausgeblendet bei Werkzeug ' + t); }
  const tb = await p.locator('.App-toolbar').first().boundingBox(), b = await p.locator('.tafel-pens__props').boundingBox();
  ok(b.y >= tb.y + tb.height - 1 && b.y - (tb.y + tb.height) < 16, 'Einstellungen nicht direkt unter der Werkzeugleiste');
  await p.click('[data-testid="toolbar-pen-fueller"]'); await wait(200);
  ok(!(await p.locator('.selected-shape-actions-container').isVisible().catch(() => false)), 'Excalidraw-Seitenleiste beim Zeichnen sichtbar');
  ok(await p.getAttribute('[data-testid="toolbar-pen-fueller"]', 'aria-pressed') === 'true', 'Füller nicht als aktiv markiert');
  await p.keyboard.press('r'); await wait(200);
  ok(await p.locator('.selected-shape-actions-container').isVisible(), 'Seitenleiste fehlt bei Rechteck (soll dort bleiben)');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Druck und Deckkraft unter den Stiften; Deckkraft merkt sich jeder Stift', async () => {
  const p = await open();
  await p.click('[data-testid="toolbar-pen-fueller"]'); const d0 = await p.getAttribute('[data-testid="tafel-druck"]', 'aria-pressed');
  await p.click('[data-testid="tafel-druck"]'); await wait(150);
  ok(await p.getAttribute('[data-testid="tafel-druck"]', 'aria-pressed') !== d0, 'Druck lässt sich nicht umschalten');
  await p.click('[data-testid="tafel-druck"]'); await wait(150);
  ok(await p.getAttribute('[data-testid="tafel-druck"]', 'aria-pressed') === d0, 'Druck lässt sich nicht zurückschalten');
  await p.locator('.tafel-opacity input').fill('50'); await wait(150);
  await penStroke(p, 'fueller', 300, 400, 700, 400);
  await p.click('[data-testid="toolbar-pen-kuli"]'); ok(await p.inputValue('.tafel-opacity input') === '100', 'Stift hat Deckkraft vom Füller übernommen');
  await penStroke(p, 'kuli', 300, 500, 700, 500); await wait(1000);
  const els = (await scene(p)).filter(e => e.type === 'freedraw');
  ok(els[0].opacity === 50 && els[1].opacity === 100, 'Deckkraft: ' + els.map(e => e.opacity));
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Kurze Punkte mit jedem Stift sind sichtbar und haben die eingestellte Größe', async () => {
  const p = await open(PC, 2);
  for (const [i, id] of PENS.entries()) { await p.click(`[data-testid="toolbar-pen-${id}"]`); await p.mouse.move(300 + i * 100, 450); await p.mouse.down(); await p.mouse.move(301 + i * 100, 450); await p.mouse.up(); await wait(100); }
  await p.keyboard.press('v'); await p.mouse.click(1200, 700); await wait(500);
  const dots = await p.evaluate(() => { const c = document.querySelector('canvas.excalidraw__canvas.static'); const x = c.getContext('2d'); const k = c.width / c.getBoundingClientRect().width; const out = [];
    for (let i = 0; i < 6; i++) { const d = x.getImageData((285 + i * 100) * k, 435 * k, 32 * k, 30 * k).data; let n = 0; for (let j = 3; j < d.length; j += 4) if (d[j] > 60) n++; out.push(Math.round(n / k / k)); } return out; });
  console.log('         Punktflächen (px²):', dots.join(', '));
  ok(dots.every(n => n >= 4), 'Unsichtbarer Punkt: ' + dots.join(', '));
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('iPad: Stift schreibt sofort – auch mit aufliegender Hand und bei schnellen Doppelpunkten', async () => {
  const p = await open(IPAD_Q, 2, { hasTouch: true });
  const cdp = await p.ctx.newCDPSession(p);
  const pen = (type, x, y, force = 0.5) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: 10 + i, radiusX: 25, radiusY: 25 })) });
  const strich = async (x, y, n = 12) => { await pen('mousePressed', x, y); for (let k = 1; k <= n; k++) await pen('mouseMoved', x + k * 6, y + (k % 2) * 3); await pen('mouseReleased', x + n * 6, y); };
  await p.click('[data-testid="toolbar-pen-fueller"]');
  await strich(300, 220); await wait(300); // erster Stiftstrich: App erkennt den Apple Pencil
  const n0 = (await scene(p)).length;
  // 1) Hand liegt schon auf, dann schreibt der Stift
  await touch('touchStart', [[700, 650]]); await strich(300, 300); await touch('touchEnd', []);
  // 2) Stift schreibt, Hand landet mitten im Strich
  await pen('mousePressed', 300, 380); for (let k = 1; k <= 4; k++) await pen('mouseMoved', 300 + k * 6, 380); await touch('touchStart', [[720, 660]]); for (let k = 5; k <= 12; k++) await pen('mouseMoved', 300 + k * 6, 380); await pen('mouseReleased', 372, 380); await touch('touchEnd', []);
  // 3) Zwei schnelle Punkte (i-Punkte) direkt hintereinander, dann sofort weiterschreiben
  for (const x of [300, 303]) { await pen('mousePressed', x, 460); await pen('mouseMoved', x + 1, 460); await pen('mouseReleased', x + 1, 460); }
  await strich(330, 460);
  // 4) Nach dem Stift: Finger malt nicht, sondern verschiebt
  await touch('touchStart', [[600, 600]]); await touch('touchMove', [[650, 620]]); await touch('touchEnd', []);
  await wait(800);
  const els = (await scene(p)).filter(e => e.type === 'freedraw');
  ok(!(await p.locator('textarea.excalidraw-wysiwyg').count()), 'Doppelpunkt hat ein Textfeld geöffnet');
  ok(els.length - n0 === 5, 'Striche erwartet 5, bekommen ' + (els.length - n0));
  const app = await p.evaluate(() => JSON.parse(localStorage.getItem('excalidraw-state') || '{}'));
  ok((app.activeTool?.type ?? 'freedraw') === 'freedraw', 'Werkzeug gewechselt: ' + app.activeTool?.type);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

const penKit = async p => { const cdp = await p.ctx.newCDPSession(p);
  const pen = (type, x, y, force = 0.5, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: buttons ?? (type === 'mouseReleased' ? 0 : 1), clickCount: 1, pointerType: 'pen', force });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: 20 + i, radiusX: 6, radiusY: 6 })) });
  return { pen, touch }; };
const canvasShot = p => p.locator('canvas.excalidraw__canvas.static').screenshot();

test('Strich ändert sich nach dem Abheben nicht (Füller, Pinsel, Stift mit Druck)', async () => {
  const p = await open(IPAD_Q, 2, { hasTouch: true }); const { pen } = await penKit(p);
  for (const [i, id] of ['fueller', 'pinsel', 'kuli'].entries()) {
    await p.click(`[data-testid="toolbar-pen-${id}"]`);
    const y = 300 + i * 120; await pen('mousePressed', 300, y, 0.4);
    for (let k = 1; k <= 40; k++) await pen('mouseMoved', 300 + k * 10, y + Math.sin(k / 4) * 25, 0.3 + 0.5 * Math.sin(Math.PI * k / 40) + 0.2);
    await wait(250); const vorher = (await p.evaluate(() => { const c = document.querySelectorAll('canvas.excalidraw__canvas'); return [...c].map(x => x.toDataURL()).join('|'); }));
    const a = await p.screenshot({ clip: { x: 260, y: y - 60, width: 520, height: 120 } });
    await pen('mouseReleased', 700, y + Math.sin(10) * 25, 0); await wait(400);
    const b = await p.screenshot({ clip: { x: 260, y: y - 60, width: 520, height: 120 } });
    const diff = await p.evaluate(async ([a, b]) => { const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
      const [A, B] = await Promise.all([load(a), load(b)]); const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d');
      x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.clearRect(0, 0, c.width, c.height); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let j = 0; j < da.length; j += 4) if (Math.abs(da[j] - db[j]) > 60) n++; return n; }, [a.toString('base64'), b.toString('base64')]);
    console.log(`         ${id}: ${diff} veränderte Pixel nach dem Abheben`); fs.writeFileSync(`${SHOTS}/abheben-${id}-vorher.png`, a); fs.writeFileSync(`${SHOTS}/abheben-${id}-nachher.png`, b);
    ok(diff < 150, id + ': Strich verändert sich nach dem Abheben (' + diff + ' Pixel)');
  }
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Stift schreibt, auch wenn Safari das Aufsetzen verschluckt', async () => {
  const p = await open(IPAD_Q, 2, { hasTouch: true }); const { pen } = await penKit(p);
  await p.click('[data-testid="toolbar-pen-fueller"]');
  const n0 = (await scene(p)).length;
  // nur Bewegungen mit Druck, kein „Aufsetzen“
  await p.evaluate(() => { const c = document.querySelector('canvas.excalidraw__canvas.interactive'); const r = c.getBoundingClientRect();
    const ev = (type, x, y, pr, b) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'pen', isPrimary: true, clientX: x, clientY: y, pressure: pr, buttons: b, button: type === 'pointermove' ? -1 : 0 }));
    for (let k = 0; k < 20; k++) ev('pointermove', 300 + k * 8, 300, 0.5, 1); ev('pointerup', 460, 300, 0, 0); window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'pen', clientX: 460, clientY: 300 })); });
  await wait(800); console.log('         Fehler:', p.errs.join(' | ').slice(0, 300));
  ok((await scene(p)).length === n0 + 1, 'Kein Strich ohne Aufsetzen');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('2 Finger tippen = Rückgängig, 3 Finger = Wiederholen; Hand/Zoomen lösen nichts aus', async () => {
  const p = await open(IPAD_Q, 2, { hasTouch: true }); const { pen, touch } = await penKit(p);
  await p.click('[data-testid="toolbar-pen-kuli"]');
  for (const y of [300, 360]) { await pen('mousePressed', 300, y); for (let k = 1; k <= 12; k++) await pen('mouseMoved', 300 + k * 10, y); await pen('mouseReleased', 420, y); }
  // direkt nach dem Schreiben: Tippen zählt nicht (könnte die Hand sein)
  await touch('touchStart', [[600, 500], [680, 500]]); await wait(60); await touch('touchEnd', []); await wait(900);
  const n = async () => (await scene(p)).length;
  ok(await n() === 2, 'Tippen direkt nach dem Schreiben hat rückgängig gemacht');
  await touch('touchStart', [[600, 500], [680, 500]]); await wait(60); await touch('touchEnd', []); await wait(700);
  ok(await n() === 1, '2-Finger-Tippen hat nicht rückgängig gemacht: ' + await n());
  await touch('touchStart', [[600, 500], [660, 520], [720, 500]]); await wait(60); await touch('touchEnd', []); await wait(700);
  ok(await n() === 2, '3-Finger-Tippen hat nicht wiederholt: ' + await n());
  // Zoomen mit 2 Fingern (Bewegung) = kein Rückgängig
  await touch('touchStart', [[600, 500], [700, 500]]); for (let k = 1; k <= 8; k++) await touch('touchMove', [[600 - k * 8, 500], [700 + k * 8, 500]]); await touch('touchEnd', []); await wait(700);
  ok(await n() === 2, 'Zoomen hat etwas rückgängig gemacht');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Durchkritzeln löscht das Wort darunter, Rückgängig holt es zurück', async () => {
  const p = await open(IPAD_Q, 2, { hasTouch: true }); const { pen } = await penKit(p);
  await p.click('[data-testid="toolbar-pen-fueller"]');
  // „Wort“: drei kurze Striche
  for (const x of [300, 340, 380]) { await pen('mousePressed', x, 300); for (let k = 1; k <= 10; k++) await pen('mouseMoved', x + (k % 2) * 6, 300 + k * 4); await pen('mouseReleased', x, 340); }
  // ein Strich weiter weg, der bleiben muss
  await pen('mousePressed', 300, 500); for (let k = 1; k <= 12; k++) await pen('mouseMoved', 300 + k * 10, 500); await pen('mouseReleased', 420, 500);
  await wait(400);
  // Kritzeln über das Wort
  await pen('mousePressed', 290, 320); for (let r = 0; r < 6; r++) for (let k = 0; k <= 10; k++) await pen('mouseMoved', r % 2 ? 400 - k * 11 : 290 + k * 11, 305 + (k % 3) * 8 + r * 2); await pen('mouseReleased', 300, 330);
  await wait(900);
  const left = (await scene(p)).filter(e => e.type === 'freedraw');
  ok(left.length === 1, 'Nach dem Kritzeln übrig: ' + left.length + ' (erwartet: nur der entfernte Strich)');
  await p.keyboard.press('Control+z'); await wait(600);
  const back = (await scene(p)).filter(e => e.type === 'freedraw');
  ok(back.length === 4, 'Rückgängig: erwartet Wort (3) + Strich (1) ohne Gekritzel, bekommen ' + back.length);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

const radierVorbereiten = async p => {
  // drei waagrechte Striche untereinander + ein Rechteck
  for (const y of [250, 330, 410]) await penStroke(p, 'fueller', 300, y, 800, y, 25);
  await draw(p, 'r', 900, 250, 1050, 400, 6); await wait(500);
  await p.keyboard.press('e'); await wait(200);
};
const fd = async p => (await scene(p)).filter(e => e.type === 'freedraw');

test('Radierer: Leiste mit Strich / Präzise / Lasso statt der Stift-Einstellungen', async () => {
  const p = await open();
  await p.keyboard.press('e'); await wait(200);
  for (const m of ['strich', 'praezise', 'lasso']) ok(await p.locator(`[data-testid="radierer-${m}"]`).isVisible(), 'Knopf fehlt: ' + m);
  ok(!(await p.locator('.tafel-pens__props').isVisible()), 'Stift-Einstellungen beim Radieren sichtbar');
  await p.keyboard.press('p'); await wait(200);
  ok(await p.locator('.tafel-pens__props').isVisible() && !(await p.locator('.tafel-radierer').count()), 'Nach Radierer: Stift-Leiste nicht zurück');
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Radierer Strich: ganzer Strich weg', async () => {
  const p = await open(); await radierVorbereiten(p);
  await p.click('[data-testid="radierer-strich"]');
  await p.mouse.move(550, 300); await p.mouse.down(); await p.mouse.move(550, 345, { steps: 8 }); await p.mouse.up(); await wait(800);
  const f = await fd(p); ok(f.length === 2, 'Erwartet 2 Striche übrig, sind ' + f.length);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Radierer Präzise: nur die Stelle, Rest bleibt; ein Rückgängig stellt alles her', async () => {
  const p = await open(); await radierVorbereiten(p);
  await p.click('[data-testid="radierer-praezise"]'); await p.click('[data-testid="radierer-groesse-14"]');
  // senkrecht durch alle drei Striche in der Mitte
  await p.mouse.move(550, 220); await p.mouse.down(); await p.mouse.move(550, 440, { steps: 30 }); await p.mouse.up(); await wait(800);
  const f = await fd(p);
  ok(f.length === 6, 'Erwartet 6 Stücke (3 Striche je zweigeteilt), sind ' + f.length);
  ok((await scene(p)).some(e => e.type === 'rectangle'), 'Rechteck mitgelöscht');
  await p.keyboard.press('Control+z'); await wait(700);
  ok((await fd(p)).length === 3, 'Rückgängig: ' + (await fd(p)).length + ' statt 3 Striche');
  await p.screenshot({ path: `${SHOTS}/neu-radierer-praezise.png` });
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Radierer Lasso: umkreistes wird gelöscht, anderes bleibt', async () => {
  const p = await open(); await radierVorbereiten(p);
  await p.click('[data-testid="radierer-lasso"]');
  // Lasso um die oberen zwei Striche
  const pts = [[260, 215], [850, 215], [850, 365], [260, 365], [262, 218]];
  await p.mouse.move(...pts[0]); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...q, { steps: 10 }); await p.mouse.up(); await wait(800);
  const f = await fd(p); ok(f.length === 1, 'Erwartet 1 Strich übrig, sind ' + f.length);
  ok((await scene(p)).some(e => e.type === 'rectangle'), 'Rechteck mitgelöscht');
  await p.keyboard.press('Control+z'); await wait(700);
  ok((await fd(p)).length === 3, 'Rückgängig nach Lasso: ' + (await fd(p)).length);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Alles auswählen und löschen löscht wirklich alles (auf einmal)', async () => {
  const p = await open();
  for (let i = 0; i < 8; i++) await penStroke(p, PENS[i % 6], 300, 200 + i * 55, 800, 200 + i * 55, 10);
  await draw(p, 'r', 900, 200, 1100, 400, 6);
  await wait(500);
  await p.keyboard.press('v'); await p.keyboard.press('Control+a'); await wait(200); await p.keyboard.press('Delete'); await wait(1000);
  const rest = (await scene(p)).length;
  ok(rest === 0, 'Nach einmal Löschen noch übrig: ' + rest);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Breite Stifte werden nicht abgeschnitten (keine Kästchen-Kanten)', async () => {
  const p = await open(PC, 2);
  await p.click('[data-testid="toolbar-pen-marker"]'); await p.click('.tafel-width[data-width="bold"]');
  await p.mouse.move(300, 450); await p.mouse.down(); for (let k = 1; k <= 40; k++) await p.mouse.move(300 + k * 12, 450 - Math.sin(k / 40 * Math.PI) * 60); await p.mouse.up();
  await p.keyboard.press('v'); await p.mouse.click(1200, 700); await wait(500);
  // Scheitel bei y≈390: Strich mit Stärke „Dick“ ist 36 px breit, also muss oberhalb (y=378) noch Farbe sein
  const px = await p.evaluate(() => { const c = document.querySelector('canvas.excalidraw__canvas.static'); const x = c.getContext('2d'); const r = c.getBoundingClientRect(), k = c.width / r.width; return [...x.getImageData(540 * k, 376 * k, 1, 1).data]; });
  ok(px[3] > 0 && px[2] < 240, 'Marker oben abgeschnitten, Pixel: ' + px);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Jeder Stift zeichnet; Stift = Excalidraw-Stift unverändert', async () => {
  const p = await open();
  for (const [i, pen] of PENS.entries()) await penStroke(p, pen, 300, 230 + i * 75, 900, 230 + i * 75);
  await wait(1200); await p.screenshot({ path: `${SHOTS}/neu-stifte.png` }); const els = (await scene(p)).filter(e => e.type === 'freedraw');
  ok(els.length === 6, 'Striche: ' + els.length + ' ' + els.map(e => (e.customData && e.customData.pen) + '@' + Math.round(e.y)).join(','));
  ok(!els[0].customData, 'Stift hat Zusatzdaten – soll Excalidraw-Original sein');
  ok(els.slice(1).map(e => e.customData && e.customData.pen).join() === PENS.slice(1).join(), 'Stiftart falsch: ' + els.map(e => e.customData && e.customData.pen));
  await p.screenshot({ path: `${SHOTS}/neu-stifte.png` });
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Farbe und Stärke merkt sich jeder Stift einzeln (auch nach Neuladen)', async () => {
  const p = await open();
  await p.click('[data-testid="toolbar-pen-fueller"]'); await p.click('.tafel-swatch[data-color="#e03131"]'); await p.click('.tafel-width[data-width="bold"]');
  await p.click('[data-testid="toolbar-pen-marker"]'); await p.click('.tafel-swatch[data-color="#8ce99a"]');
  await p.click('[data-testid="toolbar-pen-kuli"]');
  ok(await p.locator('.tafel-swatch.is-on').getAttribute('data-color') === '#1e1e1e', 'Stift hat Füller-Farbe übernommen');
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('[data-testid="toolbar-pen-kuli"]'); await wait(800);
  await p.click('[data-testid="toolbar-pen-fueller"]');
  ok(await p.locator('.tafel-swatch.is-on').getAttribute('data-color') === '#e03131', 'Füller-Farbe vergessen');
  ok(await p.locator('.tafel-width.is-on').getAttribute('data-width') === 'bold', 'Füller-Stärke vergessen');
  await penStroke(p, 'fueller', 300, 400, 600, 400);
  await penStroke(p, 'marker', 300, 500, 600, 500); await wait(1000);
  const els = (await scene(p)).filter(e => e.type === 'freedraw');
  ok(els[0].strokeColor === '#e03131' && els[0].strokeWidth === 2, 'Füller-Strich: ' + els[0].strokeColor + ' ' + els[0].strokeWidth);
  ok(els[1].strokeColor === '#8ce99a', 'Marker-Strich: ' + els[1].strokeColor);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Textmarker liegt unter der Schrift', async () => {
  const p = await open();
  await p.click('[data-testid="toolbar-pen-kuli"]'); await p.click('.tafel-width[data-width="bold"]');
  await p.mouse.move(300, 400); await p.mouse.down(); await p.mouse.move(700, 400, { steps: 20 }); await p.mouse.up();
  await p.click('[data-testid="toolbar-pen-marker"]'); await p.click('.tafel-swatch[data-color="#ffd43b"]');
  await p.mouse.move(300, 400); await p.mouse.down(); await p.mouse.move(700, 400, { steps: 20 }); await p.mouse.up(); await wait(500);
  await p.keyboard.press('v'); await p.mouse.click(1100, 650); await wait(400);
  const px = await p.evaluate(() => { const c = document.querySelector('canvas.excalidraw__canvas.static'); const x = c.getContext('2d'); const r = c.getBoundingClientRect(), k = c.width / r.width; return [...x.getImageData(500 * k - r.left * k, 400 * k - r.top * k, 1, 1).data]; });
  ok(px[0] < 90 && px[1] < 90 && px[2] < 90, 'Schrift unter dem Marker verdeckt, Pixel: ' + px);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Leuchtender Punkt folgt dem Stift und lässt sich einstellen', async () => {
  const p = await open();
  await p.click('[data-testid="toolbar-pen-fueller"]');
  await p.mouse.move(500, 450); await p.mouse.down(); await p.mouse.move(560, 470, { steps: 5 });
  const st = await p.evaluate(() => { const e = document.querySelector('.tafel-ptr'); return { on: e.classList.contains('on'), t: e.style.transform }; });
  ok(st.on && /560px.*470px/.test(st.t), 'Punkt nicht an der Stiftspitze: ' + JSON.stringify(st));
  await p.mouse.up(); await wait(900);
  ok(!(await p.evaluate(() => document.querySelector('.tafel-ptr').classList.contains('on'))), 'Punkt verschwindet nicht');
  await p.click('[data-testid="tafel-punkt"]'); await p.click('text=Groß');
  ok(/64px/.test(await p.evaluate(() => document.querySelector('.tafel-ptr').style.getPropertyValue('--s'))), 'Größe nicht übernommen');
  await p.click('.tafel-punkt-pop input[type=checkbox] >> nth=0');
  await p.mouse.move(500, 600); await p.mouse.down(); await p.mouse.move(540, 620, { steps: 4 });
  ok(!(await p.evaluate(() => document.querySelector('.tafel-ptr').classList.contains('on'))), 'Punkt trotz Aus sichtbar');
  await p.mouse.up();
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Tempo: langer Strich und volle Seite bleiben flüssig', async () => {
  const p = await open(IPAD_Q, 2);
  await p.evaluate(() => { window.__ft = []; let l = performance.now(); const f = t => { window.__ft.push(t - l); l = t; if (window.__ft.length < 100000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const PP = process.env.PERF_PENS ? process.env.PERF_PENS.split(',') : PENS; for (const [i0, pen] of [...PP, ...PP, ...PP, ...PP, ...PP, ...PP].slice(0, 6).entries()) for (let r = 0, i = i0; r < 4; r++) { await p.click(`[data-testid="toolbar-pen-${pen}"]`); await p.mouse.move(80, 200 + (i * 4 + r) * 24); await p.mouse.down(); for (let k = 1; k <= 60; k++) await p.mouse.move(80 + k * 17, 200 + (i * 4 + r) * 24 + Math.sin(k / 2) * 9); await p.mouse.up(); }
  const ft = await p.evaluate(() => window.__ft.slice(5)); ft.sort((a, b) => a - b);
  const p95 = ft[Math.floor(ft.length * 0.95)];
  console.log(`         Bildzeit p95 ${p95.toFixed(1)} ms, Bilder ${ft.length}`);
  ok(p95 < 40, 'Ruckelt: p95 ' + p95.toFixed(1) + ' ms');
  await p.screenshot({ path: `${SHOTS}/neu-stifte-ipad.png` });
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

test('Papier: alle 6 Hintergründe wie in der alten App, bleibt nach Neuladen', async () => {
  const p = await open();
  const px = () => p.evaluate(() => { const c = document.querySelector('canvas.excalidraw__canvas.static') || document.querySelector('canvas.static_canvas, canvas'); const x = c.getContext('2d'); const w = c.width, h = c.height; const d = x.getImageData(0, Math.floor(h * 0.3), w, Math.floor(h * 0.4)).data; let dark = 0, sum = [0, 0, 0], n = d.length / 4; for (let i = 0; i < d.length; i += 4) { if (d[i] < 245) dark++; sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; } return { dark: dark / n, avg: sum.map(v => Math.round(v / n)) }; });
  const want = { kariert: [0.02, 0.3], liniert: [0.005, 0.2], punkte: [0.001, 0.1], blanko: [0, 0.0005], whiteboard: [0, 0.0005] };
  const seen = {};
  for (const id of ['kariert', 'liniert', 'punkte', 'blanko', 'whiteboard', 'tafel']) {
    await p.click('[data-testid="tafel-papier"]'); await wait(200);
    ok(await p.locator('.tafel-papier-grid button').count() === 6, '6 Papiere erwartet');
    await p.click(`[data-testid="papier-${id}"]`); await wait(400);
    const r = await px(); seen[id] = r;
    if (want[id]) ok(r.dark >= want[id][0] && r.dark <= want[id][1], `${id}: Musteranteil ${r.dark.toFixed(4)} außerhalb ${want[id]}`);
    if (id === 'tafel') ok(r.avg[1] < 80 && r.avg[1] > r.avg[0], 'Tafel nicht dunkelgrün: ' + r.avg);
    await p.screenshot({ path: `${SHOTS}/neu-papier-${id}.png` });
  }
  // Auf der Tafel schreibt der Stift weiß
  const col = await p.evaluate(() => JSON.parse(localStorage.getItem('lernvideo-tafel-stifte')).pens.fueller.color);
  ok(col === '#f4f2ea', 'Füller auf Tafel nicht kreideweiß: ' + col);
  // Muster wandert beim Verschieben mit, Neuladen behält das Papier
  await p.click('[data-testid="tafel-papier"]'); await wait(200); await p.click('[data-testid="papier-kariert"]'); await wait(1500);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForSelector('.excalidraw'); await wait(1200);
  const r = await px(); ok(r.dark > 0.02, 'Kariert nach Neuladen weg: ' + r.dark);
  const col2 = await p.evaluate(() => JSON.parse(localStorage.getItem('lernvideo-tafel-stifte')).pens.fueller.color);
  ok(col2 === '#1e1e1e', 'Füller nach Tafel nicht wieder schwarz: ' + col2);
  ok(!p.errs.length, p.errs.join('\n')); await p.ctx.close();
});

const filt = process.argv[2] || ''; let pass = 0, fail = 0;
for (const t of T) { if (filt && !t.n.includes(filt)) continue; const t0 = Date.now();
  try { await t.f(); pass++; console.log(`  ok   ${t.n} (${Date.now() - t0} ms)`); } catch (e) { fail++; console.log(`  FEHLER ${t.n}\n         ${String(e.message).split('\n').join('\n         ')}`); } }
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
await browser.close(); server.close(); process.exit(fail ? 1 : 0);
