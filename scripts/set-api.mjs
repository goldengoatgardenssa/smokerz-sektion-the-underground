// Point the built client at a remote API. Usage: node scripts/set-api.mjs https://api.example.com
import { readFileSync, writeFileSync } from 'node:fs';

const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) process.exit(0);
for (const page of ['index.html', 'leak.html', '404.html']) {
  const file = new URL('../public/' + page, import.meta.url).pathname;
  let html;
  try { html = readFileSync(file, 'utf8'); } catch { continue; }
  html = html.replace("window.__API = ''", `window.__API = '${base}'`);
  writeFileSync(file, html);
}
console.log('api base →', base);
