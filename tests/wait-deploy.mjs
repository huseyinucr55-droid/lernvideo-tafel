// Wartet, bis GitHub Pages eine Version mit dem gesuchten Text ausliefert. Aufruf: node wait-deploy.mjs "Suchtext"
const u = 'https://huseyinucr55-droid.github.io/lernvideo-tafel/', needle = process.argv[2];
for (let i = 0; i < 60; i++) {
  try { const t = await (await fetch(u + '?x=' + Date.now(), { cache: 'no-store' })).text(); if (t.includes(needle)) { console.log('neue Version online nach', i * 5, 's'); process.exit(0); } } catch { }
  await new Promise(r => setTimeout(r, 5000));
}
console.log('noch alte Version'); process.exit(1);
