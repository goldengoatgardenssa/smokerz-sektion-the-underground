// Point the built client at a remote API. Usage: node scripts/set-api.mjs https://api.example.com
import { readFileSync, writeFileSync } from 'node:fs';

const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) process.exit(0);
const file = new URL('../public/index.html', import.meta.url).pathname;
const html = readFileSync(file, 'utf8').replace("window.__API = ''", `window.__API = '${base}'`);
writeFileSync(file, html);
console.log('api base →', base);
