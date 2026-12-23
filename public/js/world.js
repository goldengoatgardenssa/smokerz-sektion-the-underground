// World graph: nine districts on one continuous road network, chunked for culling.
import * as THREE from 'three';

export const HALF = 440;
export const CELL = 40;

export const DISTRICTS = [
  { id: 'sektion', name: 'The Sektion', x: 0, z: 0, r: 60, accent: '#39ff9b', blurb: 'HQ, apartments, shops, garages' },
  { id: 'trap', name: 'The Trap District', x: -196, z: 70, r: 52, accent: '#a06bff', blurb: 'lounges, arcade, secret missions' },
  { id: 'green', name: 'The Greenlands', x: 178, z: 116, r: 78, accent: '#7dff8f', blurb: 'forest, lakes, caves, seeds' },
  { id: 'estates', name: 'Goat Estates', x: 0, z: 214, r: 62, accent: '#e8b53c', blurb: 'player houses, gardens, garages' },
  { id: 'tunnels', name: 'The Lost Tunnels', x: -168, z: -196, r: 58, accent: '#cfc3ff', blurb: 'passages, puzzles, vaults' },
  { id: 'creator', name: 'Creator Row', x: 196, z: -164, r: 56, accent: '#7fd7ff', blurb: 'streamer HQs, billboards, lounges' },
  { id: 'docks', name: 'The Docks', x: -330, z: 40, r: 64, accent: '#ffb46b', blurb: 'warehouses, cranes, containers, cargo' },
  { id: 'bazaar', name: 'The Bazaar', x: 40, z: 332, r: 58, accent: '#ff9ecb', blurb: 'market stalls, dealers, street food' },
  { id: 'arena', name: 'The Arena', x: 332, z: -44, r: 56, accent: '#ff6b6b', blurb: 'pit fights, bleachers, champions' },
];

export const CREW = [
  { name: 'Traystrees50', role: 'FOUNDER', x: 196, z: -150, accent: '#39ff9b', kick: 'https://www.kick.com/traystrees50' },
  { name: 'MoonbootMurphy', role: 'CREATOR', x: 214, z: -176, accent: '#a06bff', kick: 'https://www.kick.com/moonbootmurphy' },
  { name: 'Wino87', role: 'CREATOR', x: 178, z: -178, accent: '#e8b53c', kick: 'https://www.kick.com/wino87' },
  { name: 'Perpertium', role: 'CREATOR', x: 214, z: -142, accent: '#7fd7ff', kick: 'https://www.kick.com/perpertium' },
  { name: 'LadyLotus', role: 'CREATOR', x: 178, z: -140, accent: '#ff9ecb', kick: '' },
];

export const districtAt = (x, z) => DISTRICTS.find((d) => Math.hypot(x - d.x, z - d.z) < d.r) || null;

export function heightAt(x, z) {
  const d = districtAt(x, z);
  const roll = Math.sin(x * 0.045) * Math.cos(z * 0.04) + Math.sin((x + z) * 0.019) * 0.7;
  if (!d) return roll * 1.6;
  const edge = 1 - Math.min(1, Math.hypot(x - d.x, z - d.z) / d.r);
  switch (d.id) {
    case 'sektion':
    case 'estates':
      return roll * 0.5;
    case 'trap':
      return roll * 0.35;
    case 'green':
      return roll * 5.5 + Math.sin(x * 0.09) * 1.4 * edge;
    case 'tunnels':
      return roll * 4.2 - edge * 2.4;
    case 'creator':
      return roll * 0.9;
    case 'docks':
      return roll * 0.3 - (1 - edge) * 0.6;
    case 'bazaar':
      return roll * 0.45;
    case 'arena':
      return roll * 0.5;
    default:
      return roll * 1.2;
  }
}

export const onRoad = (x, z) => {
  const ring = Math.abs(Math.hypot(x, z) - 320);
  if (ring < 7) return true;
  const spoke = DISTRICTS.some((d) => {
    const len = Math.hypot(d.x, d.z) || 1;
    const t = Math.max(0, Math.min(1, (x * d.x + z * d.z) / (len * len)));
    const px = d.x * t, pz = d.z * t;
    return Math.hypot(x - px, z - pz) < 6;
  });
  if (spoke) return true;
  return Math.abs(x) < 6 && Math.abs(z) < 320 || Math.abs(z) < 6 && Math.abs(x) < 320;
};

/* ---------------- materials ---------------- */
import { facadeConcrete, facadeDark, facadeBrick } from './textures.js';

const M = {
  concrete: new THREE.MeshStandardMaterial({ map: facadeConcrete(), color: '#ffffff', roughness: 0.92 }),
  dark: new THREE.MeshStandardMaterial({ map: facadeDark(), color: '#ffffff', roughness: 0.95 }),
  purple: new THREE.MeshStandardMaterial({ map: facadeBrick(), color: '#ffffff', roughness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ color: '#8fdcff', roughness: 0.2, metalness: 0.5, emissive: '#173f52', emissiveIntensity: 0.4 }),
  neon: new THREE.MeshStandardMaterial({ color: '#39ff9b', emissive: '#39ff9b', emissiveIntensity: 1.6 }),
  violet: new THREE.MeshStandardMaterial({ color: '#a06bff', emissive: '#7a3cff', emissiveIntensity: 1.4 }),
  gold: new THREE.MeshStandardMaterial({ color: '#e8b53c', metalness: 0.7, roughness: 0.35, emissive: '#5a3d05', emissiveIntensity: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: '#7b5231', roughness: 0.95 }),
  bark: new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: '#3f8a45', roughness: 1, flatShading: true }),
  pine: new THREE.MeshStandardMaterial({ color: '#2c6640', roughness: 1, flatShading: true }),
  rock: new THREE.MeshStandardMaterial({ color: '#6f7772', roughness: 1, flatShading: true }),
  cave: new THREE.MeshStandardMaterial({ color: '#3c3a44', roughness: 1, flatShading: true }),
  roof: new THREE.MeshStandardMaterial({ color: '#26303a', roughness: 0.9 }),
};

export function createWorld(scene, rnd) {
  const colliders = [];
  const chunks = new Map();
  const doors = [];
  const shops = [];
  const landmarks = [];
  const swayers = [];

  const cellOf = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  function put(obj, x, z, name) {
    const key = cellOf(x, z);
    if (!chunks.has(key)) {
      const g = new THREE.Group();
      g.name = name || key;
      scene.add(g);
      chunks.set(key, g);
    }
    chunks.get(key).add(obj);
    return obj;
  }

  function box(x, z, w, d, h, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const y = opts.y ?? heightAt(x, z);
    m.position.set(x, y + h / 2 + (opts.lift || 0), z);
    m.castShadow = true; m.receiveShadow = true;
    if (opts.rot) m.rotation.y = opts.rot;
    put(m, x, z);
    if (opts.solid !== false) colliders.push({ mesh: m, w, d, h });
    return m;
  }

  function sign(x, z, text, color = '#39ff9b', rotY = 0, size = 1) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#07090b'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
    g.fillStyle = color; g.font = '900 54px ui-sans-serif,sans-serif'; g.textAlign = 'center';
    g.fillText(text, 256, 84);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Mesh(new THREE.PlaneGeometry(8 * size, 2 * size), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    s.position.set(x, heightAt(x, z) + 3.4, z);
    s.rotation.y = rotY;
    put(s, x, z);
    return s;
  }

  function tree(x, z, big = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * big, 0.34 * big, 2.6 * big, 6), M.bark);
    trunk.position.y = 1.3 * big; trunk.castShadow = true; g.add(trunk);
    for (let k = 0; k < 3; k++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry((1.5 - k * 0.28) * big, 1.7 * big, 6), M.pine);
      leaf.position.y = (2.3 + k * 0.95) * big; leaf.castShadow = true; g.add(leaf);
    }
    g.position.set(x, heightAt(x, z), z);
    put(g, x, z);
    colliders.push({ mesh: g, w: 1.2, d: 1.2, h: 4 });
    swayers.push(g);
    return g;
  }

  function rock(x, z, s = 1) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.rock);
    m.position.set(x, heightAt(x, z) + s * 0.4, z);
    m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    m.castShadow = true;
    put(m, x, z);
    return m;
  }

  /* ---------------- roads ---------------- */
  const roadMat = new THREE.MeshStandardMaterial({ color: '#333a41', roughness: 1 });
  const paintMat = new THREE.MeshStandardMaterial({ color: '#c9d160', roughness: 0.8 });
  function road(x1, z1, x2, z2, width = 11) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const seg = Math.ceil(len / 12);
    for (let i = 0; i < seg; i++) {
      const t = (i + 0.5) / seg;
      const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      const r = new THREE.Mesh(new THREE.PlaneGeometry(width, len / seg + 0.6), roadMat);
      r.rotation.x = -Math.PI / 2; r.rotation.z = -ang;
      r.position.set(x, heightAt(x, z) + 0.05, z);
      put(r, x, z);
      if (i % 2 === 0) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 2.4), paintMat);
        p.rotation.x = -Math.PI / 2; p.rotation.z = -ang;
        p.position.set(x, heightAt(x, z) + 0.08, z);
        put(p, x, z);
      }
    }
  }

  function ring() {
    const R = 320;
    for (let a = 0; a < Math.PI * 2; a += 0.032) {
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      const r = new THREE.Mesh(new THREE.PlaneGeometry(11, 13), roadMat);
      r.rotation.x = -Math.PI / 2; r.rotation.z = -a;
      r.position.set(x, heightAt(x, z) + 0.05, z);
      put(r, x, z);
    }
  }

  ring();
  for (const d of DISTRICTS) road(0, 0, d.x, d.z, 11);
  road(0, 0, 0, 320, 13);

  /* ---------------- districts ---------------- */

  function docks() {
    const d = DISTRICTS.find((x) => x.id === 'docks');
    // harbour basin, running north-south beside the quay
    const water = new THREE.Mesh(new THREE.PlaneGeometry(46, 150),
      new THREE.MeshStandardMaterial({ color: '#11394c', roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.92 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(d.x - 26, heightAt(d.x - 26, d.z) + 0.1, d.z);
    put(water, d.x - 26, d.z);
    waterMats.push(water.material);
    // concrete apron over the yard ground
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(96, 168),
      new THREE.MeshStandardMaterial({ color: '#4b5257', roughness: 0.98 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(d.x + 28, heightAt(d.x + 28, d.z) + 0.06, d.z);
    put(apron, d.x + 28, d.z);
    // quay wall with bollards
    box(d.x - 2, d.z, 6, 150, 2.4, M.concrete);
    for (let i = 0; i < 16; i++) box(d.x - 2, d.z - 70 + i * 9, 1.1, 1.1, 1.5, M.dark, { y: heightAt(d.x - 2, d.z) + 2.4 });
    // moored boats
    const hull = new THREE.MeshStandardMaterial({ color: '#2f3b46', roughness: 0.8 });
    for (const bz of [-42, 4, 46]) {
      box(d.x - 15, bz, 9, 22, 3.2, hull, { y: heightAt(d.x - 15, bz) + 0.6 });
      box(d.x - 15, bz - 6, 5, 5, 3, M.dark, { y: heightAt(d.x - 15, bz) + 3.8 });
    }
    // container yard: tight rows, stacked twice
    const cMats = ['#c8563a', '#2e7d8f', '#7a8f2e', '#8f6a2e', '#a04a6e'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 12; col++) {
        if (rnd() < 0.12) continue;
        const x = d.x + 10 + row * 6.6, z = d.z - 48 + col * 8.4;
        const m = cMats[Math.floor(rnd() * cMats.length)];
        box(x, z, 6.6, 2.6, 2.6, m, { y: heightAt(x, z) });
        if (rnd() < 0.7) box(x, z, 6.6, 2.6, 2.6, cMats[Math.floor(rnd() * cMats.length)], { y: heightAt(x, z) + 2.6 });
        if (rnd() < 0.5) box(x, z, 6.6, 2.6, 2.6, cMats[Math.floor(rnd() * cMats.length)], { y: heightAt(x, z) + 5.2 });
      }
    }
    // two gantry cranes over the water
    for (const cz of [-30, 34]) {
      const cx = d.x - 16;
      box(cx, cz, 2.4, 2.4, 26, M.gold);
      box(cx + 12, cz, 2.4, 2.4, 26, M.gold);
      box(cx + 6, cz, 28, 2, 2, M.gold, { y: heightAt(cx, cz) + 24 });
      box(cx - 8, cz, 1.2, 1.2, 10, M.dark, { y: heightAt(cx, cz) + 18 });
    }
    // warehouses behind the yard
    for (let i = 0; i < 4; i++) {
      const x = d.x + 52, z = d.z - 40 + i * 26;
      box(x, z, 18, 18, 11, M.dark);
      box(x - 9.4, z, 0.6, 8, 6, M.wood, { lift: 0.02 });
      const nm = ['CARGO', 'COLD STORE', 'BONDED', 'SALVAGE'][i];
      sign(x - 9.6, z, nm, '#ffb46b', Math.PI / 2, 0.7);
      doors.push({ x: x - 9.6, z, kind: 'warehouse', name: nm });
      landmarks.push({ x, z, name: 'Docks warehouse' });
    }
    const gx = d.x + 74, gz = d.z + 6;
    box(gx, gz - 9, 2.2, 2.2, 15, M.gold);
    box(gx, gz + 9, 2.2, 2.2, 15, M.gold);
    box(gx, gz, 2.2, 20, 1.8, M.gold, { y: heightAt(gx, gz) + 13.6 });
    sign(gx - 0.4, gz, 'THE DOCKS', '#ffb46b', -Math.PI / 2, 1.3);
    landmarks.push({ x: gx, z: gz, name: 'Docks gate' });
    landmarks.push({ x: d.x, z: d.z, name: 'Docks' });
  }

  function bazaar() {
    const d = DISTRICTS.find((x) => x.id === 'bazaar');
    const awnings = ['#ff9ecb', '#39ff9b', '#e8b53c', '#7fd7ff', '#a06bff'];
    const goods = ['#c8e07a', '#e8b53c', '#7fd7ff', '#ff9ecb'];
    // central lane runs north-south; stalls line both sides facing in
    function stall(x, z, side, i) {
      const color = awnings[i % awnings.length];
      box(x, z, 6, 5, 2.4, M.wood);
      box(x, z + side * 2.9, 5.4, 0.9, 0.9, M.dark, { y: heightAt(x, z) + 2.4 });
      const aw = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.24, 4.4),
        new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      aw.position.set(x, heightAt(x, z) + 3.2, z); aw.rotation.x = side * 0.16;
      put(aw, x, z);
      for (const px of [-3, 3]) box(x + px, z + side * 2.2, 0.22, 0.22, 3.2, M.bark, { y: heightAt(x, z) });
      // stacked goods on the counter
      for (let k = 0; k < 3; k++) {
        box(x - 1.6 + k * 1.5, z + side * 2.9, 0.7, 0.7, 0.7,
          new THREE.MeshStandardMaterial({ color: goods[(i + k) % goods.length], roughness: 0.7 }),
          { y: heightAt(x, z) + 3.1 });
      }
    }
    for (let i = 0; i < 9; i++) {
      const z = d.z - 26 + i * 6.4;
      stall(d.x - 11, z, 1, i);
      stall(d.x + 11, z, -1, i + 2);
    }
    // the four buyable stalls sit at the mouth of the lane
    const stock = [
      { id: 'seeds_gold', label: 'GOLD SEED', price: 130 },
      { id: 'glass', label: 'GLASS x5', price: 70 },
      { id: 'neon', label: 'NEON x4', price: 120 },
      { id: 'wood', label: 'WOOD x10', price: 45 },
    ];
    stock.forEach((it, i) => {
      const x = d.x - 22 + i * 14, z = d.z + 30;
      box(x, z, 9, 7, 4.2, M.wood);
      const aw = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.26, 6),
        new THREE.MeshStandardMaterial({ color: awnings[i % awnings.length], roughness: 0.8 }));
      aw.position.set(x, heightAt(x, z) + 4.3, z + 3); aw.rotation.x = -0.2;
      put(aw, x, z);
      sign(x, z + 3.4, it.label, awnings[i % awnings.length], 0, 0.7);
      doors.push({ x, z: z + 3.6, kind: 'shop', shop: it, stock: i, name: it.label });
    });
    // lantern strings down the lane
    const lampMat = new THREE.MeshStandardMaterial({ color: '#ffd76b', emissive: '#ffd76b', emissiveIntensity: 1.3 });
    for (let i = 0; i < 8; i++) {
      const z = d.z - 24 + i * 7;
      box(d.x, z, 22, 0.14, 0.14, M.dark, { y: heightAt(d.x, z) + 4.6 });
      for (let k = -2; k <= 2; k++) box(d.x + k * 4.2, z, 0.5, 0.5, 0.6, lampMat, { y: heightAt(d.x, z) + 4.1 });
    }
    // gate arch
    box(d.x - 13, d.z + 38, 3, 3, 13, M.gold);
    box(d.x + 13, d.z + 38, 3, 3, 13, M.gold);
    box(d.x, d.z + 38, 29, 2.4, 2.2, M.gold, { y: heightAt(d.x, d.z + 38) + 11 });
    sign(d.x, d.z + 36.6, 'BAZAAR', '#ff9ecb', Math.PI, 1.6);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const z = d.z - 20 + i * 9;
        box(d.x + sx * 15, z, 0.3, 0.3, 3.4, M.bark, { y: heightAt(d.x + sx * 15, z) });
        box(d.x + sx * 15, z, 0.7, 0.7, 0.8, lampMat, { y: heightAt(d.x + sx * 15, z) + 3.2 });
      }
    }
    const glow = new THREE.PointLight('#ff9ecb', 3, 40); glow.position.set(d.x, heightAt(d.x, d.z) + 6, d.z + 30);
    scene.add(glow);
    landmarks.push({ x: d.x, z: d.z + 40, name: 'Bazaar gate' });
    landmarks.push({ x: d.x, z: d.z, name: 'Bazaar lane' });
  }

  function arena() {
    const d = DISTRICTS.find((x) => x.id === 'arena');
    // pit + walls
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 1.2, 32),
      new THREE.MeshStandardMaterial({ color: '#4a2b2b', roughness: 0.95 }));
    pit.position.set(d.x, heightAt(d.x, d.z) - 0.2, d.z);
    put(pit, d.x, d.z);
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      box(d.x + Math.cos(a) * 21, d.z + Math.sin(a) * 21, 4, 2, 4.4, M.cave, { rot: -a });
      if (i % 2 === 0) box(d.x + Math.cos(a) * 26, d.z + Math.sin(a) * 26, 6, 2, 2 + (i % 3), M.dark, { rot: -a });
    }
    // gate + champion plinths
    box(d.x - 21, d.z, 8, 6, 8, M.gold);
    sign(d.x - 21, d.z + 4, 'THE ARENA', '#ff6b6b', 0, 1.1);
    doors.push({ x: d.x - 21, z: d.z + 4.2, kind: 'arena', name: 'ARENA' });
    landmarks.push({ x: d.x, z: d.z, name: 'Arena pit' });
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.15 + i * 0.24;
      box(d.x + Math.cos(a) * 12, d.z + Math.sin(a) * 12, 2, 2, 2.2, M.gold);
    }
  }


  function dressing() {
    // street furniture + clutter across the districts (cheap, reused materials)
    const tarp = new THREE.MeshStandardMaterial({ color: '#3c4a41', roughness: 1 });
    const crate = new THREE.MeshStandardMaterial({ color: '#7b5231', roughness: 0.95 });
    const rust = new THREE.MeshStandardMaterial({ color: '#8a4d31', roughness: 0.95 });
    const pipe = new THREE.MeshStandardMaterial({ color: '#5b6266', metalness: 0.5, roughness: 0.7 });
    const bulb = new THREE.MeshStandardMaterial({ color: '#ffd76b', emissive: '#ffd76b', emissiveIntensity: 1.2 });

    const sektion = DISTRICTS[0];
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, r = 10 + rnd() * 46;
      const x = sektion.x + Math.cos(a) * r, z = sektion.z + Math.sin(a) * r;
      if (Math.abs(x) < 7 || Math.abs(z) < 7) continue;
      const pick = rnd();
      if (pick < 0.4) { box(x, z, 2.6, 0.9, 0.9, tarp); box(x, z + 1.2, 0.5, 0.5, 1.5, pipe); }
      else if (pick < 0.7) { box(x, z, 1.1, 1.1, 0.9, crate); if (rnd() < 0.5) box(x + 0.4, z, 0.9, 0.9, 0.8, crate, { y: heightAt(x, z) + 0.9 }); }
      else { box(x, z, 0.4, 0.4, 3.2, pipe); box(x, z, 0.8, 0.8, 0.5, bulb, { y: heightAt(x, z) + 3.1 }); }
    }
    // docks: pallets, rusted drums, a moored barge silhouette
    const docks = DISTRICTS.find((d) => d.id === 'docks');
    for (let i = 0; i < 16; i++) {
      const x = docks.x + 6 + rnd() * 58, z = docks.z - 52 + rnd() * 104;
      if (rnd() < 0.5) { box(x, z, 2.4, 1.8, 0.5, crate); box(x, z, 2.2, 1.6, 0.3, crate, { y: heightAt(x, z) + 0.5 }); }
      else { box(x, z, 1, 1, 1.4, rust); if (rnd() < 0.4) box(x + 1.1, z, 1, 1, 1.4, rust); }
    }
    for (let i = 0; i < 5; i++) box(docks.x - 30, docks.z - 52 + i * 26, 12, 17, 4, tarp, { y: heightAt(docks.x - 30, docks.z) - 0.4 });
    // bazaar: crates, rugs, hanging bulbs over the lane
    const bz = DISTRICTS.find((d) => d.id === 'bazaar');
    for (let i = 0; i < 12; i++) {
      const z = bz.z - 24 + rnd() * 50, x = bz.x + (rnd() < 0.5 ? -7 : 7);
      box(x, z, 1.4, 1.4, 0.8, crate);
      if (rnd() < 0.4) box(x, z + 1, 2.4, 0.05, 0.4, M.purple);
    }
    // tunnels: debris and wall lanterns
    const tn = DISTRICTS.find((d) => d.id === 'tunnels');
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, r = 8 + rnd() * 40;
      box(tn.x + Math.cos(a) * r, tn.z + Math.sin(a) * r, 1 + rnd(), 1 + rnd(), 0.6, M.cave);
    }
    // arena: banners
    const ar = DISTRICTS.find((d) => d.id === 'arena');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      box(ar.x + Math.cos(a) * 23, ar.z + Math.sin(a) * 23, 0.2, 2.4, 4, M.purple, { y: heightAt(ar.x, ar.z) + 4 });
    }
  }

  function sektion() {
    const C = 54;
    for (let bx = -C; bx < C; bx += 18) {
      for (let bz = -C; bz < C; bz += 18) {
        if (Math.abs(bx) < 9 || Math.abs(bz) < 9 || rnd() < 0.2) continue;
        const n = 1 + Math.floor(rnd() * 2);
        for (let k = 0; k < n; k++) {
          const x = bx + rnd() * 8, z = bz + rnd() * 8;
          const w = 7 + rnd() * 6, d = 7 + rnd() * 6, h = 9 + rnd() * 26;
          const mat = rnd() < 0.25 ? M.dark : rnd() < 0.4 ? M.glass : M.concrete;
          box(x, z, w, d, h, mat);
          if (rnd() < 0.3) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.5, d + 0.1), M.glass);
            band.position.set(x, heightAt(x, z) + h * 0.6, z);
            put(band, x, z);
          }
        }
      }
    }
    // apartments (enterable)
    for (let i = 0; i < 4; i++) {
      const x = -32 + i * 21, z = -14;
      box(x, z, 12, 12, 22, M.dark);
      box(x - 4, z + 6.2, 3, 0.6, 5, M.purple, { lift: 0.02 });
      doors.push({ x, z: z + 6.6, kind: 'apartment', name: 'APARTMENTS' });
      sign(x, z + 6.4, 'APARTMENTS', '#a06bff', 0, 0.8);
    }
    // shops row
    const stock = [
      { id: 'seeds', label: 'SEED PACK', price: 40, mat: M.leaf },
      { id: 'wood', label: 'WOOD x5', price: 25, mat: M.wood },
      { id: 'glass', label: 'GLASS x3', price: 45, mat: M.glass },
      { id: 'neon', label: 'NEON x2', price: 70, mat: M.neon },
    ];
    stock.forEach((it, i) => {
      const x = 20 + i * 11, z = 16;
      box(x, z, 9, 8, 5, M.concrete);
      sign(x, z + 4.2, it.label, '#39ff9b', 0, 0.7);
      doors.push({ x, z: z + 4.2, kind: 'shop', shop: it, name: it.label });
    });
    // garage
    box(-14, 30, 16, 12, 6, M.dark);
    sign(-14, 24.2, 'GARAGE', '#e8b53c', 0, 0.9);
    doors.push({ x: -14, z: 24.2, kind: 'garage', name: 'GARAGE' });
  }

  function trap() {
    const d = DISTRICTS[1];
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2, r = 12 + rnd() * (d.r - 18);
      const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      const h = 6 + rnd() * 12;
      box(x, z, 8 + rnd() * 6, 8 + rnd() * 6, h, rnd() < 0.5 ? M.purple : M.dark);
      if (rnd() < 0.45) sign(x, z + 4.6, ['LOUNGE', 'ARCADE', 'AFTER HOURS'][Math.floor(rnd() * 3)], '#a06bff', 0, 0.75);
    }
    // arcade + lounge doors
    const ax = d.x - 8, az = d.z + 16;
    box(ax, az, 14, 10, 7, M.purple);
    sign(ax, az + 5.4, 'ARCADE', '#39ff9b', 0, 0.9);
    doors.push({ x: ax, z: az + 5.4, kind: 'arcade', name: 'ARCADE' });
    const lx = d.x + 18, lz = d.z - 12;
    box(lx, lz, 12, 10, 6, M.dark);
    sign(lx, lz + 5.4, 'THE TRAP', '#a06bff', 0, 0.9);
    doors.push({ x: lx, z: lz + 5.4, kind: 'lounge', name: 'LOUNGE' });
    landmarks.push({ x: lx, z: lz, name: 'Trap lounge' });
  }

  function green() {
    const d = DISTRICTS[2];
    // lake
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(30, 40),
      new THREE.MeshStandardMaterial({ color: '#1e5f7a', transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.5 })
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(d.x - 22, heightAt(d.x - 22, d.z) + 0.25, d.z + 14);
    put(lake, d.x - 22, d.z + 14);
    waterMats.push(lake.material);

    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2, r = 10 + rnd() * (d.r - 12);
      const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      if (Math.hypot(x - (d.x - 22), z - (d.z + 14)) < 31) continue;
      tree(x, z, 0.8 + rnd() * 0.9);
    }
    for (let i = 0; i < 40; i++) {
      const a = rnd() * Math.PI * 2, r = rnd() * d.r;
      rock(d.x + Math.cos(a) * r, d.z + Math.sin(a) * r, 0.6 + rnd() * 1.1);
    }
    // cave mouth
    const cx = d.x + 34, cz = d.z - 30;
    box(cx, cz, 20, 16, 12, M.cave);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(3.4, 16), new THREE.MeshBasicMaterial({ color: '#05060a' }));
    mouth.position.set(cx, heightAt(cx, cz) + 3.2, cz + 8.1);
    put(mouth, cx, cz);
    sign(cx, cz + 8.2, 'CAVE', '#cfc3ff', 0, 0.8);
    doors.push({ x: cx, z: cz + 8.4, kind: 'tunnel', name: 'CAVE' });
    landmarks.push({ x: cx, z: cz, name: 'Greenlands cave' });
  }

  function estates() {
    const d = DISTRICTS[3];
    for (let i = 0; i < 6; i++) {
      const x = d.x - 45 + i * 18, z = d.z - 12;
      box(x, z, 12, 10, 6, i % 2 ? M.wood : M.concrete);
      box(x, z - 5.4, 10, 0.4, 4, M.purple, { lift: 0.02 });
      sign(x, z + 5.4, `LOT ${i + 1}`, '#e8b53c', 0, 0.7);
      doors.push({ x, z: z + 5.4, kind: 'house', name: `Lot ${i + 1}` });
      // garden
      for (let k = 0; k < 4; k++) tree(x - 5 + k * 3, z + 9 + (k % 2) * 3, 0.55);
    }
    // garages
    for (let i = 0; i < 3; i++) box(d.x - 30 + i * 30, d.z + 22, 14, 10, 5, M.dark, { rot: 0 });
    sign(d.x, d.z + 34, 'PROPERTY OFFICE', '#39ff9b', Math.PI, 0.9);
    doors.push({ x: d.x, z: d.z + 34, kind: 'office', name: 'PROPERTY OFFICE' });
  }

  function tunnels() {
    const d = DISTRICTS[4];
    for (let i = 0; i < 24; i++) {
      const a = rnd() * Math.PI * 2, r = 6 + rnd() * (d.r - 10);
      const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
      const h = 4 + rnd() * 9;
      box(x, z, 6 + rnd() * 8, 6 + rnd() * 8, h, M.cave);
    }
    // vault building
    const vx = d.x + 6, vz = d.z - 8;
    box(vx, vz, 18, 16, 10, M.cave);
    sign(vx, vz + 8.4, 'VAULT', '#cfc3ff', 0, 1);
    doors.push({ x: vx, z: vz + 8.6, kind: 'vault', name: 'VAULT' });
    landmarks.push({ x: vx, z: vz, name: 'Lost vault' });
    // shafts (surface markers)
    for (let i = 0; i < 3; i++) {
      const sx = d.x - 34 + i * 30, sz = d.z + 30;
      box(sx, sz, 5, 5, 2.4, M.dark);
      sign(sx, sz + 2.6, 'SHAFT', '#7fd7ff', 0, 0.6);
    }
  }

  function creator() {
    const d = DISTRICTS[5];
    // cleared plaza: the database-driven row is built by community.js
    for (let i = 0; i < 10; i++) {
      const x = d.x - 40 + rnd() * 80, z = d.z + 18 + rnd() * 26;
      if (Math.hypot(x - d.x, z - d.z) < 12) continue;
      tree(x, z, 0.7 + rnd() * 0.5);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ color: '#7fd7ff', transparent: true, opacity: 0.15 }));
    sign.position.set(d.x, heightAt(d.x, d.z + 26) + 6, d.z + 26);
    put(sign, d.x, d.z + 26);
  }

  sektion(); trap(); green(); estates(); tunnels(); creator();
  docks(); bazaar(); arena(); dressing();
  // window strips so towers read as buildings
  {
    const winMat = new THREE.MeshBasicMaterial({ color: '#b8ecff', transparent: true, opacity: 0.5, toneMapped: false });
    for (const c of colliders.slice(0, 240)) {
      if (c.w < 6 || c.h < 8) continue;
      const b = c.mesh;
      for (let k = 1; k < Math.min(7, Math.floor(c.h / 4)); k++) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(c.w * 0.7, 0.5), winMat);
        s.position.set(b.position.x, b.position.y - c.h / 2 + k * 3.3, b.position.z + c.d / 2 + 0.07);
        put(s, b.position.x, b.position.z);
      }
    }
    const lipMat = new THREE.MeshStandardMaterial({ color: '#8d99a5', roughness: 0.9 });
    for (const c of colliders.slice(0, 240)) {
      if (c.w < 6 || c.h < 8) continue;
      const lip = new THREE.Mesh(new THREE.BoxGeometry(c.w + 0.4, 0.35, c.d + 0.4), lipMat);
      lip.position.set(c.mesh.position.x, c.mesh.position.y + c.h / 2 - 0.3, c.mesh.position.z);
      put(lip, c.mesh.position.x, c.mesh.position.z);
    }
  }


  // HQ rebuilt on the new scale
  box(0, -30, 22, 16, 10, M.dark);
  box(0, -22, 4.5, 0.6, 5, M.glass, { lift: 0.03 });
  sign(0, -22.1, 'SEKTION HQ', '#39ff9b', 0, 1.2);
  doors.push({ x: 0, z: -21.8, kind: 'hq', name: 'HQ' });
  landmarks.push({ x: 0, z: -30, name: 'Sektion HQ' });

  return { colliders, chunks, doors, shops, landmarks, swayers, cellOf, put, box, sign, tree, rock, M };
}

export const waterMats = [];
