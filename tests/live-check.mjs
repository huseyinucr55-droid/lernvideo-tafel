// Prüft die echte GitHub-Pages-Seite: lädt ohne Fehler, zeichnen, speichern, Offline-Speicher, Screenshots.
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
const URL = 'https://huseyinucr55-droid.github.io/lernvideo-tafel/';
const b = await chromium.launch({ channel: 'msedge', headless: true });
const out = [];
for (const [name, vp] of [['ipad-quer', { width: 1180, height: 820 }], ['computer', { width: 1366, height: 768 }]]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(URL); await p.waitForFunction(() => window.__tafel && window.__tafel.book);
  await p.evaluate(() => { const el = document.getElementById('live'); const pts = []; for (let k = 0; k <= 30; k++) { const c = window.__tafel.pageToClient(0, 100 + k * 12, 150 + Math.sin(k / 3) * 30); pts.push(c); } const ev = (t, c) => new PointerEvent(t, { pointerId: 3, pointerType: 'pen', clientX: c.x, clientY: c.y, pressure: .6, buttons: 1, bubbles: true }); el.dispatchEvent(ev('pointerdown', pts[0])); pts.slice(1).forEach(c => el.dispatchEvent(ev('pointermove', c))); el.dispatchEvent(ev('pointerup', pts.at(-1))); });
  await p.evaluate(() => window.__tafel.saveNow()); await p.waitForTimeout(500);
  const sw = await p.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active));
  await p.screenshot({ path: `G:/Meine Ablage/Projekte/Lernvideo-Tafel/tests-screenshots/live-${name}.png` });
  out.push(`${name}: Striche=${await p.evaluate(() => window.__tafel.book.pages[0].els.length)}, Status="${await p.textContent('#save')}", Offline-Speicher=${sw}, Fehler=${errs.length ? errs.join(' | ') : 'keine'}`);
  await ctx.close();
}
await b.close(); console.log(out.join('\n'));
