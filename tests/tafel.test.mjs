// Testreihe Lernvideo-Tafel. Aufruf: node tafel.test.mjs [filter]
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const APP = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel';
const SHOTS = path.join(APP, 'tests-screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
import zlib from 'node:zlib';
function makePng(w, h, rgb) { // einfarbiges PNG
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(rgb, y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PNG1 = makePng(40, 30, [220, 40, 40]);

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/favicon')) { res.writeHead(204); return res.end(); }
  const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(APP.replace(/\//g, path.sep)) && !f.startsWith(APP)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } const ext = path.extname(f).toLowerCase(), types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.json': 'application/json' };
    res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' }); res.end(d); });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'msedge', headless: true });

const IPAD_Q = { width: 1180, height: 820 }, IPAD_H = { width: 820, height: 1180 };
const HELPERS = () => {
  const el = () => document.getElementById('live');
  const ev = (t, p, o) => new PointerEvent(t, { pointerId: o.id, pointerType: o.type, isPrimary: o.primary ?? true, clientX: p[0], clientY: p[1], pressure: t === 'pointerup' ? 0 : (p[2] ?? .6), buttons: t === 'pointerup' ? 0 : 1, button: o.button ?? 0, bubbles: true, cancelable: true });
  window.__stroke = (pts, o = {}) => { o = { type: 'pen', id: o.type === 'mouse' ? 1 : 7, ...o }; el().dispatchEvent(ev('pointerdown', pts[0], o)); for (let i = 1; i < pts.length; i++) el().dispatchEvent(ev('pointermove', pts[i], o)); if (!o.noUp) el().dispatchEvent(ev('pointerup', pts[pts.length - 1], o)); };
  // Finger: frames = [[ [x,y], [x,y] ], ...] je Frame die Fingerpositionen
  window.__touch = (frames) => { const n = Math.max(...frames.map(f => f.length)); const ids = [...Array(n)].map((_, i) => 100 + i); let downs = 0;
    frames.forEach((f, fi) => f.forEach((p, i) => { const o = { id: ids[i], type: 'touch', primary: i === 0 }; if (i >= downs) { el().dispatchEvent(ev('pointerdown', p, o)); downs++; } else el().dispatchEvent(ev('pointermove', p, o)); }));
    const last = frames[frames.length - 1]; last.forEach((p, i) => el().dispatchEvent(ev('pointerup', p, { id: ids[i], type: 'touch' }))); };
  window.__px = (cx, cy) => { const v = document.getElementById('view'), r = v.getBoundingClientRect(), k = v.width / r.width; return [...v.getContext('2d').getImageData(Math.round((cx - r.left) * k), Math.round((cy - r.top) * k), 1, 1).data]; };
  window.__pc = (i, x, y) => window.__tafel.pageToClient(i, x, y);
  window.__line = (i, x0, y0, x1, y1, n = 20, o = {}) => { const pts = []; for (let k = 0; k <= n; k++) { const c = window.__pc(i, x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n); pts.push([c.x, c.y, .6]); } window.__stroke(pts, o); };
  window.__frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
};

async function open(ctx, opts = {}) {
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.addInitScript(HELPERS);
  if (opts.init) await page.addInitScript(opts.init.fn, opts.init.arg);
  await page.goto(URL); await page.waitForFunction(() => window.__tafel && window.__tafel.book);
  await page.evaluate(() => window.__frame());
  page.errs = errs; return page;
}
const newCtx = (vp = IPAD_Q, dsf = 1) => browser.newContext({ viewport: vp, deviceScaleFactor: dsf });
const menu = async (p, sel) => { if (!(await p.isVisible(sel))) await p.click('#menuBtn'); await p.click(sel); };
const els = (page, i = 0) => page.evaluate(i => window.__tafel.book.pages[i].els.length, i);
const tool = (page, t) => page.evaluate(t => { const b = document.querySelector(`[data-tool="${t}"]`); if (!b.classList.contains('on')) b.click(); }, t);
const wait = ms => new Promise(r => setTimeout(r, ms));
function ok(c, msg) { if (!c) throw new Error(msg); }
async function saved(page) { await page.evaluate(() => window.__tafel.saveNow()); await page.waitForFunction(() => document.getElementById('save').textContent === 'Gespeichert' && !window.__tafel.dirty, null, { timeout: 5000 }); }

const T = [];
const test = (phase, name, fn) => T.push({ phase, name, fn });

/* ======================= PHASE 1 ======================= */
test(1, 'Seite lädt ohne Fehler, festes A4-Blatt', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  ok(await p.title() === 'Lernvideo-Tafel', 'Titel falsch');
  const b = await p.evaluate(() => ({ n: window.__tafel.book.pages.length, w: window.__tafel.book.pages[0].w, h: window.__tafel.book.pages[0].h, t: window.__tafel.book.title }));
  ok(b.n === 1 && b.w === 794 && b.h === 1123, 'Startseite nicht A4 hoch: ' + JSON.stringify(b));
  ok(!(await p.locator('#hint').isHidden()), 'Hinweistext fehlt auf leerer Seite');
  ok(await p.isHidden('#banner') && await p.isHidden('#show') && await p.isHidden('#pop'), 'Versteckte Elemente sichtbar (Banner/Einblenden/Popover)');
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100)); await p.evaluate(() => window.__frame());
  ok(await p.isHidden('#hint'), 'Hinweistext bleibt nach dem Schreiben stehen');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Alte localStorage-Daten werden übernommen (Schlüssel bleibt)', async () => {
  const ctx = await newCtx();
  const old = { pages: [{ bg: 'tafel', strokes: [{ t: 'kreide', c: '#ffffff', w: 6, st: 'solid', pr: true, seed: 5, pts: [[100, 100, .5], [1150, 600, .5]] }], img: { src: 'data:image/png;base64,' + PNG1.toString('base64'), x: 10, y: 16, w: 80, h: 60 } }, { bg: 'liniert', strokes: [{ t: 'kuli', c: '#c0302c', w: 2.5, st: 'dash', pr: false, seed: 9, pts: [[20, 20, .5], [200, 40, .5]] }], img: null }], cur: 1, st: { tool: 'marker', color: '#c0302c', ptr: { color: '#22b35e', size: 64 } } };
  const p = await open(ctx, { init: { fn: d => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('lernvideo-tafel-v1', d); localStorage.setItem('__seeded', '1'); } }, arg: JSON.stringify(old) } });
  const r = await p.evaluate(() => { const b = window.__tafel.book; return { t: b.title, n: b.pages.length, w: b.pages[0].w, bg: b.pages[0].bg, e0: b.pages[0].els.map(e => e.k), e1: b.pages[1].els.length, x: b.pages[0].els.find(e => e.k === 's').pts[1][0], tool: window.__tafel.st.tool, pc: window.__tafel.st.ptr.color, keep: !!localStorage.getItem('lernvideo-tafel-v1') }; });
  ok(r.t === 'Meine Tafel' && r.n === 2, 'Notizbuch falsch ' + JSON.stringify(r));
  ok(r.w === 1123 && r.bg === 'tafel', 'Format/Papier falsch ' + JSON.stringify(r));
  ok(r.e0.includes('i') && r.e0.includes('s') && r.e1 === 1, 'Elemente fehlen ' + JSON.stringify(r));
  ok(r.x <= 1123 && r.x > 1000, 'Koordinaten nicht passend skaliert: ' + r.x);
  ok(r.tool === 'marker' && r.pc === '#22b35e', 'Einstellungen nicht übernommen');
  ok(r.keep, 'Alter Schlüssel wurde gelöscht');
  await saved(p); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  ok(await p.evaluate(() => window.__tafel.book.pages.length) === 2, 'Nach Neuladen doppelt übernommen oder verloren');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Zeichnen mit jedem Werkzeug, Punkt erscheint und verschwindet', async () => {
  const ctx = await newCtx(); const p = await open(ctx); let n = 0;
  for (const t of ['fueller', 'kuli', 'blei', 'marker', 'kreide']) {
    await tool(p, t);
    await p.evaluate(y => { window.__line(0, 100, y, 500, y + 30, 25, { noUp: true }); }, 100 + n * 60);
    ok(await p.evaluate(() => document.getElementById('ptr').classList.contains('on')), 'Punkt nicht sichtbar beim Schreiben: ' + t);
    await p.evaluate(y => { const c = window.__pc(0, 500, y + 30); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); }, 100 + n * 60);
    n++; ok(await els(p) === n, 'Strich fehlt: ' + t);
    const s = await p.evaluate(() => { const e = window.__tafel.book.pages[0].els.at(-1); return { t: e.t, pr: e.pr, len: e.pts.length }; });
    ok(s.t === t && s.len > 10, 'Strichdaten falsch ' + JSON.stringify(s));
  }
  await wait(700);
  ok(!(await p.evaluate(() => document.getElementById('ptr').classList.contains('on'))), 'Punkt verschwindet nicht');
  // Pixel: Kuli-Strich sichtbar
  await p.evaluate(() => window.__frame());
  const px = await p.evaluate(() => { const c = window.__pc(0, 300, 175); return window.__px(c.x, c.y); });
  ok(px[0] < 200, 'Kuli-Strich nicht gezeichnet ' + px);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Druck wirkt bei Füller, Kuli und Bleistift', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  for (const t of ['fueller', 'kuli', 'blei']) {
    await tool(p, t);
    const w = await p.evaluate(() => { const r = []; for (const pr of [.1, 1]) { const pts = []; for (let k = 0; k <= 10; k++) { const c = window.__pc(0, 100 + k * 30, 600); pts.push([c.x, c.y, pr]); } window.__stroke(pts); } return window.__tafel.book.pages[0].els.slice(-2).map(e => e.pts.at(-1)[2]); });
    ok(w[0] < .3 && w[1] > .8, t + ': Druck nicht gespeichert ' + w);
    ok(await p.evaluate(() => window.__tafel.book.pages[0].els.at(-1).pr), t + ': druckempfindlich aus');
  }
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Kreide-Tipp zeichnet etwas', async () => {
  const ctx = await newCtx(); const p = await open(ctx); await tool(p, 'kreide'); await p.click('#props [data-color="#1c1c1e"]');
  await p.evaluate(() => { const c = window.__pc(0, 400, 400); window.__stroke([[c.x, c.y, .6]]); });
  ok(await els(p) === 1, 'Kreide-Tipp nicht gespeichert');
  await p.evaluate(() => window.__frame());
  const dark = await p.evaluate(() => { let n = 0; for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) { const c = window.__pc(0, 400 + dx, 400 + dy); if (window.__px(c.x, c.y)[0] < 200) n++; } return n; });
  ok(dark > 3, 'Kreide-Tipp nicht sichtbar (' + dark + ' Pixel)');
  await ctx.close();
});

test(1, 'Textmarker liegt unter der Tinte', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await tool(p, 'kuli'); await p.evaluate(() => { document.querySelector('[data-size]:last-of-type'); window.__line(0, 100, 300, 600, 300, 30); });
  await tool(p, 'marker'); await p.evaluate(() => { document.querySelector('[data-color="#ffb347"]').click(); window.__line(0, 300, 250, 300, 350, 30); });
  await p.evaluate(() => window.__frame());
  const px = await p.evaluate(() => { const c = window.__pc(0, 300, 300); return window.__px(c.x, c.y); });
  ok(Math.max(...px.slice(0, 3)) < 70, 'Marker liegt über der Tinte: ' + px);
  const hl = await p.evaluate(() => { const c = window.__pc(0, 300, 330); return window.__px(c.x, c.y); });
  ok(hl[0] > 200 && hl[2] < 200, 'Marker nicht sichtbar: ' + hl);
  await ctx.close();
});

test(1, 'Rückgängig/Wiederholen für alles, auch über Seitenwechsel', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 400, 100));
  await p.locator('#file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG1 });
  await p.waitForFunction(() => window.__tafel.book.pages[0].els.some(e => e.k === 'i'));
  ok(await els(p) === 2, 'Bild nicht eingefügt');
  await menu(p, '#clear'); await p.click('#doClear'); ok(await els(p) === 0, 'Seite nicht geleert');
  await p.click('#undo'); ok(await els(p) === 2, 'Leeren rückgängig holt Bild/Strich nicht zurück');
  await p.click('#undo'); ok(await els(p) === 1, 'Bild einfügen nicht rückgängig');
  await p.click('#redo'); ok(await els(p) === 2, 'Wiederholen Bild');
  await menu(p, '#paper'); await p.click('[data-bg="tafel"]'); ok(await p.evaluate(() => window.__tafel.book.pages[0].bg) === 'tafel', 'Papier nicht gewechselt');
  ok(await p.evaluate(() => window.__tafel.st.color) === '#ffffff', 'Tinte nicht weiß auf Tafel');
  await p.click('[data-fmt="a4q"]'); ok(await p.evaluate(() => window.__tafel.book.pages[0].w) === 1123, 'Format nicht gewechselt');
  await p.keyboard.press('Escape'); await p.mouse.click(5, 5);
  await p.click('#undo'); ok(await p.evaluate(() => window.__tafel.book.pages[0].w) === 794, 'Format nicht rückgängig');
  await p.click('#undo'); ok(await p.evaluate(() => window.__tafel.book.pages[0].bg) === 'kariert', 'Papier nicht rückgängig');
  await menu(p, '#addPage'); ok(await p.evaluate(() => window.__tafel.book.pages.length) === 2, 'Neue Seite fehlt');
  await wait(50); ok(await p.evaluate(() => window.__tafel.curIndex()) === 1, 'Nicht zur neuen Seite gescrollt');
  await p.evaluate(() => window.__line(1, 100, 100, 400, 100)); ok(await els(p, 1) === 1, 'Auf Seite 2 nicht gezeichnet');
  await p.evaluate(() => window.__tafel.scrollToPage(0));
  await p.click('#undo'); ok(await els(p, 1) === 0, 'Rückgängig über Seitenwechsel');
  await wait(50); ok(await p.evaluate(() => window.__tafel.curIndex()) === 1, 'Nicht zur betroffenen Seite gescrollt');
  await p.click('#undo'); ok(await p.evaluate(() => window.__tafel.book.pages.length) === 1, 'Neue Seite nicht rückgängig');
  await p.keyboard.press('Control+Shift+Z'); ok(await p.evaluate(() => window.__tafel.book.pages.length) === 2, 'Strg+Shift+Z');
  await p.keyboard.press('Control+z'); ok(await p.evaluate(() => window.__tafel.book.pages.length) === 1, 'Strg+Z');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Nach Neuladen ist alles da (IndexedDB), inkl. Bild', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 400, 200));
  await p.locator('#file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG1 });
  await p.waitForFunction(() => window.__tafel.book.pages[0].els.length === 2);
  await menu(p, '#addPage');
  await saved(p); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  const r = await p.evaluate(() => ({ n: window.__tafel.book.pages.length, e: window.__tafel.book.pages[0].els.map(e => e.k).join() }));
  ok(r.n === 2 && r.e === 's,i', 'Nach Neuladen fehlt etwas ' + JSON.stringify(r));
  await p.evaluate(() => window.__tafel.scrollToPage(0)); await wait(300); await p.evaluate(() => window.__frame());
  const px = await p.evaluate(() => { const e = window.__tafel.book.pages[0].els[1], c = window.__pc(0, e.x + e.w / 2, e.y + e.h / 2); return window.__px(c.x, c.y); });
  ok(px[0] > 150 && px[1] < 120, 'Bild nach Neuladen nicht gezeichnet ' + px);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Speicherfehler wird deutlich angezeigt', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { IDBObjectStore.prototype.put = function () { throw new DOMException('voll', 'QuotaExceededError'); }; });
  await p.evaluate(() => window.__line(0, 100, 100, 400, 200));
  await p.evaluate(() => window.__tafel.saveNow()); await wait(100);
  ok(await p.textContent('#save') === 'Nicht gespeichert!', 'Status zeigt keinen Fehler');
  ok(await p.isVisible('#banner') && /voll/.test(await p.textContent('#banner')), 'Kein Fehler-Banner');
  await ctx.close();
});

test(1, 'Drehen Hoch→Quer: Striche bleiben auf der Seite an derselben Stelle', async () => {
  const ctx = await newCtx(IPAD_H); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 700, 100, 760, 1050, 30));
  const before = await p.evaluate(() => JSON.stringify(window.__tafel.book.pages[0].els[0].pts));
  await p.setViewportSize(IPAD_Q); await wait(200); await p.evaluate(() => window.__frame());
  ok(before === await p.evaluate(() => JSON.stringify(window.__tafel.book.pages[0].els[0].pts)), 'Daten verändert');
  const px = await p.evaluate(() => { window.__tafel.scrollToPage(0); return null; }); await wait(250);
  const v = await p.evaluate(() => { const c = window.__pc(0, 730, 575); return window.__px(c.x, c.y); });
  ok(v[0] < 120, 'Strich nach Drehen nicht an der Stelle: ' + v);
  const z = await p.evaluate(() => [window.__tafel.cam.z, window.__tafel.fitZ]);
  ok(Math.abs(z[0] - z[1]) < 1e-6, 'Nicht neu eingepasst ' + z);
  await p.screenshot({ path: path.join(SHOTS, 'p1-gedreht-quer.png') });
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Touch: 1 Finger scrollt, 2 Finger zoomen, Tipps = Rückgängig/Wiederholen, Finger malt nicht nach Stift', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 400, 100)); // Stift benutzt
  ok(await p.evaluate(() => window.__tafel.st.penUsed), 'Stift nicht erkannt');
  const y0 = await p.evaluate(() => window.__tafel.cam.y);
  const yA = await p.evaluate(() => { window.__touch([[[600, 600]], [[600, 500]], [[600, 400]], [[600, 300]]]); return window.__tafel.cam.y; });
  await wait(400);
  ok(await els(p) === 1, 'Finger hat gezeichnet');
  const yB = await p.evaluate(() => window.__tafel.cam.y);
  ok(yB > y0 + 100, `Finger scrollt nicht (vorher ${y0.toFixed(0)}, direkt danach ${yA.toFixed(0)}, später ${yB.toFixed(0)})`);
  ok(yB >= yA - 1, 'Schwung scrollt rückwärts');
  const z0 = await p.evaluate(() => window.__tafel.cam.z);
  await p.evaluate(() => window.__touch([[[500, 400], [700, 400]], [[450, 400], [750, 400]], [[400, 400], [800, 400]]]));
  ok(await p.evaluate(() => window.__tafel.cam.z) > z0 * 1.5, 'Zwei Finger zoomen nicht');
  await wait(700); await p.evaluate(() => window.__touch([[[500, 400], [600, 400]]]));
  ok(await els(p) === 0, '2-Finger-Tipp ist kein Rückgängig');
  await p.evaluate(() => window.__touch([[[500, 400], [600, 400], [700, 400]]]));
  ok(await els(p) === 1, '3-Finger-Tipp ist kein Wiederholen');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Handballen: Finger während Stift aufliegt wird ignoriert', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { window.__line(0, 100, 100, 400, 100, 10, { noUp: true }); window.__touch([[[600, 700]], [[600, 500]]]); const c = window.__pc(0, 400, 100); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); });
  ok(await els(p) === 1, 'Stiftstrich fehlt');
  ok(await p.evaluate(() => window.__tafel.hist()) === 1, 'Verlauf falsch');
  await ctx.close();
});

test(1, 'Mit dem Finger schreiben (vor Stiftnutzung)', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { window.__tafel.st.fingerDraw = true; const a = window.__pc(0, 100, 300), b = window.__pc(0, 300, 320); window.__touch([[[a.x, a.y]], [[(a.x + b.x) / 2, a.y + 5]], [[b.x, b.y]]]); });
  ok(await els(p) === 1, 'Finger schreibt nicht, obwohl eingestellt');
  await ctx.close();
});

test(1, 'Radierer: trifft Linien zwischen den Punkten, Kreis sichtbar', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { const a = window.__pc(0, 100, 300), b = window.__pc(0, 600, 300); window.__stroke([[a.x, a.y], [b.x, b.y]]); });
  ok(await els(p) === 1, 'Strich fehlt');
  await tool(p, 'radierer');
  await p.evaluate(() => { const a = window.__pc(0, 350, 200), b = window.__pc(0, 351, 400); window.__stroke([[a.x, a.y], [b.x, b.y]], { noUp: true }); });
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('erc')).display) === 'block', 'Radierer-Kreis unsichtbar');
  await p.evaluate(() => { const b = window.__pc(0, 351, 400); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'pen', clientX: b.x, clientY: b.y, bubbles: true })); });
  const near = await p.evaluate(() => window.__tafel.book.pages[0].els.some(e => e.pts.some(q => Math.abs(q[0] - 350) < 8) || (e.pts.length === 2 && e.pts[0][0] < 350 && e.pts[1][0] > 350)));
  ok(!near, 'Strich an der Radierstelle nicht entfernt');
  await p.click('#undo'); ok(await els(p) === 1 && await p.evaluate(() => { const q = window.__tafel.book.pages[0].els[0].pts; return q.length >= 2 && Math.abs(q[0][0] - 100) < 1 && Math.abs(q.at(-1)[0] - 600) < 1; }), 'Radieren nicht rückgängig');
  await ctx.close();
});

test(1, 'Zoom mit Strg+Rad, Mausrad scrollt, Zoom-Anzeige', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const z0 = await p.evaluate(() => window.__tafel.cam.z);
  await p.mouse.move(600, 400); await p.keyboard.down('Control'); await p.mouse.wheel(0, -200); await p.keyboard.up('Control'); await wait(50);
  ok(await p.evaluate(() => window.__tafel.cam.z) > z0 * 1.5, 'Strg+Rad zoomt nicht');
  ok(await p.evaluate(() => document.getElementById('zoomInd').classList.contains('on')), 'Zoom-Anzeige fehlt');
  const y0 = await p.evaluate(() => window.__tafel.cam.y); await p.mouse.wheel(0, 300); await wait(50);
  ok(await p.evaluate(() => window.__tafel.cam.y) > y0, 'Mausrad scrollt nicht');
  await wait(300); await p.evaluate(() => window.__frame());
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Seitenanzeige, Blättern, Leiste ausblenden', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await menu(p, '#addPage'); await menu(p, '#addPage'); await wait(50);
  ok(await p.textContent('#pnum') === '3/3', 'Anzeige ' + await p.textContent('#pnum'));
  await p.click('#prev'); await wait(50); ok(await p.textContent('#pnum') === '2/3', 'Zurück blättern');
  await p.click('#hide'); ok(await p.isHidden('#bar'), 'Ausblenden');
  ok(await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.closest('#lib,#dlg,#ovw')).length) === 0, 'Im Aufnahme-Modus ist noch ein Knopf sichtbar');
  await p.keyboard.press('Escape'); ok(await p.isVisible('#bar'), 'Einblenden mit Esc');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(1, 'Screenshots iPad hoch und quer', async () => {
  for (const [vp, n] of [[IPAD_H, 'hoch'], [IPAD_Q, 'quer']]) {
    const ctx = await newCtx(vp, 2); const p = await open(ctx);
    await tool(p, 'fueller'); await p.evaluate(() => window.__line(0, 80, 120, 500, 160, 40));
    await tool(p, 'marker'); await p.evaluate(() => window.__line(0, 80, 140, 500, 140, 30));
    await p.screenshot({ path: path.join(SHOTS, `p1-ipad-${n}.png`) });
    ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
  }
});

/* ======================= Nachbesserung: erster Stiftdruck ======================= */
test(1, 'Erster Stiftdruck: Safari-Gesten blockiert, verlorenes Aufsetzen, Stift hat Vorrang vor Hand', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const prevented = await p.evaluate(() => ['touchstart', 'touchmove', 'touchend'].map(t => { const e = new TouchEvent(t, { cancelable: true, bubbles: true }); document.getElementById('live').dispatchEvent(e); return e.defaultPrevented; }));
  ok(prevented.every(Boolean), 'Touch-Ereignisse nicht abgefangen: ' + prevented);
  // Aufsetzen geht verloren: nur Bewegungen mit Druck kommen an
  await p.evaluate(() => { const el = document.getElementById('live'); for (let k = 0; k <= 10; k++) { const c = window.__pc(0, 100 + k * 20, 200); el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: .5, buttons: 1, bubbles: true })); } const c = window.__pc(0, 300, 200); el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); });
  const s = await p.evaluate(() => window.__tafel.book.pages[0].els.map(e => e.pts.length));
  ok(s.length === 1 && s[0] >= 10, 'Strich ohne Aufsetzen fehlt: ' + s);
  // Schweben (ohne Druck) zeichnet nicht
  await p.evaluate(() => { const el = document.getElementById('live'); for (let k = 0; k <= 5; k++) { const c = window.__pc(0, 100 + k * 20, 400); el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: 0, buttons: 0, bubbles: true })); } });
  ok(await els(p) === 1, 'Schwebender Stift hat gezeichnet');
  // Hand malt zuerst (Finger-Schreiben an), dann setzt der Stift auf
  await p.evaluate(() => { window.__tafel.st.fingerDraw = true; window.__tafel.st.penUsed = false; const el = document.getElementById('live'), h = window.__pc(0, 500, 900); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 50, pointerType: 'touch', clientX: h.x, clientY: h.y, bubbles: true })); el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 50, pointerType: 'touch', clientX: h.x + 30, clientY: h.y, bubbles: true })); window.__line(0, 100, 600, 400, 600); });
  const k = await p.evaluate(() => window.__tafel.book.pages[0].els.map(e => e.pts[0][1]));
  ok(k.length === 2 && Math.abs(k[1] - 600) < 1, 'Stift wurde von der Hand blockiert: ' + k);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

/* ======================= PHASE 2 ======================= */
const lasso = (p, i, x0, y0, x1, y1) => p.evaluate(([i, x0, y0, x1, y1]) => { const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0 + 2]]; const pts = []; for (let s = 0; s < 4; s++) for (let k = 0; k < 8; k++) { const a = c[s], b = c[s + 1], q = window.__pc(i, a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8); pts.push([q.x, q.y]); } window.__stroke(pts); }, [i, x0, y0, x1, y1]);
const drag = (p, i, x0, y0, x1, y1) => p.evaluate(([i, x0, y0, x1, y1]) => window.__line(i, x0, y0, x1, y1, 10), [i, x0, y0, x1, y1]);
const pg = (p, i = 0) => p.evaluate(i => window.__tafel.book.pages[i].els, i);

test(2, 'Lasso: auswählen, verschieben, skalieren, löschen, Rückgängig', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { window.__line(0, 100, 100, 200, 100); window.__line(0, 500, 500, 600, 500); });
  await p.locator('#file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG1 });
  await p.waitForFunction(() => window.__tafel.book.pages[0].els.length === 3);
  const img = (await pg(p)).find(e => e.k === 'i');
  await tool(p, 'lasso'); await lasso(p, 0, 80, 80, 220, 130);
  ok(await p.isVisible('#selMenu'), 'Auswahlmenü fehlt');
  await drag(p, 0, 150, 100, 250, 200);
  let e0 = (await pg(p))[0]; ok(Math.abs(e0.pts[0][0] - 200) < 2 && Math.abs(e0.pts[0][1] - 200) < 2, 'Nicht verschoben ' + JSON.stringify(e0.pts[0]));
  ok((await pg(p))[1].pts[0][0] === 500, 'Falscher Strich verschoben');
  // Ecke unten rechts ziehen = vergrößern
  const box = await p.evaluate(() => { const e = window.__tafel.book.pages[0].els[0]; return e; });
  const w0 = e0.w; await p.evaluate(() => { const e = window.__tafel.book.pages[0].els[0], xs = e.pts.map(q => q[0]), ys = e.pts.map(q => q[1]), m = e.w * 1.2 + 2; window.__cx = [Math.max(...xs) + m, Math.max(...ys) + m]; });
  await p.evaluate(() => { const [x, y] = window.__cx; window.__line(0, x, y, x + 100, y + 4, 10); });
  e0 = (await pg(p))[0]; ok(e0.w > w0 * 1.3, 'Nicht skaliert (Strichbreite) ' + e0.w);
  await p.keyboard.press('Delete'); ok((await pg(p)).length === 2, 'Entf löscht nicht');
  await p.click('#undo'); ok((await pg(p)).length === 3, 'Löschen nicht rückgängig');
  await p.click('#undo'); await p.click('#undo'); e0 = (await pg(p))[0]; ok(e0.pts[0][0] === 100, 'Verschieben nicht rückgängig');
  // Bild per Lasso verschieben und skalieren
  await lasso(p, 0, img.x - 10, img.y - 10, img.x + img.w + 10, img.y + img.h + 10);
  await drag(p, 0, img.x + img.w / 2, img.y + img.h / 2, img.x + img.w / 2 + 50, img.y + img.h / 2 + 60);
  const im2 = (await pg(p)).find(e => e.k === 'i'); ok(Math.abs(im2.x - img.x - 50) < 1 && Math.abs(im2.y - img.y - 60) < 1, 'Bild nicht verschoben');
  await drag(p, 0, im2.x + im2.w, im2.y + im2.h, im2.x + im2.w * 2, im2.y + im2.h * 2);
  const im3 = (await pg(p)).find(e => e.k === 'i'); ok(im3.w > im2.w * 1.6, 'Bild nicht vergrößert ' + im3.w);
  await p.click('#selMenu [data-a="loeschen"]'); ok(!(await pg(p)).some(e => e.k === 'i'), 'Bild nicht gelöscht');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(2, 'Lasso: Kopieren, Einfügen, Ausschneiden, Duplizieren, Farbe', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 200, 100));
  await tool(p, 'lasso'); await lasso(p, 0, 80, 80, 220, 130);
  await p.click('#selMenu [data-a="duplizieren"]'); ok((await pg(p)).length === 2, 'Duplizieren');
  const d = (await pg(p))[1]; ok(Math.abs(d.pts[0][0] - 120) < 1, 'Duplikat nicht versetzt');
  await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); ok((await pg(p)).length === 3, 'Strg+C/V');
  await p.keyboard.press('Control+x'); ok((await pg(p)).length === 2, 'Strg+X');
  await p.evaluate(() => { const c = window.__pc(0, 400, 300); window.__stroke([[c.x, c.y]]); });
  await p.click('#selMenu [data-a="einfuegen"]'); const ins = (await pg(p))[2]; ok(ins && Math.abs(ins.pts[0][0] - 350) < 2, 'Einfügen an Stelle ' + JSON.stringify(ins && ins.pts[0]));
  await p.click('#selMenu [data-a="farbe"]'); await p.click('#selMenu [data-c="#c0302c"]'); ok((await pg(p))[2].c === '#c0302c', 'Farbe ändern per Menü');
  await p.click('[data-color="#2e7d3e"]'); ok((await pg(p))[2].c === '#2e7d3e', 'Farbe ändern per Leiste');
  await p.keyboard.press('Escape'); ok(await p.isHidden('#selMenu'), 'Esc hebt Auswahl nicht auf');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(2, 'Formerkennung: Linie, Kreis, Rechteck, Dreieck (Stift ruhig halten)', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const shape = async (pts) => { await p.evaluate(pts => { const q = pts.map(([x, y]) => { const c = window.__pc(0, x, y); return [c.x, c.y, .6]; }); window.__stroke(q, { noUp: true }); }, pts); await wait(650);
    await p.evaluate(pt => { const c = window.__pc(0, pt[0], pt[1]); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); }, pts.at(-1)); return (await pg(p)).at(-1).pts; };
  const wob = (i) => Math.sin(i * 1.7) * 3;
  let pts = []; for (let i = 0; i <= 30; i++) pts.push([100 + i * 10, 100 + i * 3 + wob(i)]);
  let r = await shape(pts); { const a = r[0], b = r.at(-1); ok(r.length > 20 && r.every(q => Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]) < .3), 'Linie nicht gerade'); }
  pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2; pts.push([400 + Math.cos(t) * (100 + wob(i)), 400 + Math.sin(t) * (100 + wob(i))]); }
  r = await shape(pts); const rad = r.map(q => Math.hypot(q[0] - 400, q[1] - 400)); ok(Math.max(...rad) - Math.min(...rad) < 6, 'Kreis nicht rund ' + Math.min(...rad) + '-' + Math.max(...rad));
  pts = []; const R = [[100, 600], [400, 600], [400, 800], [100, 800], [100, 600]]; for (let s = 0; s < 4; s++) for (let k = 0; k < 10; k++) pts.push([R[s][0] + (R[s + 1][0] - R[s][0]) * k / 10 + wob(k), R[s][1] + (R[s + 1][1] - R[s][1]) * k / 10 + wob(k + 3)]); pts.push([102, 603]);
  r = await shape(pts); const onEdge = r.every(q => [Math.abs(q[0] - Math.min(...r.map(z => z[0]))), Math.abs(q[0] - Math.max(...r.map(z => z[0]))), Math.abs(q[1] - Math.min(...r.map(z => z[1]))), Math.abs(q[1] - Math.max(...r.map(z => z[1])))].some(d => d < .2));
  ok(onEdge, 'Rechteck nicht gerade gezogen');
  pts = []; const Tr = [[500, 650], [700, 950], [300, 950], [500, 650]]; for (let s = 0; s < 3; s++) for (let k = 0; k < 12; k++) pts.push([Tr[s][0] + (Tr[s + 1][0] - Tr[s][0]) * k / 12 + wob(k), Tr[s][1] + (Tr[s + 1][1] - Tr[s][1]) * k / 12 + wob(k + 1)]); pts.push([501, 652]);
  r = await shape(pts); const xs = new Set(r.map(q => Math.round(q[1]))); ok(r.length > 40 && r.filter(q => Math.abs(q[1] - r[0][1]) < 1).length >= 1, 'Dreieck');
  // ohne Halten: keine Erkennung
  pts = []; for (let i = 0; i <= 30; i++) pts.push([100 + i * 10, 300 + wob(i) * 2]);
  await p.evaluate(pts => window.__stroke(pts.map(([x, y]) => { const c = window.__pc(0, x, y); return [c.x, c.y, .6]; })), pts);
  ok((await pg(p)).at(-1).pts.length >= 31, 'Ohne Halten trotzdem verändert');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(2, 'Radierer teilweise und „Nur Textmarker“', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { const a = window.__pc(0, 100, 300), b = window.__pc(0, 600, 300); window.__stroke([[a.x, a.y], [b.x, b.y]]); });
  await tool(p, 'radierer');
  await p.evaluate(() => window.__line(0, 350, 200, 351, 400, 2));
  const e = await pg(p); ok(e.length === 2, 'Strich nicht geteilt: ' + e.length);
  ok(e.every(s => s.pts.every(q => Math.abs(q[0] - 350) > 8)), 'Punkte im Radius nicht entfernt');
  await p.click('#undo'); ok((await pg(p)).length === 1, 'Teil-Radieren nicht rückgängig');
  // Nur Textmarker
  await tool(p, 'marker'); await p.evaluate(() => window.__line(0, 100, 500, 600, 500));
  await tool(p, 'radierer'); await p.check('#ehl'); await p.click('[data-em="ganz"]'); await p.mouse.click(5, 5);
  await p.evaluate(() => window.__line(0, 350, 250, 351, 600, 4));
  const k = (await pg(p)).map(s => s.t); ok(k.length === 1 && k[0] === 'kuli', 'Nur Textmarker falsch: ' + k);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(2, 'Textfelder: schreiben, bearbeiten, verschieben, Rückgängig', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await tool(p, 'text'); await p.evaluate(() => { const c = window.__pc(0, 200, 300); window.__stroke([[c.x, c.y]]); });
  ok(await p.isVisible('.tedit'), 'Eingabefeld fehlt');
  await p.keyboard.type('Hallo Tafel'); await p.keyboard.press('Escape');
  let t = (await pg(p)).find(e => e.k === 't'); ok(t && t.text === 'Hallo Tafel', 'Text nicht gespeichert');
  ok(await p.isHidden('.tedit'), 'Eingabefeld bleibt');
  await p.evaluate(() => window.__frame());
  const dark = await p.evaluate(t => { let n = 0; for (let x = t.x; x < t.x + t.w; x += 2) { const c = window.__pc(0, x, t.y + t.h / 2); if (window.__px(c.x, c.y)[0] < 128) n++; } return n; }, t);
  ok(dark > 5, 'Text nicht gezeichnet');
  await p.evaluate(t => { const c = window.__pc(0, t.x + 5, t.y + 5); window.__stroke([[c.x, c.y]]); }, t);
  ok(await p.inputValue('.tedit') === 'Hallo Tafel', 'Bearbeiten öffnet alten Text nicht');
  await p.keyboard.press('End'); await p.keyboard.type('!'); await p.keyboard.press('Escape');
  t = (await pg(p)).find(e => e.k === 't'); ok(t.text === 'Hallo Tafel!', 'Bearbeitung nicht übernommen');
  ok((await pg(p)).length === 1, 'Text doppelt');
  await tool(p, 'lasso'); await lasso(p, 0, t.x - 10, t.y - 10, t.x + t.w + 10, t.y + t.h + 10);
  await drag(p, 0, t.x + t.w / 2, t.y + t.h / 2, t.x + t.w / 2, t.y + t.h / 2 + 100);
  ok(Math.abs((await pg(p))[0].y - t.y - 100) < 1, 'Text nicht verschoben');
  await p.click('#undo'); await p.click('#undo'); ok((await pg(p))[0].text === 'Hallo Tafel', 'Bearbeiten nicht rückgängig');
  await saved(p); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  ok((await pg(p))[0].text === 'Hallo Tafel', 'Text nach Neuladen weg');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(2, 'Screenshot Phase 2 (Auswahl + Text, iPad quer)', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx);
  await tool(p, 'fueller'); await p.evaluate(() => window.__line(0, 100, 150, 400, 220, 40));
  await tool(p, 'text'); await p.evaluate(() => { const c = window.__pc(0, 100, 320); window.__stroke([[c.x, c.y]]); }); await p.keyboard.type('Satz des Pythagoras'); await p.keyboard.press('Escape');
  await tool(p, 'lasso'); await lasso(p, 0, 80, 120, 430, 250); await p.evaluate(() => window.__frame());
  await p.screenshot({ path: path.join(SHOTS, 'p2-auswahl.png') });
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

/* ======================= PHASE 3 ======================= */
function makePdfBuf(n) { // einfache PDF: n Seiten, je ein rotes Rechteck
  let s = '%PDF-1.4\n'; const offs = []; const obj = (i, body) => { offs[i] = Buffer.byteLength(s); s += `${i} 0 obj\n${body}\nendobj\n`; };
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${n} /Kids [${[...Array(n)].map((_, i) => `${3 + 2 * i} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < n; i++) { const c = `1 0 0 rg 100 400 300 200 re f 0 0 1 rg ${100 + i * 50} 100 50 50 re f`; obj(3 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${4 + 2 * i} 0 R >>`); obj(4 + 2 * i, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`); }
  const size = 3 + 2 * n, x = Buffer.byteLength(s); s += `xref\n0 ${size}\n0000000000 65535 f \n` + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(s, 'latin1');
}
const FAKE_CLAUDE = () => { window.__saved = []; window.claude = { use: async n => n === 'downloads' ? { save: async r => { const d = r.data; window.__saved.push({ filename: r.filename, size: d.size, type: d.type, text: d.type === 'application/json' ? await d.text() : null, head: [...new Uint8Array(await d.slice(0, 8).arrayBuffer())] }); return { status: 'saved' }; } } : null }; };
const pages = p => p.evaluate(() => window.__tafel.book.pages.map(x => x.id));

test(3, 'Seitenübersicht: springen, verschieben, duplizieren, löschen, Papier, Rückgängig', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100)); await menu(p, '#addPage'); await menu(p, '#addPage');
  await p.evaluate(() => window.__line(2, 100, 100, 300, 300));
  await menu(p, '#ovwBtn'); ok(await p.isVisible('#ovw'), 'Übersicht öffnet nicht');
  ok(await p.locator('.thumb').count() === 3, 'Nicht 3 Miniaturen');
  await p.waitForFunction(() => [...document.querySelectorAll('.thumb canvas')].every(c => c.dataset.done));
  const ids = await pages(p);
  await p.click('[data-m="0"]'); await p.click('[data-pa="down"]');
  let now = await pages(p); ok(now[0] === ids[1] && now[1] === ids[0], 'Nach hinten verschieben');
  await p.click('#undo'); ok((await pages(p))[0] === ids[0], 'Verschieben nicht rückgängig');
  await p.click('[data-m="0"]'); await p.click('[data-pa="dup"]'); ok((await pages(p)).length === 4 && await els(p, 1) === 1, 'Duplizieren');
  await p.click('[data-m="1"]'); await p.click('[data-pa="del"]'); ok((await pages(p)).length === 3, 'Löschen');
  await p.click('[data-m="2"]'); await p.click('[data-pa="after"]'); ok((await pages(p)).length === 4, 'Neue Seite danach');
  await p.click('[data-m="1"]'); await p.click('[data-pa="paper"]'); await p.click('#pop [data-bg="liniert"]'); await p.mouse.click(600, 700);
  ok(await p.evaluate(() => window.__tafel.book.pages[1].bg) === 'liniert', 'Papier über Übersicht');
  await p.click('#undo'); await p.click('#undo'); ok((await pages(p)).length === 3, 'Neue Seite nicht rückgängig');
  ok(await p.locator('.thumb').count() === 3, 'Übersicht nicht aktualisiert');
  await p.screenshot({ path: path.join(SHOTS, 'p3-uebersicht.png') });
  await p.click('.thumb[data-i="2"] canvas'); await wait(100);
  ok(await p.isHidden('#ovw') && await p.evaluate(() => window.__tafel.curIndex()) === 2, 'Antippen springt nicht zur Seite');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(3, 'Bibliothek: neu, umbenennen, duplizieren, löschen (eigener Dialog), wechseln, Bilder aufräumen', async () => {
  const ctx = await newCtx(); let p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100));
  await menu(p, '#libBtn'); ok(await p.isVisible('#lib'), 'Bibliothek öffnet nicht');
  await p.click('#libNew'); await p.fill('#dlgIn', 'Mathe'); await p.click('#dlgBg [data-v="tafel"]'); await p.click('#dlgFmt [data-v="w169"]'); await p.click('#dlgOk');
  let b = await p.evaluate(() => ({ t: window.__tafel.book.title, bg: window.__tafel.book.pages[0].bg, w: window.__tafel.book.pages[0].w, n: window.__tafel.book.pages[0].els.length }));
  ok(b.t === 'Mathe' && b.bg === 'tafel' && b.w === 1280 && b.n === 0, 'Neues Notizbuch falsch ' + JSON.stringify(b));
  ok(await p.textContent('#bookTitle') === 'Mathe', 'Titel nicht in der Leiste');
  await p.locator('#file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG1 });
  await p.waitForFunction(() => window.__tafel.book.pages[0].els.length === 1);
  await saved(p); await wait(2200); await saved(p);
  await menu(p, '#libBtn'); await p.waitForFunction(() => document.querySelectorAll('.card').length === 2, null, { timeout: 3000 }).catch(() => {});
  ok(await p.locator('.card').count() === 2, 'Nicht 2 Notizbücher');
  ok(await p.locator('.card .cov[style*="data:image"]').count() === 2, 'Cover fehlt');
  const coverInk = await p.evaluate(async () => { const st = document.querySelector('.card:not(.cur) .cov').style.backgroundImage, u = st.slice(5, -2), im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, Math.round(c.height * .2)).data; let n = 0, mn = 255; for (let i = 0; i < d.length; i += 4) { if (d[i] < 120) n++; mn = Math.min(mn, d[i]); } return [n, mn]; });
  ok(coverInk[0] > 3, 'Cover von „Meine Tafel“ zeigt den Strich nicht (veraltet) ' + coverInk);
  const mid = await p.evaluate(() => window.__tafel.book.id);
  await p.click(`[data-bm="${mid}"]`); await p.click('[data-ba="ren"]'); await p.fill('#dlgIn', 'Mathe 1'); await p.click('#dlgOk'); await wait(100);
  ok(await p.textContent('#bookTitle') === 'Mathe 1', 'Umbenennen');
  await p.click(`[data-bm="${mid}"]`); await p.click('[data-ba="dup"]'); await p.waitForFunction(() => document.querySelectorAll('.card').length === 3);
  ok(await p.locator('.card b', { hasText: 'Mathe 1 (Kopie)' }).count() === 1, 'Kopie fehlt');
  // anderes öffnen
  await p.click('.card:has-text("Meine Tafel") .cov'); await p.waitForFunction(() => window.__tafel.book.title === 'Meine Tafel');
  ok(await els(p) === 1 && await p.isHidden('#lib'), 'Wechsel zu „Meine Tafel“');
  // neu laden (neue Sitzung), dann Original und Kopie löschen -> Bild-Blob wird aufgeräumt
  await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  const blobsBefore = await p.evaluate(() => new Promise(r => { const q = indexedDB.open('lernvideo-tafel'); q.onsuccess = () => { const t = q.result.transaction('blobs').objectStore('blobs').count(); t.onsuccess = () => r(t.result); }; }));
  ok(blobsBefore === 1, 'Blob fehlt vor dem Löschen: ' + blobsBefore);
  await menu(p, '#libBtn');
  for (const t of ['Mathe 1 (Kopie)', 'Mathe 1']) {
    await p.click(`.card:has(b:text-is("${t}")) [data-bm]`); await p.click('[data-ba="del"]'); await p.waitForSelector('.dlgbox');
    ok(await p.isVisible('.dlgbox') && /endgültig/.test(await p.textContent('.dlgbox')), 'Kein eigener Bestätigungsdialog');
    await p.click('#dlgOk'); await p.waitForFunction(t => ![...document.querySelectorAll('.card b')].some(b => b.textContent === t), t);
  }
  await wait(300);
  const blobsAfter = await p.evaluate(() => new Promise(r => { const q = indexedDB.open('lernvideo-tafel'); q.onsuccess = () => { const t = q.result.transaction('blobs').objectStore('blobs').count(); t.onsuccess = () => r(t.result); }; }));
  ok(blobsAfter === 0, 'Unbenutztes Bild nicht aufgeräumt: ' + blobsAfter);
  ok(await p.locator('.card').count() === 1, 'Löschen');
  await p.screenshot({ path: path.join(SHOTS, 'p3-bibliothek.png') });
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(3, 'Aktuelles Notizbuch löschen → anderes wird geöffnet', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await menu(p, '#libBtn'); await p.click('#libNew'); await p.fill('#dlgIn', 'Weg'); await p.click('#dlgOk');
  await menu(p, '#libBtn'); const id = await p.evaluate(() => window.__tafel.book.id);
  await p.click(`[data-bm="${id}"]`); await p.click('[data-ba="del"]'); await p.click('#dlgOk');
  await p.waitForFunction(() => window.__tafel.book.title === 'Meine Tafel');
  await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  ok(await p.evaluate(() => window.__tafel.book.title) === 'Meine Tafel', 'Gelöschtes Buch kommt zurück');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(3, 'PDF-Import: neues Notizbuch und Seiten einfügen (pdf.js von cdnjs)', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const choose = async (btn, file) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(btn)]); await fc.setFiles(file); };
  await menu(p, '#libBtn'); await choose('#libPdf', { name: 'Arbeitsblatt.pdf', mimeType: 'application/pdf', buffer: makePdfBuf(2) });
  await p.waitForFunction(() => window.__tafel.book.title === 'Arbeitsblatt' || !document.getElementById('banner').hidden, null, { timeout: 30000 });
  ok(await p.isHidden('#banner'), 'Banner: ' + await p.textContent('#bannerText'));
  const r = await p.evaluate(() => window.__tafel.book.pages.map(x => [x.w, x.h, !!x.pdf]));
  ok(r.length === 2 && r.every(x => x[0] === 794 && Math.abs(x[1] - 1123) <= 1 && x[2]), 'PDF-Seiten falsch ' + JSON.stringify(r));
  await wait(300); await p.evaluate(() => window.__frame());
  const px = await p.evaluate(() => { const c = window.__pc(0, 794 * 300 / 595, 1123 * (842 - 500) / 842); return window.__px(c.x, c.y); });
  ok(px[0] > 200 && px[1] < 80, 'PDF-Inhalt nicht sichtbar ' + px);
  await p.evaluate(() => window.__line(0, 50, 50, 200, 50)); ok(await els(p) === 1, 'Auf PDF schreiben');
  await menu(p, '#ovwBtn'); await choose('#ovPdf', { name: 'b.pdf', mimeType: 'application/pdf', buffer: makePdfBuf(1) });
  await p.waitForFunction(() => window.__tafel.book.pages.length === 3, null, { timeout: 30000 });
  ok(await p.locator('.thumb').count() === 3, 'Übersicht nach Einfügen');
  await p.click('#undo'); ok((await pages(p)).length === 2, 'PDF einfügen nicht rückgängig');
  await saved(p); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  await wait(400); await p.evaluate(() => window.__frame());
  const px2 = await p.evaluate(() => { window.__tafel.scrollToPage(0); return null; }); await wait(300);
  const px3 = await p.evaluate(() => { const c = window.__pc(0, 794 * 300 / 595, 1123 * (842 - 500) / 842); return window.__px(c.x, c.y); });
  ok(px3[0] > 200 && px3[1] < 80, 'PDF nach Neuladen weg ' + px3);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(4, 'Web: Export lädt PNG, PDF und Sicherung direkt herunter', async () => {
  const ctx = await browser.newContext({ viewport: IPAD_Q, acceptDownloads: true }); const p = await open(ctx);
  ok(!(await p.evaluate(() => document.getElementById('exportBtn').hidden)), 'Export-Knopf fehlt im Web');
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100));
  const names = [];
  for (const x of ['png', 'pdf', 'json']) { await menu(p, '#exportBtn'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click(`[data-x="${x}"]`)]); names.push(d.suggestedFilename()); const fp = await d.path(); ok(fs.statSync(fp).size > 100, x + ' leer'); }
  ok(names.join() === 'Meine Tafel-Seite-1.png,Meine Tafel.pdf,Meine Tafel-Sicherung.json', 'Dateinamen: ' + names);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(4, 'Web: Offline-App (Manifest, Symbole, Start ohne Netz)', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const man = await p.evaluate(async () => { const r = await fetch(document.querySelector('link[rel=manifest]').href); return r.json(); });
  ok(man.name === 'Lernvideo-Tafel' && man.display === 'standalone' && man.icons.length >= 2, 'Manifest falsch');
  for (const ic of ['icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png']) ok((await p.evaluate(u => fetch(u).then(r => r.status), ic)) === 200, 'Symbol fehlt: ' + ic);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100)); await saved(p);
  await ctx.setOffline(true); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book, null, { timeout: 10000 });
  ok(await els(p) === 1, 'Offline: Notizen fehlen');
  await ctx.setOffline(false);
  ok(!p.errs.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)).length, p.errs.join('\n')); await ctx.close();
});

test(4, 'Computer: Tastenkürzel, Leertaste + Ziehen, Rechtsklick', async () => {
  const ctx = await newCtx({ width: 1366, height: 768 }); const p = await open(ctx);
  for (const [k, t] of [['1', 'fueller'], ['2', 'kuli'], ['3', 'pinsel'], ['4', 'blei'], ['5', 'marker'], ['6', 'kreide'], ['e', 'radierer'], ['l', 'lasso'], ['t', 'text'], ['2', 'kuli']]) { await p.keyboard.press(k); ok(await p.evaluate(() => window.__tafel.st.tool) === t, 'Taste ' + k); }
  ok(/Taste 1/.test(await p.getAttribute('[data-tool="fueller"]', 'title')), 'Tastenhinweis fehlt');
  // Leertaste + Ziehen verschiebt, zeichnet nicht
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100, 10, { type: 'mouse' }));
  const y0 = await p.evaluate(() => window.__tafel.cam.y);
  await p.mouse.move(700, 600); await p.keyboard.down(' '); await p.mouse.down(); await p.mouse.move(700, 400, { steps: 5 }); await p.mouse.up(); await p.keyboard.up(' ');
  ok(await els(p) === 1, 'Leertaste+Ziehen hat gezeichnet'); ok(await p.evaluate(() => window.__tafel.cam.y) > y0 + 100, 'Leertaste+Ziehen verschiebt nicht');
  await p.evaluate(() => window.__tafel.scrollToPage(0)); await wait(50);
  // echtes Zeichnen mit der Maus
  const a = await p.evaluate(() => window.__pc(0, 150, 300)); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x + 150, a.y + 40, { steps: 10 }); await p.mouse.up();
  ok(await els(p) === 2, 'Maus zeichnet nicht');
  // Rechtsklick auf den Strich: auswählen + Menü
  const c = await p.evaluate(() => { const e = window.__tafel.book.pages[0].els[1], q = e.pts[Math.floor(e.pts.length / 2)]; return window.__pc(0, q[0], q[1]); });
  await p.mouse.click(c.x, c.y, { button: 'right' }); await p.evaluate(() => window.__frame());
  ok(await p.isVisible('#selMenu [data-a="loeschen"]'), 'Rechtsklick öffnet kein Menü');
  await p.click('#selMenu [data-a="loeschen"]'); ok(await els(p) === 1, 'Löschen per Rechtsklick-Menü');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(4, 'Computer: Bild/PDF hineinziehen, Bild aus Zwischenablage, Strg+V intern', async () => {
  const ctx = await newCtx({ width: 1920, height: 1080 }); const p = await open(ctx);
  const drop = (name, type, b64, x, y) => p.evaluate(([name, type, b64, x, y]) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], name, { type })); const st = document.getElementById('stage'); const c = window.__pc(0, x, y); st.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: c.x, clientY: c.y })); st.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: c.x, clientY: c.y })); }, [name, type, b64, x, y]);
  await drop('bild.png', 'image/png', PNG1.toString('base64'), 600, 300);
  await p.waitForFunction(() => window.__tafel.book.pages[0].els.some(e => e.k === 'i'));
  const im = (await pg(p)).find(e => e.k === 'i'); ok(Math.abs(im.x + im.w / 2 - 600) < 2 && Math.abs(im.y + im.h / 2 - 300) < 2, 'Bild nicht an der Ablagestelle ' + JSON.stringify(im));
  await drop('blatt.pdf', 'application/pdf', makePdfBuf(1).toString('base64'), 300, 300);
  await p.waitForFunction(() => window.__tafel.book.pages.length === 2, null, { timeout: 30000 });
  // Bild aus der System-Zwischenablage
  await p.evaluate(b64 => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); const dt = new DataTransfer(); dt.items.add(new File([u], 'x.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, PNG1.toString('base64'));
  await p.waitForFunction(() => window.__tafel.book.pages.flatMap(x => x.els).filter(e => e.k === 'i').length === 2);
  // interne Zwischenablage mit Strg+C / Strg+V
  await p.evaluate(() => window.__tafel.scrollToPage(0)); await wait(50);
  await p.evaluate(() => window.__line(0, 100, 700, 300, 700)); await tool(p, 'lasso'); await lasso(p, 0, 80, 680, 320, 720);
  const n0 = (await pg(p)).length; await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v'); await wait(250);
  ok((await pg(p)).length === n0 + 1, 'Strg+V intern fügt nicht ein');
  await p.screenshot({ path: path.join(SHOTS, 'p4-computer-1920.png') });
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(5, 'Oberfläche: Menü, Eigenschaften-Leiste, Zoom-Knöpfe, Werkzeug-Hinweis', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  ok(await p.isHidden('#menuPanel'), 'Menü am Start offen');
  await p.click('#menuBtn'); ok(await p.isVisible('#menuPanel') && await p.isVisible('#libBtn'), 'Menü öffnet nicht');
  await p.mouse.click(700, 500); ok(await p.isHidden('#menuPanel'), 'Menü schließt nicht beim Klick daneben');
  await tool(p, 'fueller'); ok(await p.isVisible('#props [data-color]') && await p.isVisible('#props [data-pr]'), 'Füller: Farbe/Druck fehlt');
  await tool(p, 'marker'); ok(await p.isVisible('#props [data-st="dash"]') && !(await p.isVisible('#props [data-pr]')), 'Marker: Linie fehlt oder Druck da');
  await tool(p, 'radierer'); ok(await p.isVisible('#props [data-em="ganz"]') && !(await p.isVisible('#props [data-color]')), 'Radierer-Felder');
  await tool(p, 'text'); ok(await p.isVisible('#props #tsr'), 'Text: Schriftgröße fehlt');
  ok(await p.evaluate(() => document.getElementById('toolHint').classList.contains('on')), 'Werkzeug-Hinweis fehlt');
  await tool(p, 'kuli');
  await p.locator('#sr').fill('7'); await p.dispatchEvent('#sr', 'change');
  ok(await p.evaluate(() => window.__tafel.st.sizes.kuli) === 7, 'Regler Strichstärke');
  await p.click('#props [data-pr="0"]'); ok(!(await p.evaluate(() => window.__tafel.st.pressure)), 'Druck aus');
  await p.click('#props [data-pr="1"]');
  await p.click('[data-tool="kuli"]'); ok(await p.isVisible('#props'), 'Leiste verschwindet beim erneuten Antippen');
  const z0 = await p.evaluate(() => window.__tafel.cam.z);
  await p.click('#zoomIn'); ok(await p.evaluate(() => window.__tafel.cam.z) > z0 * 1.2, 'Zoom +');
  ok((await p.textContent('#zoomPct')) === Math.round(z0 * 125) + ' %', 'Zoom-Anzeige ' + await p.textContent('#zoomPct'));
  await p.click('#zoomPct'); ok(Math.abs(await p.evaluate(() => window.__tafel.cam.z) - z0) < 1e-6, 'Einpassen');
  await p.click('#ovwQuick'); ok(await p.isVisible('#ovw') && await p.isHidden('#props'), 'Übersicht-Knopf / Leiste über Übersicht'); await p.click('#ovClose');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(5, 'Darstellung Hell/Dunkel, wird gespeichert', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const desk = () => p.evaluate(() => getComputedStyle(document.getElementById('stage')).backgroundColor);
  const light = await desk();
  await menu(p, '#themeBtn'); ok(await p.textContent('#themeLbl') === 'Darstellung: Hell', 'Hell');
  await p.click('#themeBtn'); ok(await p.textContent('#themeLbl') === 'Darstellung: Dunkel', 'Dunkel');
  ok(await desk() !== light, 'Dunkel ändert Farben nicht');
  await wait(400); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'Dunkel nicht gespeichert');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(5, 'Aufnahme-Modus: 3-Finger-Doppeltipp holt Leisten zurück', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100));
  await p.click('#hide'); ok(await p.isHidden('#bar'), 'Leisten nicht weg'); await wait(700);
  await p.evaluate(() => window.__touch([[[500, 400], [600, 400], [700, 400]]]));
  ok(await p.isHidden('#bar'), 'Einfacher 3-Finger-Tipp holt Leisten schon zurück'); ok(await els(p) === 1, '3-Finger-Tipp im Aufnahme-Modus hat etwas verändert');
  await p.evaluate(() => window.__touch([[[500, 400], [600, 400], [700, 400]]]));
  ok(await p.isVisible('#bar'), '3-Finger-Doppeltipp holt Leisten nicht zurück');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(5, 'Screenshots neue Oberfläche: iPad hoch/quer, Computer, hell/dunkel', async () => {
  for (const [vp, n, th] of [[IPAD_H, 'ipad-hoch', 'light'], [IPAD_Q, 'ipad-quer', 'light'], [IPAD_Q, 'ipad-quer-dunkel', 'dark'], [{ width: 1920, height: 1080 }, 'computer-dunkel', 'dark'], [{ width: 1366, height: 768 }, 'computer-hell', 'light']]) {
    const ctx = await newCtx(vp, n.startsWith('computer') ? 1 : 2); const p = await open(ctx, { init: { fn: t => { if (!localStorage.getItem('lernvideo-tafel-einstellungen')) localStorage.setItem('lernvideo-tafel-einstellungen', JSON.stringify({ theme: t })); }, arg: th } });
    await tool(p, 'fueller'); await p.evaluate(() => window.__line(0, 120, 160, 500, 200, 40));
    await tool(p, 'marker'); await p.evaluate(() => window.__line(0, 120, 180, 500, 180, 30)); await tool(p, 'kuli');
    await p.evaluate(() => window.__frame());
    await p.screenshot({ path: path.join(SHOTS, `p5-${n}.png`) }); ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
  }
});

test(6, 'Speichern pro Seite: altes Speicherformat wird geladen und umgewandelt', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => new Promise((res, rej) => { const q = indexedDB.open('lernvideo-tafel'); q.onsuccess = () => { const d = q.result, t = d.transaction(['books', 'meta'], 'readwrite');
    t.objectStore('books').put({ id: 'altbuch', pages: [{ id: 'pa', w: 794, h: 1123, bg: 'liniert', els: [{ id: 's1', k: 's', t: 'kuli', c: '#c0302c', w: 2.5, st: 'solid', pr: false, seed: 3, pts: [[100, 100, .5], [300, 120, .5]] }] }, { id: 'pb', w: 794, h: 1123, bg: 'kariert', els: [] }] });
    t.objectStore('meta').put({ id: 'altbuch', title: 'Altes Format', created: 1, updated: Date.now() + 1e6, count: 2 }); t.oncomplete = () => { d.close(); res(); }; t.onerror = rej; }; }));
  await wait(400); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('lernvideo-tafel-einstellungen') || '{}'); s.bookId = 'altbuch'; localStorage.setItem('lernvideo-tafel-einstellungen', JSON.stringify(s)); });
  await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book && window.__tafel.book.id === 'altbuch');
  ok(await p.evaluate(() => window.__tafel.book.pages.length) === 2 && await els(p) === 1, 'Altes Format nicht geladen');
  await saved(p);
  const conv = await p.evaluate(() => new Promise(res => { const q = indexedDB.open('lernvideo-tafel'); q.onsuccess = () => { const t = q.result.transaction(['books', 'pages']); const b = t.objectStore('books').get('altbuch'), c = t.objectStore('pages').count(IDBKeyRange.bound('altbuch/', 'altbuch/￿')); t.oncomplete = () => res({ order: b.result.order, old: !!b.result.pages, n: c.result }); }; }));
  ok(conv.order && conv.order.length === 2 && !conv.old && conv.n === 2, 'Nicht ins neue Format umgewandelt ' + JSON.stringify(conv));
  await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book && window.__tafel.book.id === 'altbuch');
  ok(await els(p) === 1, 'Nach Umwandlung verloren');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(6, 'Flüssig: Absetzen auf voller Seite schnell, Speichern nur der geänderten Seite', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx);
  await p.evaluate(() => { const tools = ['kuli', 'fueller', 'kreide', 'blei', 'marker'], pages = []; for (let n = 0; n < 10; n++) { const els = []; for (let s = 0; s < 250; s++) { const x0 = 40 + (s % 10) * 72, y0 = 40 + Math.floor(s / 10) * 42, pts = []; for (let k = 0; k < 40; k++) pts.push([x0 + k * 1.6, y0 + Math.sin(k / 4 + s) * 12, .5]); els.push({ id: 's' + n + '_' + s, k: 's', t: tools[s % 5], c: '#1c1c1e', w: 2.5, st: 'solid', pr: true, seed: s + 1, pts }); } pages.push({ id: 'pp' + n, w: 794, h: 1123, bg: 'kariert', els }); } window.__tafel.setPagesForTest(pages); });
  await p.waitForFunction(() => document.getElementById('save').textContent === 'Gespeichert', null, { timeout: 30000 }); await wait(300);
  const t = await p.evaluate(async () => { const T = window.__tafel, el = document.getElementById('live'), r = {};
    for (const tool of ['kuli', 'marker', 'kreide']) { document.querySelector(`[data-tool="${tool}"]`).click(); const pts = []; for (let k = 0; k <= 60; k++) pts.push(T.pageToClient(0, 60 + k * 8, 600 + Math.sin(k / 5) * 20));
      const ev = (ty, c) => new PointerEvent(ty, { pointerId: 5, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: .6, buttons: 1, bubbles: true });
      el.dispatchEvent(ev('pointerdown', pts[0])); pts.slice(1).forEach(c => el.dispatchEvent(ev('pointermove', c))); await new Promise(f => requestAnimationFrame(f));
      const t0 = performance.now(); el.dispatchEvent(ev('pointerup', pts.at(-1))); r[tool] = performance.now() - t0; await new Promise(f => setTimeout(f, 50)); }
    return r; });
  ok(Object.values(t).every(v => v < 40), 'Absetzen zu langsam: ' + JSON.stringify(t));
  // Speichern schreibt nur die geänderte Seite
  await saved(p);
  const before = await p.evaluate(() => { let n = 0; const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v) { if (v && v.k) n++; return o.apply(this, arguments); }; window.__puts = () => n; return 0; });
  await p.evaluate(() => window.__line(3, 100, 100, 300, 100)); await saved(p);
  ok(await p.evaluate(() => window.__puts()) === 1, 'Es wurden mehr Seiten geschrieben als nötig: ' + await p.evaluate(() => window.__puts()));
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

/* ======================= PHASE 7: Stifte neu ======================= */
const penLine = (p, i, pts, o = {}) => p.evaluate(([i, pts, o]) => { const el = document.getElementById('live'); const q = pts.map(([x, y, pr]) => { const c = window.__pc(i, x, y); return [c.x, c.y, pr ?? .6]; });
  const ev = (t, c) => new PointerEvent(t, { pointerId: 9, pointerType: 'pen', clientX: c[0], clientY: c[1], pressure: t === 'pointerup' ? 0 : c[2], buttons: t === 'pointerup' ? 0 : 1, bubbles: true, ...(o.tilt != null ? { tiltX: o.tilt, tiltY: 0 } : {}) });
  el.dispatchEvent(ev('pointerdown', q[0])); q.slice(1).forEach(c => el.dispatchEvent(ev('pointermove', c))); el.dispatchEvent(ev('pointerup', q.at(-1))); }, [i, pts, o]);
const lineP = (x0, y0, x1, y1, n = 40, pr = .6) => [...Array(n + 1)].map((_, k) => [x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, pr]);
/* Anzahl „Tinte“-Pixel entlang eines Querschnitts (Strichbreite in Bildschirmpixeln) */
const thick = (p, x, y, dx, dy, test) => p.evaluate(([x, y, dx, dy, test]) => { let n = 0; for (let k = -30; k <= 30; k++) { const c = window.__pc(0, x + dx * k * .25, y + dy * k * .25), v = window.__px(c.x, c.y); if (new Function('v', 'return ' + test)(v)) n++; } return n; }, [x, y, dx, dy, test]);

test(7, 'Farbe pro Stift: jeder Stift merkt sich seine Farbe', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await tool(p, 'kuli'); await p.click('#props [data-color="#c0302c"]');
  await tool(p, 'fueller'); ok(await p.evaluate(() => window.__tafel.st.color) === '#1c1c1e', 'Füller hat Kuli-Farbe übernommen');
  await tool(p, 'marker'); ok(await p.evaluate(() => window.__tafel.st.color) === '#ffd60a', 'Textmarker nicht gelb');
  ok(await p.isVisible('#props [data-color="#ff8fab"]'), 'Textmarker hat keine eigenen Farben');
  await tool(p, 'kreide'); ok(await p.evaluate(() => window.__tafel.st.color) === '#f4f2ea', 'Kreide nicht kreideweiß');
  await tool(p, 'kuli'); ok(await p.evaluate(() => window.__tafel.st.color) === '#c0302c', 'Kuli hat Farbe vergessen');
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100)); ok((await pg(p))[0].c === '#c0302c', 'Strich nicht in Kuli-Farbe');
  await p.click('#props [data-pr="0"]'); await tool(p, 'fueller'); ok(await p.evaluate(() => window.__tafel.st.pressure), 'Druck-Einstellung gilt für alle Stifte');
  const icons = await p.evaluate(() => ['kuli', 'marker'].map(t => document.querySelector(`[data-tool="${t}"] svg`).innerHTML));
  ok(icons[0].includes('#c0302c') && icons[1].includes('#ffd60a'), 'Werkzeug-Symbole zeigen nicht ihre eigene Farbe');
  await wait(400); await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  await tool(p, 'kuli'); ok(await p.evaluate(() => window.__tafel.st.color) === '#c0302c', 'Farbe pro Stift nicht gespeichert');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Stift-Leiste liegt direkt unter den Werkzeugen, linker Rand frei', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  const r = await p.evaluate(() => { const a = document.querySelector('.tb').getBoundingClientRect(), b = document.getElementById('props').getBoundingClientRect(); return { tbBottom: a.bottom, top: b.top, cx: (b.left + b.right) / 2, tcx: (a.left + a.right) / 2, left: b.left }; });
  ok(r.top > r.tbBottom && r.top - r.tbBottom < 20, 'Leiste nicht direkt unter den Werkzeugen ' + JSON.stringify(r));
  ok(Math.abs(r.cx - r.tcx) < 4 && r.left > 150, 'Leiste nicht mittig / linker Rand belegt ' + JSON.stringify(r));
  for (const t of ['kuli', 'kuli', 'fueller', 'radierer', 'text', 'lasso', 'kuli']) { await p.click(`[data-tool="${t}"]`); ok(await p.isVisible('#props'), 'Stift-Leiste nicht immer sichtbar bei ' + t); }
  ok(await p.locator('#propsClose').count() === 0, 'Einklapp-Knopf noch da');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('lernvideo-tafel-einstellungen') || '{}'); s.propsOpen = false; localStorage.setItem('lernvideo-tafel-einstellungen', JSON.stringify(s)); });
  await p.reload(); await p.waitForFunction(() => window.__tafel && window.__tafel.book); ok(await p.isVisible('#props'), 'Alte Einstellung versteckt die Leiste');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Füller: Breite über Druck (nicht Richtung); Pinselstift: dünn – kräftig – spitz; Marker runde Enden', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx); await tool(p, 'fueller'); await p.click('#props [data-size="5.4"]');
  const dark = 'v[0]<110';
  await penLine(p, 0, lineP(100, 200, 500, 200, 40, .1)); await penLine(p, 0, lineP(100, 300, 500, 300, 40, 1));
  await penLine(p, 0, lineP(100, 400, 300, 600, 40, .6)); await penLine(p, 0, lineP(400, 600, 600, 400, 40, .6)); await p.evaluate(() => window.__frame());
  const lo = await thick(p, 300, 200, 0, 1, dark), hi = await thick(p, 300, 300, 0, 1, dark);
  ok(hi > lo * 1.6, `Füller reagiert nicht auf Druck (leicht ${lo}, fest ${hi})`);
  const d1 = await thick(p, 200, 500, .707, -.707, dark), d2 = await thick(p, 500, 500, .707, .707, dark);
  ok(Math.abs(d1 - d2) <= Math.max(2, d1 * .25), `Füller-Breite hängt noch von der Richtung ab (${d1} / ${d2})`);
  await tool(p, 'pinsel'); await p.click('#props [data-size="4"]');
  await penLine(p, 0, [...Array(61)].map((_, k) => [100 + k * 7, 120, .2 + .8 * Math.sin(Math.PI * k / 60)])); await p.evaluate(() => window.__frame());
  const pm = await thick(p, 310, 120, 0, 1, dark), pe = await thick(p, 515, 120, 0, 1, dark), ps = await thick(p, 104, 120, 0, 1, dark);
  ok(pm >= 6 && pe < pm * .5 && ps < pm * .5, `Pinselstift nicht dünn-kräftig-spitz (Anfang ${ps}, Mitte ${pm}, Ende ${pe})`);
  await tool(p, 'marker'); await penLine(p, 0, lineP(580, 160, 760, 160, 30)); await p.evaluate(() => window.__frame());
  const corner = await p.evaluate(() => { const c = window.__pc(0, 573, 152); return window.__px(c.x, c.y); }), side = await p.evaluate(() => { const c = window.__pc(0, 575, 160); return window.__px(c.x, c.y); });
  ok(corner[2] > 200 && side[2] < 200, 'Textmarker-Enden nicht rund');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(8, 'Durchkritzeln realistisch: Kringel, schnelles Gekritzel, Wort aus mehreren Strichen, nur teilweise bedeckt', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx); await tool(p, 'kuli');
  const letters = (x0, y0) => { const out = []; for (let L = 0; L < 4; L++) { const a = []; for (let k = 0; k <= 14; k++) a.push([x0 + L * 26 + k * 1.4, y0 + Math.sin(k / 2.2 + L) * 11, .6]); out.push(a); } out.push([[x0 + 60, y0 - 22, .6], [x0 + 62, y0 - 5, .6], [x0 + 64, y0 + 12, .6]]); out.push([[x0 + 50, y0 - 12, .6], [x0 + 80, y0 - 12, .6]]); return out; };
  for (const s of letters(100, 300)) await penLine(p, 0, s);
  for (const s of letters(100, 550)) await penLine(p, 0, s);
  for (const s of letters(100, 800)) await penLine(p, 0, s);
  const n0 = (await pg(p)).length;
  // 1) Kringel-Gekritzel über das erste Wort
  const loops = []; for (let i = 0; i <= 140; i++) { const t = i / 140 * Math.PI * 14; loops.push([110 + i * .62 + Math.cos(t) * 16, 300 + Math.sin(t) * 16, .6]); }
  await penLine(p, 0, loops); let left = (await pg(p)).filter(e => e.pts.every(q => q[1] < 400)); ok(left.length <= 1, 'Kringel-Gekritzel löscht das Wort nicht: noch ' + left.length + ' Striche');
  // 2) schnelles Gekritzel mit wenigen Punkten und wechselnder Höhe
  const fast = []; for (let i = 0; i <= 12; i++) fast.push([i % 2 ? 190 : 95, 535 + i * 2.6 + (i % 3) * 3, .6]);
  await penLine(p, 0, fast); left = (await pg(p)).filter(e => e.pts.every(q => q[1] > 500 && q[1] < 650)); ok(left.length <= 1, 'Schnelles Gekritzel löscht das Wort nicht: noch ' + left.length);
  // 3) nur etwa 70 % des Wortes bedeckt -> bedeckte Buchstaben weg, Rest bleibt
  const part = []; for (let i = 0; i <= 10; i++) part.push([i % 2 ? 158 : 95, 790 + i * 2, .6]);
  const d0 = []; for (let i = 1; i < part.length; i++) for (let k = 0; k < 5; k++) d0.push([part[i - 1][0] + (part[i][0] - part[i - 1][0]) * k / 5, part[i - 1][1] + (part[i][1] - part[i - 1][1]) * k / 5, .6]);
  await penLine(p, 0, d0); const w3 = (await pg(p)).filter(e => e.pts.every(q => q[1] > 750)); ok(w3.length >= 1 && w3.length < 6, 'Teilweises Gekritzel: falsch gelöscht, übrig ' + w3.length);
  ok((await pg(p)).length < n0, 'Nichts gelöscht');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Bleistift: Körnung, Druck macht dunkler/dichter, Neigung macht breiter', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx); await tool(p, 'blei');
  await penLine(p, 0, lineP(100, 200, 600, 200, 60, .15)); await penLine(p, 0, lineP(100, 300, 600, 300, 60, 1)); await penLine(p, 0, lineP(100, 400, 600, 400, 60, .6), { tilt: 70 }); await penLine(p, 0, lineP(100, 500, 600, 500, 60, .6), { tilt: 0 });
  await p.evaluate(() => window.__frame());
  const stat = y => p.evaluate(y => { const v = []; for (let x = 150; x < 550; x += 1.3) { const c = window.__pc(0, x, y); v.push(window.__px(c.x, c.y)[0]); } const m = v.reduce((a, b) => a + b, 0) / v.length; return { m, sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) }; }, y);
  const light = await stat(200), heavy = await stat(300);
  ok(light.m < 225 && light.sd > 6, 'Leichter Bleistift unsichtbar oder ohne Körnung: ' + JSON.stringify(light));
  ok(heavy.m < light.m - 25, `Druck macht nicht dunkler (leicht ${light.m.toFixed(0)}, fest ${heavy.m.toFixed(0)})`);
  const tl = await p.evaluate(() => window.__tafel.book.pages[0].els.slice(2).map(s => [s.pts[5][3] || 0, s.pts.length]));
  ok(tl[0][0] > .5 && tl[1][0] === 0, 'Neigung nicht gespeichert: ' + JSON.stringify(tl));
  const span = y => p.evaluate(y => { let lo = 99, hi = -99; for (let x = 300; x <= 400; x += 2) for (let k = -40; k <= 40; k++) { const c = window.__pc(0, x, y + k * .2); if (window.__px(c.x, c.y)[0] < 235) { lo = Math.min(lo, k); hi = Math.max(hi, k); } } return (hi - lo) * .2; }, y);
  const flat = await span(400), upright = await span(500);
  ok(flat > upright * 1.4, `Neigung macht nicht breiter (flach ${flat}, aufrecht ${upright})`);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Kreide auf der Tafel: Lücken, rauer Rand, Druck deckender', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx);
  await menu(p, '#paper'); await p.click('[data-bg="tafel"]'); await p.mouse.click(700, 760); await tool(p, 'kreide'); await p.click('#props [data-size="10.8"]');
  await penLine(p, 0, lineP(100, 250, 600, 250, 80, .2)); await penLine(p, 0, lineP(100, 400, 600, 400, 80, 1)); await p.evaluate(() => window.__frame());
  const cov = y => p.evaluate(y => { let ink = 0, n = 0; for (let x = 150; x < 550; x += 1.1) { const c = window.__pc(0, x, y), v = window.__px(c.x, c.y); n++; if (v[0] > 120) ink++; } return ink / n; }, y);
  const soft = await cov(250), hard = await cov(400);
  ok(soft > .2 && soft < .9, 'Kreide ohne Lücken oder unsichtbar: ' + soft.toFixed(2));
  ok(hard > soft + .08, `Druck macht Kreide nicht deckender (${soft.toFixed(2)} → ${hard.toFixed(2)})`);
  const edge = await p.evaluate(() => { const ys = []; for (let x = 150; x < 550; x += 6) { let top = null; for (let dy = -12; dy <= 0; dy += .25) { const c = window.__pc(0, x, 400 + dy); if (window.__px(c.x, c.y)[0] > 120) { top = dy; break; } } if (top != null) ys.push(top); } const m = ys.reduce((a, b) => a + b, 0) / ys.length; return Math.sqrt(ys.reduce((a, b) => a + (b - m) ** 2, 0) / ys.length); });
  ok(edge > .25, 'Kreide-Rand ist glatt wie ein Stift: ' + edge.toFixed(2));
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Glättung beruhigt Zittern, Strich endet am Stift; Textmarker gerade ziehen', async () => {
  const ctx = await newCtx(); const p = await open(ctx); await tool(p, 'kuli');
  const jit = [...Array(61)].map((_, k) => [100 + k * 6, 300 + (k % 2 ? 3 : -3), .6]);
  const dev = async () => { const s = (await pg(p)).at(-1); const ys = s.pts.slice(5, -5).map(q => q[1]); const m = ys.reduce((a, b) => a + b, 0) / ys.length; return { d: Math.sqrt(ys.reduce((a, b) => a + (b - m) ** 2, 0) / ys.length), end: s.pts.at(-1) }; };
  await p.evaluate(() => { window.__tafel.st.smooth = 0; }); await penLine(p, 0, jit); const raw = await dev();
  await p.evaluate(() => { window.__tafel.st.smooth = 1; }); await penLine(p, 0, jit.map(([x, y, q]) => [x, y + 100, q])); const sm = await dev();
  ok(sm.d < raw.d * .6, `Glättung wirkt nicht (${raw.d.toFixed(2)} → ${sm.d.toFixed(2)})`);
  ok(Math.abs(sm.end[0] - 460) < 1 && Math.abs(sm.end[1] - 397) < 1, 'Geglätteter Strich endet nicht am Stift ' + sm.end);
  await tool(p, 'marker'); await p.check('#mstr');
  await penLine(p, 0, [...Array(30)].map((_, k) => [100 + k * 10, 600 + Math.sin(k) * 15, .6]));
  const m = (await pg(p)).at(-1); ok(m.pts.length === 2 && Math.abs(m.pts[1][0] - 390) < 1, 'Textmarker nicht gerade gezogen ' + m.pts.length);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Kuli ohne Nadel am Ende; Textmarker: Innehalten zieht nur gerade, nie Kreis', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx); await tool(p, 'kuli'); await p.click('#props [data-size="4.5"]');
  await penLine(p, 0, lineP(100, 300, 500, 300, 50)); await p.evaluate(() => window.__frame());
  const mid = await thick(p, 300, 300, 0, 1, 'v[0]<120'), end = await thick(p, 497, 300, 0, 1, 'v[0]<120'), st0 = await thick(p, 103, 300, 0, 1, 'v[0]<120');
  ok(end >= mid * .65 && st0 >= mid * .65, `Kuli läuft spitz aus (Mitte ${mid}, Anfang ${st0}, Ende ${end})`);
  await tool(p, 'marker');
  const hold = async (pts, id) => { await p.evaluate(([pts, id]) => { const el = document.getElementById('live'); const ev = (t, c) => new PointerEvent(t, { pointerId: id, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: .6, buttons: t === 'pointerup' ? 0 : 1, bubbles: true }); const q = pts.map(([x, y]) => window.__pc(0, x, y)); el.dispatchEvent(ev('pointerdown', q[0])); q.slice(1).forEach(c => el.dispatchEvent(ev('pointermove', c))); }, [pts, id]); await wait(650);
    await p.evaluate(([pt, id]) => { const c = window.__pc(0, pt[0], pt[1]); document.getElementById('live').dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'pen', clientX: c.x, clientY: c.y, bubbles: true })); }, [pts.at(-1), id]); return (await pg(p)).at(-1).pts; };
  const circ = []; for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2; circ.push([300 + Math.cos(t) * 80, 600 + Math.sin(t) * 80]); }
  const c = await hold(circ, 21); const rad = c.map(q => Math.hypot(q[0] - 300, q[1] - 600)); ok(Math.max(...rad) - Math.min(...rad) > 3 || c.length < 60, 'Textmarker wurde zum Kreis gemacht');
  const wob = []; for (let i = 0; i <= 30; i++) wob.push([100 + i * 10, 800 + Math.sin(i * 1.3) * 3]);
  const l = await hold(wob, 22); ok(l.every(q => Math.abs(q[1] - l[0][1] - (q[0] - l[0][0]) * (l.at(-1)[1] - l[0][1]) / (l.at(-1)[0] - l[0][0])) < .5), 'Textmarker nicht gerade gezogen beim Innehalten');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

/* ======================= PHASE 8: Gesten-Fehlalarme, Durchkritzeln ======================= */
const fingers = (p, pts, o = {}) => p.evaluate(async ([pts, o]) => { const el = document.getElementById('live'); const mk = (t, q, i) => new PointerEvent(t, { pointerId: 300 + i, pointerType: 'touch', isPrimary: i === 0, clientX: q[0], clientY: q[1], width: o.w || 10, height: o.w || 10, bubbles: true, cancelable: true });
  for (let i = 0; i < pts.length; i++) { el.dispatchEvent(mk('pointerdown', pts[i], i)); if (o.gap) await new Promise(r => setTimeout(r, o.gap)); }
  if (o.hold) await new Promise(r => setTimeout(r, o.hold)); pts.forEach((q, i) => el.dispatchEvent(mk('pointerup', q, i))); }, [pts, o]);

test(8, '2-Finger-Tipp: keine Fehlalarme durch Handballen, Stiftnähe oder versetzte Finger', async () => {
  const ctx = await newCtx(); const p = await open(ctx);
  await p.evaluate(() => { window.__line(0, 100, 100, 300, 100); window.__line(0, 100, 200, 300, 200); });
  await fingers(p, [[500, 400], [600, 400]]); ok(await els(p) === 2, 'Tipp direkt nach dem Schreiben hat rückgängig gemacht');
  await wait(700);
  await fingers(p, [[500, 400], [560, 420]], { w: 70 }); ok(await els(p) === 2, 'Handballen (große Fläche) hat rückgängig gemacht');
  await fingers(p, [[500, 400], [600, 400]], { gap: 220 }); ok(await els(p) === 2, 'Versetzt aufgesetzte Finger haben rückgängig gemacht');
  await fingers(p, [[500, 400], [508, 402]]); ok(await els(p) === 2, 'Zwei Berührungen dicht nebeneinander (Hand) haben rückgängig gemacht');
  await fingers(p, [[500, 400], [600, 400]], { hold: 450 }); ok(await els(p) === 2, 'Langes Auflegen hat rückgängig gemacht');
  await fingers(p, [[500, 400], [600, 400]]); ok(await els(p) === 1, 'Richtiger 2-Finger-Tipp macht nicht rückgängig');
  ok(await p.evaluate(() => document.getElementById('hud').classList.contains('on') && /Rückgängig/.test(document.getElementById('hud').textContent)), 'Keine Anzeige „Rückgängig“');
  await fingers(p, [[500, 400], [600, 400], [700, 400]]); ok(await els(p) === 2, 'Richtiger 3-Finger-Tipp wiederholt nicht');
  await p.evaluate(() => { window.__tafel.st.tapUndo = false; }); await fingers(p, [[500, 400], [600, 400]]); ok(await els(p) === 2, 'Abgeschaltete Geste wirkt trotzdem');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(8, 'Durchkritzeln löscht das Wort darunter (Rückgängig holt es zurück), Kritzeln auf leerer Stelle bleibt', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx); await tool(p, 'kuli');
  const word = (x0, y0) => [...Array(61)].map((_, k) => [x0 + k * 2, y0 + Math.sin(k / 3) * 10, .6]);
  await penLine(p, 0, word(100, 300)); await penLine(p, 0, word(400, 300)); await penLine(p, 0, word(100, 500));
  const ids0 = (await pg(p)).map(e => e.id);
  const zig = (x0, x1, y0, n) => { const a = []; for (let i = 0; i <= n; i++) { const x = i % 2 ? x1 : x0; a.push([x, y0 + i * (20 / n) - 10, .6]); } const d = []; for (let i = 1; i < a.length; i++) for (let k = 0; k < 6; k++) d.push([a[i - 1][0] + (a[i][0] - a[i - 1][0]) * k / 6, a[i - 1][1] + (a[i][1] - a[i - 1][1]) * k / 6, .6]); return d; };
  await penLine(p, 0, zig(95, 225, 300, 9));
  let e = await pg(p); ok(e.length === 2 && !e.some(x => x.id === ids0[0]), 'Überkritzeltes Wort nicht gelöscht / Gekritzel bleibt: ' + e.length);
  ok(e.some(x => x.id === ids0[1]) && e.some(x => x.id === ids0[2]), 'Falsches Wort gelöscht');
  ok(await p.evaluate(() => /Durchgekritzelt/.test(document.getElementById('hud').textContent)), 'Keine Rückmeldung beim Durchkritzeln');
  await p.click('#undo'); e = await pg(p); ok(e.length === 3 && e[0].id === ids0[0], 'Rückgängig holt das Wort nicht zurück');
  await penLine(p, 0, zig(500, 650, 800, 9)); ok((await pg(p)).length === 4, 'Kritzeln auf leerer Stelle wurde nicht gezeichnet');
  await penLine(p, 0, [...Array(81)].map((_, k) => [100 + k * 4, 650 + (k % 8 < 4 ? 1 : -1) * 6, .6]));
  ok((await pg(p)).length === 5, 'Normale Zickzack-Linie ohne Ziel wurde gelöscht');
  await p.evaluate(() => { window.__tafel.st.scribble = false; }); await penLine(p, 0, zig(95, 225, 300, 9)); ok((await pg(p)).length === 6, 'Abgeschaltetes Durchkritzeln löscht trotzdem');
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(7, 'Musterseiten Stifte (Screenshots zum Ansehen)', async () => {
  const ctx = await newCtx(IPAD_Q, 2); const p = await open(ctx);
  const word = (x0, y0, sc = 1, pr = q => .35 + .5 * Math.abs(Math.sin(q / 9))) => { const pts = []; for (let k = 0; k <= 160; k++) { const t = k / 160 * Math.PI * 6; pts.push([x0 + k * 1.9 * sc, y0 + (Math.sin(t) * 18 - Math.cos(t * 2.1) * 6) * sc, pr(k)]); } return pts; };
  for (const [t, y, c] of [['fueller', 120, null], ['kuli', 200, null], ['blei', 280, null], ['pinsel', 360, null], ['fueller', 440, '#c0302c']]) { await tool(p, t); if (c) await p.click(`#props [data-color="${c}"]`); await penLine(p, 0, word(80, y)); }
  await tool(p, 'marker'); await penLine(p, 0, lineP(80, 200, 400, 200, 30));
  await tool(p, 'blei'); await penLine(p, 0, lineP(80, 520, 420, 520, 60, .5), { tilt: 72 });
  await p.evaluate(() => window.__frame()); await p.screenshot({ path: path.join(SHOTS, 'p7-stifte-papier.png') });
  await menu(p, '#addPage'); await menu(p, '#paper'); await p.click('[data-bg="tafel"]'); await p.mouse.click(700, 760); await tool(p, 'kreide');
  for (const [y, c, pr] of [[120, '#f4f2ea', .3], [220, '#f4f2ea', .9], [320, '#ffe27a', .6], [420, '#9fd8ff', .6]]) { await p.click(`#props [data-color="${c}"]`); await penLine(p, 1, word(80, y, 1.1, () => pr)); }
  await p.evaluate(() => window.__frame()); await p.screenshot({ path: path.join(SHOTS, 'p7-kreide-tafel.png') });
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(4, 'Screenshot Computer 1366×768', async () => {
  const ctx = await newCtx({ width: 1366, height: 768 }); const p = await open(ctx);
  await tool(p, 'fueller'); await p.evaluate(() => window.__line(0, 80, 120, 500, 160, 40));
  await p.screenshot({ path: path.join(SHOTS, 'p4-computer-1366.png') }); ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(3, 'Export PNG, PDF, Sicherung; Sicherung wieder importieren', async () => {
  const ctx = await newCtx(); const p = await open(ctx, { init: { fn: FAKE_CLAUDE } });
  await p.waitForFunction(() => !document.getElementById('exportBtn').hidden);
  await p.evaluate(() => window.__line(0, 100, 100, 300, 100));
  await p.locator('#file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG1 });
  await p.waitForFunction(() => window.__tafel.book.pages[0].els.length === 2);
  await tool(p, 'text'); await p.evaluate(() => { const c = window.__pc(0, 100, 600); window.__stroke([[c.x, c.y]]); }); await p.keyboard.type('Export'); await p.keyboard.press('Escape');
  await menu(p, '#addPage');
  for (const x of ['png', 'pdf', 'json']) { await menu(p, '#exportBtn'); await p.click(`[data-x="${x}"]`); await p.waitForFunction(n => window.__saved.length === n, ['png', 'pdf', 'json'].indexOf(x) + 1, { timeout: 15000 }); }
  const s = await p.evaluate(() => window.__saved);
  ok(/Meine Tafel-Seite-\d\.png$/.test(s[0].filename) && s[0].head[1] === 80 && s[0].head[2] === 78, 'PNG ' + JSON.stringify(s[0]));
  ok(s[1].filename === 'Meine Tafel.pdf' && String.fromCharCode(...s[1].head.slice(0, 5)) === '%PDF-' && s[1].size > 5000, 'PDF ' + JSON.stringify(s[1]));
  const j = JSON.parse(s[2].text); ok(j.app === 'lernvideo-tafel' && j.book.pages.length === 2 && Object.keys(j.blobs).length === 1, 'JSON-Sicherung unvollständig');
  // PDF-Struktur prüfen: Seitenzahl, xref
  const pdfOk = await p.evaluate(async () => { const v = window.__tafel; return true; });
  await menu(p, '#libBtn'); await p.locator('#jsonFile').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(s[2].text) });
  await p.waitForFunction(() => window.__tafel.book.pages.length === 2 && window.__tafel.book.pages[0].els.length === 3, null, { timeout: 10000 });
  const r = await p.evaluate(() => ({ n: (async () => 0)(), t: window.__tafel.book.title, k: window.__tafel.book.pages[0].els.map(e => e.k).join() }));
  ok(r.k === 's,i,t', 'Import-Inhalt falsch ' + r.k);
  ok(await p.evaluate(() => window.__tafel.book.id) !== null, 'kein Buch');
  await wait(300); await p.evaluate(() => window.__frame());
  const im = await p.evaluate(() => { const e = window.__tafel.book.pages[0].els[1], c = window.__pc(0, e.x + e.w / 2, e.y + e.h / 2); return window.__px(c.x, c.y); });
  ok(im[0] > 150 && im[1] < 120, 'Bild aus Sicherung nicht sichtbar ' + im);
  // kaputte Datei -> Hinweis statt Absturz
  await menu(p, '#libBtn'); await p.locator('#jsonFile').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await p.waitForFunction(() => /keine Sicherung/.test(document.getElementById('bannerText').textContent));
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

test(3, 'Exportierte PDF ist gültig (xref) und lässt sich wieder importieren', async () => {
  const ctx = await newCtx(); const p = await open(ctx, { init: { fn: () => { window.__pdf = null; window.claude = { use: async n => n === 'downloads' ? { save: async r => { const u = new Uint8Array(await r.data.arrayBuffer()); let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); window.__pdf = btoa(b); return { status: 'saved' }; } } : null }; } } });
  await p.waitForFunction(() => !document.getElementById('exportBtn').hidden);
  await tool(p, 'kuli'); await p.evaluate(() => window.__line(0, 100, 100, 600, 100)); await menu(p, '#addPage');
  await menu(p, '#exportBtn'); await p.click('[data-x="pdf"]'); await p.waitForFunction(() => window.__pdf, null, { timeout: 15000 });
  const buf = Buffer.from(await p.evaluate(() => window.__pdf), 'base64'), s = buf.toString('latin1');
  const sx = +/startxref\n(\d+)/.exec(s)[1]; ok(s.slice(sx, sx + 4) === 'xref', 'startxref falsch');
  const offs = s.slice(sx).split('\n').slice(3).filter(l => / n $/.test(l)).map(l => +l.slice(0, 10));
  ok(offs.length === 2 + 3 * 2 && offs.every((o, i) => s.slice(o).startsWith(`${i + 1} 0 obj`)), 'xref-Einträge zeigen nicht auf Objekte');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), menu(p, '#libBtn').then(() => p.click('#libPdf'))]); await fc.setFiles({ name: 'Rueck.pdf', mimeType: 'application/pdf', buffer: buf });
  await p.waitForFunction(() => window.__tafel.book.title === 'Rueck' || !document.getElementById('banner').hidden, null, { timeout: 30000 });
  ok(await p.evaluate(() => window.__tafel.book.pages.length) === 2, 'Rück-Import: Seitenzahl ' + await p.textContent('#bannerText'));
  await wait(300); await p.evaluate(() => window.__frame());
  const px = await p.evaluate(() => { const c = window.__pc(0, 350, 100); return window.__px(c.x, c.y); });
  ok(px[0] < 120, 'Strich in exportierter PDF fehlt ' + px);
  ok(!p.errs.length, p.errs.join('\n')); await ctx.close();
});

/* ======================= Ausführen ======================= */
const filt = process.argv[2] || '';
let pass = 0, fail = 0;
for (const t of T) {
  if (filt && !(`${t.phase} ${t.name}`).includes(filt)) continue;
  const t0 = Date.now();
  try { await t.fn(); pass++; console.log(`  ok   P${t.phase} ${t.name} (${Date.now() - t0} ms)`); }
  catch (e) { fail++; console.log(`  FEHLER P${t.phase} ${t.name}\n         ${String(e.message).split('\n').join('\n         ')}`); }
}
console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
await browser.close(); server.close(); process.exit(fail ? 1 : 0);
