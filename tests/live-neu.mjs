// Prüft die echte Vorschau https://huseyinucr55-droid.github.io/lernvideo-tafel/neu/ : Titel, Fehler, fremde Server, Zeichnen, Screenshot.
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
const URLNEU = 'https://huseyinucr55-droid.github.io/lernvideo-tafel/neu/';
const b = await chromium.launch({ channel: 'msedge', headless: true });
for (const [n, vp] of [['computer', { width: 1366, height: 768 }], ['ipad-quer', { width: 1180, height: 820 }]]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 2 }); const p = await ctx.newPage(); const errs = [], hosts = new Set();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/unload is not allowed/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  p.on('request', r => { const h = new globalThis.URL(r.url()).host; if (h && h !== 'huseyinucr55-droid.github.io') hosts.add(h); });
  await p.goto(URLNEU, { waitUntil: 'load', timeout: 120000 }); await p.waitForSelector('.excalidraw'); await p.waitForTimeout(4000);
  await p.click('[data-testid="toolbar-pen-fueller"]'); await p.mouse.move(400, 400); await p.mouse.down(); for (let k = 0; k < 25; k++) await p.mouse.move(400 + k * 12, 400 + Math.sin(k / 3) * 25); await p.mouse.up();
  await p.waitForTimeout(800); await p.screenshot({ path: `G:/Meine Ablage/Projekte/Lernvideo-Tafel/tests-screenshots/live-neu-${n}.png` });
  console.log(`${n}: Titel="${await p.title()}", Sprache=${await p.evaluate(() => document.documentElement.lang)}, fremde Server=${[...hosts].join(', ') || 'keine'}, Fehler=${errs.length ? errs.join(' | ') : 'keine'}`);
  await ctx.close();
}
await b.close();
