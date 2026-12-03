// Erzeugt die App-Symbole (Tafel mit Kreideschrift und leuchtendem Punkt) als PNG.
import { chromium } from 'file:///C:/Users/uchus/lernvideo-tafel-bau/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const OUT = 'G:/Meine Ablage/Projekte/Lernvideo-Tafel/icons';
fs.mkdirSync(OUT, { recursive: true });
const svg = (round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs><radialGradient id="g"><stop offset="0" stop-color="#ff8a3d" stop-opacity=".95"/><stop offset=".45" stop-color="#ff8a3d" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a3d" stop-opacity="0"/></radialGradient></defs>
  <rect width="512" height="512" rx="${round ? 112 : 0}" fill="#23362d"/>
  <path d="M120 300c30-70 60-110 80-100s-20 90 0 100 50-80 75-75-5 70 20 70 40-40 70-60" fill="none" stroke="#f4f2ea" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M130 360h230" stroke="#f4f2ea" stroke-opacity=".55" stroke-width="10" stroke-linecap="round"/>
  <circle cx="365" cy="236" r="62" fill="url(#g)"/><circle cx="365" cy="236" r="12" fill="#fff"/>
</svg>`;
const b = await chromium.launch({ channel: 'msedge', headless: true });
for (const [name, size, round] of [['icon-512.png', 512, false], ['icon-192.png', 192, false], ['apple-touch-icon.png', 180, false]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<style>html,body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg(round)}`);
  await p.screenshot({ path: `${OUT}/${name}` }); await p.close();
}
await b.close(); console.log('Symbole erzeugt');
