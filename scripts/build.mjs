#!/usr/bin/env node
// Build: copy the client into public/ (the served root). No bundler, no transforms.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const out = new URL('../public/', import.meta.url).pathname;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const root = new URL('../', import.meta.url).pathname;
cpSync(root + 'frontend/index.html', out + 'index.html');
cpSync(root + 'frontend/admin.html', out + 'admin.html');
cpSync(root + 'frontend/js', out + 'js', { recursive: true });
cpSync(root + 'frontend/leak.html', out + 'leak.html');
cpSync(root + 'frontend/leak.html', out + '404.html');
cpSync(root + 'frontend/css', out + 'css', { recursive: true });
cpSync(root + 'assets', out + 'assets', { recursive: true });
cpSync(root + 'audio', out + 'audio', { recursive: true });
cpSync(root + 'frontend/pwa/manifest.webmanifest', out + 'manifest.webmanifest');
cpSync(root + 'frontend/pwa/sw.js', out + 'sw.js');
mkdirSync(out + 'downloads', { recursive: true });
cpSync(root + 'releases/smokerz-1.0.1.apk', out + 'downloads/smokerz.apk');
mkdirSync(out + '.well-known', { recursive: true });
cpSync(root + 'frontend/pwa/assetlinks.json', out + '.well-known/assetlinks.json');
mkdirSync(out + 'vendor', { recursive: true });
cpSync(root + 'node_modules/three/build/three.module.js', out + 'vendor/three.module.js');
console.log('built → public/');
