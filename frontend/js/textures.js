// Procedural canvas textures — no image files, no network, deterministic enough.
import * as THREE from 'three';

const S = 256;

function canvas() {
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  return c;
}

function finish(c, repeatX, repeatY) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(g, count, colors, alpha) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.globalAlpha = alpha * (0.4 + Math.random() * 0.6);
    const r = 0.5 + Math.random() * 2.4;
    g.beginPath();
    g.arc(Math.random() * S, Math.random() * S, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function asphalt() {
  const c = canvas();
  const g = c.getContext('2d');
  g.fillStyle = '#24292e';
  g.fillRect(0, 0, S, S);
  speckle(g, 900, ['#31383e', '#1b2024', '#3a4147'], 0.5);
  // tar seams and patch repairs
  g.strokeStyle = '#1b2024';
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(Math.random() * S, 0);
    g.bezierCurveTo(Math.random() * S, S / 3, Math.random() * S, (S / 3) * 2, Math.random() * S, S);
    g.stroke();
  }
  g.fillStyle = '#2a3035';
  g.globalAlpha = 0.6;
  g.fillRect(S * 0.12, S * 0.55, S * 0.34, S * 0.22);
  g.globalAlpha = 1;
  return finish(c, 6, 50);
}

export function paving() {
  const c = canvas();
  const g = c.getContext('2d');
  g.fillStyle = '#565e64';
  g.fillRect(0, 0, S, S);
  speckle(g, 500, ['#616a70', '#4b5257'], 0.5);
  g.strokeStyle = '#3f464b';
  g.lineWidth = 2;
  const cell = S / 4;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, S); g.stroke();
    g.beginPath(); g.moveTo(0, i * cell); g.lineTo(S, i * cell); g.stroke();
  }
  g.fillStyle = '#4a5157';
  for (let i = 0; i < 26; i++) g.fillRect(Math.random() * S, Math.random() * S, 3, 2);
  return finish(c, 3, 40);
}

function facade(base, mortar, brick) {
  const c = canvas();
  const g = c.getContext('2d');
  g.fillStyle = mortar;
  g.fillRect(0, 0, S, S);
  // deep joint shadow so bricks read at distance
  g.globalAlpha = 0.35;
  const rows = 10;
  const bw = S / 6;
  const bh = S / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? bw / 2 : 0;
    for (let b = -1; b < 7; b++) {
      g.fillStyle = base;
      g.globalAlpha = 0.75 + Math.random() * 0.25;
      g.fillRect(b * bw + offset + 2.5, r * bh + 2.5, bw - 5, bh - 5);
    }
  }
  g.globalAlpha = 1;
  speckle(g, 300, [brick, mortar], 0.25);
  // grime running down from the parapet
  for (let i = 0; i < 10; i++) {
    g.fillStyle = 'rgba(0,0,0,.16)';
    g.fillRect(Math.random() * S, 0, 2 + Math.random() * 6, 20 + Math.random() * 70);
  }
  return finish(c, 6, 6);
}

export function facadeConcrete() { return facade('#6a747d', '#525b63', '#7b858d'); }
export function facadeDark() { return facade('#3a434b', '#2a3138', '#454f58'); }
export function facadeBrick() { return facade('#5b3a48', '#3d2733', '#6b4756'); }
