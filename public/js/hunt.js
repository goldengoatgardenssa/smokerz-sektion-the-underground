// The hunt: 12 collectible classes across six rarities, puzzles, challenges, book data.
import * as THREE from 'three';

export const RARITY = {
  common: { label: 'COMMON', color: '#9fb3a6', buds: 5, weight: 42 },
  uncommon: { label: 'UNCOMMON', color: '#7dff8f', buds: 12, weight: 26 },
  rare: { label: 'RARE', color: '#7fd7ff', buds: 28, weight: 16 },
  epic: { label: 'EPIC', color: '#a06bff', buds: 60, weight: 9 },
  legendary: { label: 'LEGENDARY', color: '#e8b53c', buds: 140, weight: 5 },
  mythic: { label: 'MYTHIC', color: '#ff5ea8', buds: 320, weight: 2 },
};

export const TYPES = [
  { id: 'egg', name: 'Mystery Egg', rarity: 'common', hint: 'drops anywhere the ground is soft', build: egg },
  { id: 'bong_mini', name: 'Mini Bong', rarity: 'common', hint: 'street corners and alleys', build: bongMini },
  { id: 'seeds', name: 'Seed Packet', rarity: 'common', hint: 'gardens and lots', build: seeds },
  { id: 'gift', name: 'Mystery Gift Box', rarity: 'uncommon', hint: 'believes in better places than this', build: gift },
  { id: 'bong_gold', name: 'Golden Bong', rarity: 'rare', hint: 'where money moves', build: bongGold },
  { id: 'seeds_gold', name: 'Golden Seeds', rarity: 'rare', hint: 'growers keep them close to home', build: seedsGold },
  { id: 'chest', name: 'Treasure Chest', rarity: 'epic', hint: 'sunken in the woods', build: chest },
  { id: 'goat', name: 'GOAT Statue', rarity: 'epic', hint: 'homage to the founder', build: goatStatue },
  { id: 'diamond', name: 'Purple Diamond', rarity: 'epic', hint: 'the Trap hides them', build: diamond },
  { id: 'trophy', name: 'Secret Trophy', rarity: 'legendary', hint: 'only real ones find this', build: trophy },
  { id: 'bong_legend', name: 'Legendary Bong', rarity: 'legendary', hint: 'vault and tunnels', build: bongLegend },
  { id: 'accessory', name: 'Exclusive Accessory', rarity: 'mythic', hint: 'behind the puzzle door', build: accessory },
];

export const DISTRICT_BIAS = {
  sektion: ['egg', 'bong_mini', 'seeds', 'gift'],
  trap: ['bong_mini', 'diamond', 'gift'],
  green: ['egg', 'chest', 'seeds', 'seeds_gold'],
  estates: ['seeds', 'seeds_gold', 'goat'],
  tunnels: ['bong_legend', 'trophy', 'chest', 'diamond'],
  creator: ['gift', 'goat', 'accessory'],
  docks: ['chest', 'trophy', 'gift', 'bong_mini'],
  bazaar: ['gift', 'egg', 'accessory', 'seeds'],
  arena: ['trophy', 'diamond', 'bong_mini'],
};

/* ---------- geometry ---------- */
const matCache = new Map();
const M = (color, emissive = color, intensity = 0.7) => {
  const k = color + emissive + intensity;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.35, metalness: 0.4 }));
  return matCache.get(k);
};
const GOLD = () => M('#e8b53c', '#8a6413', 0.9);

function egg() { return new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), M('#ffd76b')); }
function bongMini() {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.7, 8), M('#7ef0ff'));
  tube.position.y = 0.35; g.add(tube);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 8), M('#7ef0ff'));
  base.position.y = 0.06; g.add(base);
  return g;
}
function bongGold() {
  const g = bongMini();
  g.traverse((n) => { if (n.material) n.material = GOLD(); });
  g.scale.setScalar(1.25);
  return g;
}
function bongLegend() {
  const g = bongMini();
  g.traverse((n) => { if (n.material) n.material = M('#ff5ea8', '#7a0d44', 1.1); });
  g.scale.setScalar(1.6);
  return g;
}
function seeds() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.12), M('#9dff6b'));
  m.rotation.z = 0.15; return m;
}
function seedsGold() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.14), GOLD());
  m.rotation.z = -0.12; return m;
}
function gift() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), M('#a06bff'));
  g.add(b);
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.1), GOLD());
  rib.position.y = 0.05; g.add(rib);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.54), GOLD());
  rib2.position.y = 0.05; g.add(rib2);
  return g;
}
function chest() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.45), M('#8a5a32'));
  b.position.y = 0.23; g.add(b);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.49), GOLD());
  lid.position.y = 0.53; g.add(lid);
  return g;
}
function goatStatue() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.5), GOLD());
  body.position.y = 0.32; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.28), GOLD());
  head.position.set(0, 0.56, 0.2); g.add(head);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 10, Math.PI), GOLD());
    horn.position.set(s * 0.1, 0.66, 0.14); horn.rotation.set(Math.PI / 2, 0, s * 0.5); g.add(horn);
  }
  return g;
}
function diamond() {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), M('#b9a8ff', '#5a2bbd', 1.2));
  m.scale.set(1, 1.5, 1); return m;
}
function trophy() {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.3, 10), GOLD());
  cup.position.y = 0.42; g.add(cup);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6), GOLD());
  stem.position.y = 0.2; g.add(stem);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.3), M('#1a1a20'));
  base.position.y = 0.04; g.add(base);
  return g;
}
function accessory() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 8, 18), M('#ff5ea8', '#7a0d44', 1.4));
  g.add(ring);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), GOLD());
  gem.position.y = -0.3; g.add(gem);
  return g;
}

const byId = (id) => TYPES.find((t) => t.id === id);

/* ---------- challenge seeds ---------- */
function dayKey(d = new Date()) {
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}
function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day);
  return `w${t.toISOString().slice(0, 10)}`;
}
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = (h ^ str.charCodeAt(i)) * 16777619;
  return Math.abs(h);
}

export function makeChallenges(seedBase) {
  const dk = dayKey(), wk = weekKey();
  const d = hash(seedBase + dk), w = hash(seedBase + wk);
  const dailyType = TYPES[d % TYPES.length];
  const weeklyType = TYPES[w % TYPES.length];
  return {
    daily: { key: dk, typeId: dailyType.id, need: 3 + (d % 3), got: 0, reward: 90, text: `collect ${3 + (d % 3)} ${dailyType.name}` },
    weekly: { key: wk, typeId: weeklyType.id, need: 8 + (w % 6), got: 0, reward: 400, text: `collect ${8 + (w % 6)} ${weeklyType.name} this week` },
  };
}

/* ---------- world spawn ---------- */
export function createHunt({ scene, heightAt, rnd, districts, onDiscover }) {
  const entries = [];
  const vaultDoors = [];
  const puzzle = { total: 0, hit: 0, solved: false };

  function place(typeId, x, z, opts = {}) {
    const t = byId(typeId);
    const mesh = t.build();
    const y = heightAt(x, z) + (opts.lift ?? 0.9);
    mesh.position.set(x, y, z);
    mesh.traverse((n) => { if (n.isMesh) n.castShadow = false; });
    const key = M(RARITY[t.rarity].color, RARITY[t.rarity].color, 1.1);
    mesh.userData = { id: `h${entries.length}`, typeId, rarity: t.rarity, name: t.name, base: y, taken: false, hint: t.hint, hub: key, district: opts.district || '' };
    scene.add(mesh);
    entries.push(mesh);
    return mesh;
  }

  function weightedType(bias) {
    const pool = [];
    const push = (id, n) => { for (let i = 0; i < n; i++) pool.push(id); };
    for (const [r, spec] of Object.entries(RARITY)) {
      for (const t of TYPES.filter((t2) => t2.rarity === r)) push(t.id, spec.weight);
    }
    const biasIds = bias || [];
    for (const b of biasIds) push(b, 70);
    return pool[Math.floor(rnd() * pool.length)];
  }

  // spread the bulk of the hunt across districts, common-weighted
  let made = 0, guard = 0;
  while (made < 150 && guard++ < 20000) {
    const d = districts[Math.floor(rnd() * districts.length)];
    if (!d) break;
    const a = rnd() * Math.PI * 2, r = 8 + rnd() * (d.r - 10);
    const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r;
    const typeId = weightedType(DISTRICT_BIAS[d.id]);
    place(typeId, x, z, { district: d.id });
    made++;
  }

  // hand-placed mythics and legendaries in nasty spots
  const tunnels = districts.find((d) => d.id === 'tunnels');
  const green = districts.find((d) => d.id === 'green');
  const creator = districts.find((d) => d.id === 'creator');
  if (tunnels) {
    place('bong_legend', tunnels.x + 6, tunnels.z - 6, { district: 'tunnels' });
    place('trophy', tunnels.x - 26, tunnels.z + 24, { district: 'tunnels' });
    place('diamond', tunnels.x + 30, tunnels.z + 20, { district: 'tunnels' });
  }
  if (green) place('chest', green.x - 22, green.z + 14, { district: 'green' });
  if (creator) place('goat', creator.x, creator.z + 10, { district: 'creator' });

  // puzzle levers in the tunnels; all three open the mythic stash
  function lever(x, z) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), new THREE.MeshStandardMaterial({ color: '#2a3038', roughness: 0.9 }));
    g.add(base);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6), new THREE.MeshStandardMaterial({ color: '#cfc3ff', emissive: '#4a3a7a', emissiveIntensity: 0.6 }));
    arm.position.y = 0.45; arm.rotation.z = 0.5; g.add(arm);
    g.position.set(x, heightAt(x, z), z);
    g.userData = { on: false, arm };
    scene.add(g);
    puzzle.total++;
    return g;
  }
  if (tunnels) {
    const levers = [
      lever(tunnels.x - 34, tunnels.z - 20),
      lever(tunnels.x + 34, tunnels.z - 30),
      lever(tunnels.x - 10, tunnels.z + 32),
    ];
    vaultDoors.push(...levers);
  }

  function hitLever(g, onSolved) {
    if (g.userData.on) return false;
    g.userData.on = true;
    g.userData.arm.rotation.z = -0.5;
    puzzle.hit++;
    if (puzzle.hit >= puzzle.total && !puzzle.solved) {
      puzzle.solved = true;
      onSolved?.();
    }
    return true;
  }

  function revealStash(cx, cz) {
    const spots = [[cx, cz - 3], [cx + 2.4, cz - 1], [cx - 2.4, cz - 1]];
    const ids = ['accessory', 'bong_legend', 'trophy'];
    spots.forEach(([x, z], i) => {
      const e = place(ids[i], x, z, { district: 'tunnels', lift: 1.1 });
      e.userData.burst = 1;
    });
  }

  return { entries, puzzle, vaultDoors, place, hitLever, revealStash };
}
