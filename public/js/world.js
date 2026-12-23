// World graph: six districts on one continuous road network, chunked for culling.
import * as THREE from 'three';

export const HALF = 300;
export const CELL = 40;

export const DISTRICTS = [
  { id: 'sektion', name: 'The Sektion', x: 0, z: 0, r: 60, accent: '#39ff9b', blurb: 'HQ, apartments, shops, garages' },
  { id: 'trap', name: 'The Trap District', x: -196, z: 70, r: 52, accent: '#a06bff', blurb: 'lounges, arcade, secret missions' },
  { id: 'green', name: 'The Greenlands', x: 178, z: 116, r: 78, accent: '#7dff8f', blurb: 'forest, lakes, caves, seeds' },
  { id: 'estates', name: 'Goat Estates', x: 0, z: 214, r: 62, accent: '#e8b53c', blurb: 'player houses, gardens, garages' },
  { id: 'tunnels', name: 'The Lost Tunnels', x: -168, z: -196, r: 58, accent: '#cfc3ff', blurb: 'passages, puzzles, vaults' },
  { id: 'creator', name: 'Creator Row', x: 196, z: -164, r: 56, accent: '#7fd7ff', blurb: 'streamer HQs, billboards, lounges' },
];

export const CREW = [
  { name: 'Traystrees50', role: 'FOUNDER', x: 196, z: -150, accent: '#39ff9b', kick: 'https://kick.com/traystrees50' },
  { name: 'MoonbootMurphy', role: 'CREATOR', x: 214, z: -176, accent: '#a06bff', kick: 'https://kick.com/moonbootmurpy' },
  { name: 'Wino87', role: 'CREATOR', x: 178, z: -178, accent: '#e8b53c', kick: 'https://kick.com/wino87' },
  { name: 'Perpertium', role: 'CREATOR', x: 214, z: -142, accent: '#7fd7ff', kick: 'https://kick.com/perpertium' },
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
    default:
      return roll * 1.2;
  }
}

export const onRoad = (x, z) => {
  const ring = Math.abs(Math.hypot(x, z) - 208);
  if (ring < 7) return true;
  const spoke = DISTRICTS.some((d) => {
    const len = Math.hypot(d.x, d.z) || 1;
    const t = Math.max(0, Math.min(1, (x * d.x + z * d.z) / (len * len)));
    const px = d.x * t, pz = d.z * t;
    return Math.hypot(x - px, z - pz) < 6;
  });
  if (spoke) return true;
  return Math.abs(x) < 6 && Math.abs(z) < 208 || Math.abs(z) < 6 && Math.abs(x) < 208;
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
    const R = 208;
    for (let a = 0; a < Math.PI * 2; a += 0.02) {
      const x = Math.cos(a) * R, z = Math.sin(a) * R;
      const r = new THREE.Mesh(new THREE.PlaneGeometry(11, 13), roadMat);
      r.rotation.x = -Math.PI / 2; r.rotation.z = -a;
      r.position.set(x, heightAt(x, z) + 0.05, z);
      put(r, x, z);
    }
  }

  ring();
  for (const d of DISTRICTS) road(0, 0, d.x, d.z, 11);
  road(0, 0, 0, 208, 13);

  /* ---------------- districts ---------------- */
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
  // window strips so towers read as buildings
  {
    const winMat = new THREE.MeshBasicMaterial({ color: '#b8ecff', transparent: true, opacity: 0.5, toneMapped: false });
    for (const c of colliders.slice(0, 320)) {
      if (c.w < 6 || c.h < 8) continue;
      const b = c.mesh;
      for (let k = 1; k < Math.min(7, Math.floor(c.h / 4)); k++) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(c.w * 0.7, 0.5), winMat);
        s.position.set(b.position.x, b.position.y - c.h / 2 + k * 3.3, b.position.z + c.d / 2 + 0.07);
        put(s, b.position.x, b.position.z);
      }
    }
    const lipMat = new THREE.MeshStandardMaterial({ color: '#8d99a5', roughness: 0.9 });
    for (const c of colliders.slice(0, 320)) {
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
