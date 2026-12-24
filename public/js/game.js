import * as THREE from 'three';
import { createWorld, DISTRICTS, CREW, HALF, CELL, heightAt, onRoad, districtAt, waterMats } from './world.js';
import { createHunt, makeChallenges, TYPES, RARITY } from './hunt.js';
import { createStory } from './story.js';
import { blank as blankProg, addXp, checkAchievements, MISSIONS, missionById, xpFor, MAX_LEVEL } from './progression.js';
import { loadCommunity, buildCommunity, OFFICIAL } from './community.js';
import { blip, step, ambient, music, click, engine } from '../audio/sfx.js';
import { API, WS_URL } from './api.js';
import * as Auth from './auth.js';
import { createNPCs } from './npcs.js';
import { asphalt as texAsphalt, paving as texPaving } from './textures.js';
const D = (id) => DISTRICTS.find((d) => d.id === id);

/* ============================ SETUP ============================ */
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(innerWidth < 820 ? 1 : Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(320, 24, 16),
  new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })
);
{
  const pos = sky.geometry.attributes.position;
  const col = [];
  const top = new THREE.Color('#123a57');
  const mid = new THREE.Color('#4d93ad');
  const low = new THREE.Color('#c8d8c9');
  for (let i = 0; i < pos.count; i++) {
    const t = clamp(pos.getY(i) / 320, -1, 1);
    const c = t > 0.15 ? mid.clone().lerp(top, clamp((t - 0.15) / 0.8, 0, 1))
                       : low.clone().lerp(mid, clamp((t + 0.35) / 0.5, 0, 1));
    col.push(c.r, c.g, c.b);
  }
  sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}
scene.add(sky);
scene.fog = new THREE.Fog('#9fc0c6', 120, 280);

const camera = new THREE.PerspectiveCamera(innerWidth < 820 ? 76 : 62, innerWidth / innerHeight, 0.1, 500);

const hemi = new THREE.HemisphereLight('#d6f0ff', '#556b4a', 2.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d0', 2.6);
sun.target.position.set(0, 0, 0);
sun.position.set(45, 80, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(innerWidth < 820 ? 1024 : 1536, innerWidth < 820 ? 1024 : 1536);
sun.shadow.bias = -0.0004;
sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
scene.add(sun); scene.add(sun.target);
const fill = new THREE.DirectionalLight('#bcd6ff', 0.55);
fill.position.set(-40, 30, -25);
scene.add(fill);
const neonA = new THREE.PointLight('#39ff9b', 1.5, 40); neonA.position.set(-18, 8, 18); scene.add(neonA);
const neonB = new THREE.PointLight('#a06bff', 1.4, 40); neonB.position.set(22, 8, -20); scene.add(neonB);

addEventListener('resize', () => {
  camera.fov = innerWidth < 820 ? 76 : 62;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ============================ HELPERS ============================ */
let seed = 1337;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const rrange = (a, b) => a + rnd() * (b - a);


const CELLS = CELL;
const world = createWorld(scene, rnd);
const colliders = world.colliders;
world.lots = [];
const blockMat = world.M;
const M = world.M;
const addBox = (mesh, w, d, h) => colliders.push({ mesh, w, d, h });
const HQ = { x: 0, z: -30 };

/* ============================ TERRAIN ============================ */
const terrainGeo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, 128, 128);
terrainGeo.rotateX(-Math.PI / 2);
{
  const pos = terrainGeo.attributes.position;
  const colors = [];
  const cGrass = new THREE.Color('#3d7a44');
  const cCity = new THREE.Color('#575f68');
  const cDirt = new THREE.Color('#6a5b3c');
  const cRock = new THREE.Color('#6f6656');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    const y = pos.getY(i);
    const d = districtAt(x, z);
    const base = d && (d.id === 'sektion' || d.id === 'trap') ? cCity : d && d.id === 'tunnels' ? cRock : y > 3 ? cRock : y < -0.4 ? cDirt : cGrass;
    const c = base.clone();
    c.offsetHSL((rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.14);
    colors.push(c.r, c.g, c.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
}
const terrain = new THREE.Mesh(
  terrainGeo,
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02, flatShading: true })
);
terrain.receiveShadow = true;
scene.add(terrain);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(HALF * 2, HALF * 2),
  new THREE.MeshStandardMaterial({ color: '#123043', transparent: true, opacity: 0.55, roughness: 0.2, metalness: 0.4 })
);
water.rotation.x = -Math.PI / 2;
water.position.y = -2.4;
scene.add(water);

// ground detail
{
  const tuftGeo = new THREE.ConeGeometry(0.22, 0.7, 4);
  const tuftMat = new THREE.MeshStandardMaterial({ color: '#4f9450', roughness: 1, flatShading: true });
  const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, 1400);
  const m = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < 6000 && n < 1400; i++) {
    const x = rrange(-HALF + 4, HALF - 4), z = rrange(-HALF + 4, HALF - 4);
    if (onRoad(x, z)) continue;
    m.makeRotationY(rnd() * 3);
    m.setPosition(x, heightAt(x, z) + 0.3, z);
    inst.setMatrixAt(n++, m);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = true;
  scene.add(inst);
}

const trees = world.swayers;
const rocks = [];

/* ============================ COLLECTIBLES ============================ */
const hunt = createHunt({
  scene, heightAt, rnd, districts: DISTRICTS,
  onDiscover: (e) => toast(`puzzle solved — the stash opened near the vault (${e?.x?.toFixed(0)}, ${e?.z?.toFixed(0)})`),
});
const items = hunt.entries;

const story = createStory({ scene, heightAt, districts: DISTRICTS });
const PLOT_LINES = [
  ['TRAYSTREES50', 'Half the crew is shorted and the manifest went missing in the docks. Get it back and we can trace who lifted it.'],
  ['DOCK CREW', "Manifest is in the BONDED warehouse. Go on, before the cold store thaws."],
  ['BAZAAR DECODER', "This is cypher-locked. Two hundred buds of work. Pay up and it opens."],
  ['TUNNEL RELAY', 'Decoder is live, the mast is dead. Someone wants these tunnels quiet.'],
  ['ARENA KEEPER', 'Nobody runs the Row without the seal. Take it from the pit like everyone else.'],
  ['MOONBOOTMURPHY', "So it was the Row skimming the runs. Seal's mine now. You want a cut or a hideout?"],
];
document.getElementById('findTotal').textContent = items.length;

/* ---------- street npcs + quests ---------- */
const npcSys = createNPCs({ scene, heightAt });
const npcQuest = { npc: null, typeId: null, need: 3, got: 0, reward: 120 };
const npcBox = document.getElementById('npcBox');
const challenges = makeChallenges(localStorage.getItem('sz-id') || 'anon');

/* ---------- audio (see /audio/sfx.js) ---------- */

/* ---------- footstep dust ---------- */
const dustGeo = new THREE.PlaneGeometry(0.4, 0.4);
const dustMat = new THREE.MeshBasicMaterial({ color: '#cfd8c8', transparent: true, opacity: 0.4, depthWrite: false });
const dust = [];
for (let i = 0; i < 22; i++) {
  const m = new THREE.Mesh(dustGeo, dustMat.clone());
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  m.userData.life = 0;
  scene.add(m);
  dust.push(m);
}
let dustIdx = 0;
function puff(pos) {
  const m = dust[dustIdx++ % dust.length];
  m.position.set(pos.x + (rnd() - 0.5) * 0.3, pos.y + 0.06, pos.z + (rnd() - 0.5) * 0.3);
  m.scale.setScalar(0.7 + rnd() * 0.4);
  m.visible = true;
  m.userData.life = 1;
}
function updateDust(dt) {
  for (const m of dust) {
    if (!m.visible) continue;
    m.userData.life -= dt * 1.7;
    if (m.userData.life <= 0) { m.visible = false; continue; }
    m.material.opacity = m.userData.life * 0.35;
    m.scale.multiplyScalar(1 + dt * 1.9);
  }
}

/* ---------- book + map state ---------- */
const huntProgress = { book: {}, found: [], completed: {} };
const prog = blankProg();
prog.progress = {};

function discovered(e) {
  huntProgress.found.push({ id: e.userData.id, typeId: e.userData.typeId, rarity: e.userData.rarity, x: +e.position.x.toFixed(1), z: +e.position.z.toFixed(1), d: e.userData.district, ts: Date.now() });
  huntProgress.book[e.userData.typeId] = (huntProgress.book[e.userData.typeId] || 0) + 1;
  const ch = challenges;
  if (ch.daily.typeId === e.userData.typeId) ch.daily.got++;
  if (ch.weekly.typeId === e.userData.typeId) ch.weekly.got++;
  if (ch.daily.got === ch.daily.need) { state.buds += ch.daily.reward; toast(`DAILY DONE · +${ch.daily.reward} buds`); }
  if (ch.weekly.got === ch.weekly.need) { state.buds += ch.weekly.reward; toast(`WEEKLY DONE · +${ch.weekly.reward} buds`); }
  const totals = TYPES.map((t) => [t.id, items.filter((i) => i.userData.typeId === t.id).length]);
  for (const [id, total] of totals) {
    if (total && (huntProgress.book[id] || 0) === total) {
      huntProgress.completed = huntProgress.completed || {};
      if (!huntProgress.completed[id]) {
        huntProgress.completed[id] = 1;
        state.buds += 150;
        toast(`COLLECTION COMPLETE · ${id.toUpperCase()} · +150 buds`);
      }
    }
  }
}

/* ============================ BRAND: SIGNAGE, GOAT, SMOKE ============================ */
const goldMat = new THREE.MeshStandardMaterial({ color: '#e8b53c', metalness: 0.85, roughness: 0.28, emissive: '#6d4a06', emissiveIntensity: 0.55 });
const goldDark = new THREE.MeshStandardMaterial({ color: '#8a6413', metalness: 0.8, roughness: 0.5 });
const smokeTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, '#ffffff88');
  grad.addColorStop(0.45, '#cfc6ff33');
  grad.addColorStop(1, '#00000000');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

// drifting smoke volumes
{
  const geo = new THREE.BufferGeometry();
  const N = 260;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = rrange(-HALF, HALF);
    pos[i * 3 + 1] = rrange(0.4, 9);
    pos[i * 3 + 2] = rrange(-HALF, HALF);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: smokeTex, size: 16, transparent: true, opacity: 0.34, depthWrite: false, color: '#cfc3ff', blending: THREE.AdditiveBlending });
  const smoke = new THREE.Points(geo, mat);
  smoke.frustumCulled = false;
  scene.add(smoke);
  window.__smoke = smoke;
}

// signage board drawn to a texture
function signTexture(lines, accent = '#39ff9b') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(10, 10, 492, 236);
  g.fillStyle = accent; g.textAlign = 'center';
  g.font = '900 62px ui-sans-serif,sans-serif';
  g.fillText(lines[0], 256, 110);
  g.fillStyle = '#e8b53c'; g.font = '800 30px ui-sans-serif,sans-serif';
  g.fillText(lines[1] || '', 256, 165);
  g.fillStyle = '#8f9a93'; g.font = '700 17px ui-sans-serif,sans-serif';
  g.fillText(lines[2] || '', 256, 205);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function billboard(x, z, rotY, lines, accent) {
  const mat = new THREE.MeshBasicMaterial({ map: signTexture(lines, accent), toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5), mat);
  m.position.set(x, 7.6, z); m.rotation.y = rotY;
  scene.add(m);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(11.6, 6.1, 0.3), goldDark);
  frame.position.copy(m.position); frame.rotation.y = rotY; frame.position.z += Math.cos(rotY) < 0 ? 0.2 : -0.2;
  scene.add(frame);
  const glow = new THREE.PointLight(accent, 1.1, 22);
  glow.position.set(x, 7, z + (Math.cos(rotY) < 0 ? 2 : -2));
  scene.add(glow);
}

billboard(-26, 4, Math.PI * 0.5, ['SMOKERZ', 'SEKTION', 'ENTER THE UNDERGROUND'], '#a06bff');
billboard(26, -10, -Math.PI * 0.5, ['SELFMADE', 'WELCOME CODE', 'THE UNDERGROUND'], '#39ff9b');
billboard(0, 34, 0, ['TRAYS TREES', 'FOUNDER', 'KICK.COM/TRAYSTREES50'], '#e8b53c');

// GOAT mascot statue at the HQ
{
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.9, 1.1, 6), new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.9 }));
  plinth.position.y = 0.55; plinth.castShadow = true; g.add(plinth);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 4.2), goldMat); base.position.y = 2.1; base.castShadow = true; g.add(base);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 1.5), goldMat); neck.position.set(0, 3.5, 1.7); g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.3, 1.9), goldMat); head.position.set(0, 4.5, 2.3); head.castShadow = true; g.add(head);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.9), goldMat); muzzle.position.set(0, 4.25, 3.2); g.add(muzzle);
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 8, 16, Math.PI * 1.1), goldMat);
    horn.position.set(sx * 0.62, 5.15, 2.0); horn.rotation.set(Math.PI * 0.5, 0, sx * 0.5); g.add(horn);
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, 0.16), goldDark);
    ear.position.set(sx * 0.85, 4.85, 1.9); g.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: '#39ff9b' }));
    eye.position.set(sx * 0.42, 4.62, 3.02); g.add(eye);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.5, 0.42), goldDark);
      leg.position.set(sx * 0.85, 1.25, sz * 1.2); g.add(leg);
    }
  }
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 6), goldDark);
  beard.position.set(0, 3.7, 3.3); beard.rotation.x = Math.PI; g.add(beard);
  g.position.set(HQ.x, 0, HQ.z + 12);
  g.rotation.y = Math.PI;
  scene.add(g);
  addBox(g, 6, 6, 5);
  const spot = new THREE.SpotLight('#ffe9a8', 22, 26, 0.6, 0.5);
  spot.position.set(HQ.x, 12, HQ.z + 14); spot.target.position.set(HQ.x, 3, HQ.z + 12);
  scene.add(spot); scene.add(spot.target);
}


/* ============================ STREET DRESSING ============================ */
const contact = [];
{
  const lampPost = new THREE.MeshStandardMaterial({ color: '#20262b', roughness: 0.7, metalness: 0.4 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8' });
  const poolMat = new THREE.MeshBasicMaterial({ color: '#ffdf94', transparent: true, opacity: 0.075, depthWrite: false });
  const poolGeo = new THREE.CircleGeometry(2.6, 16);

  for (let z = -66; z <= 62; z += 13) {
    for (const sx of [-8.4, 8.4]) {
      const dir = -Math.sign(sx);
      const y0 = heightAt(sx, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 8), lampPost);
      base.position.set(sx, y0 + 0.11, z); scene.add(base);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 4.4, 8), lampPost);
      post.position.set(sx, y0 + 2.3, z);
      scene.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 0.09), lampPost);
      arm.position.set(sx + dir * 0.42, y0 + 4.46, z);
      scene.add(arm);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.3, 8, 1, true), lampPost);
      shade.position.set(sx + dir * 0.82, y0 + 4.3, z);
      scene.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), bulbMat);
      bulb.position.set(sx + dir * 0.82, y0 + 4.16, z);
      scene.add(bulb);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(2.2, 4.1, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#ffe1a0', transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false })
      );
      cone.position.set(sx + dir * 0.88, y0 + 2.1, z);
      scene.add(cone);
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(sx + dir * 0.9, y0 + 0.05, z);
      scene.add(pool);
      addBox(post, 0.4, 0.4, 4.4);
      contact.push([sx, y0, z, 0.6]);
    }
  }

  // benches, bins, planters along the sidewalks
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6a4a2c', roughness: 0.9 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.6, metalness: 0.5 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3f8a45', roughness: 0.9 });
  for (let z = -52; z <= 52; z += 17) {
    for (const sx of [-11, 11]) {
      const bz = z + 5.5;
      const by = heightAt(sx, bz);
      for (let s = 0; s < 3; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.16), woodMat);
        slat.position.set(sx, by + 0.6, bz - 0.2 + s * 0.2);
        scene.add(slat);
      }
      for (let s = 0; s < 2; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.13, 0.07), woodMat);
        slat.position.set(sx, by + 0.86 + s * 0.18, bz - Math.sign(sx) * 0.28);
        scene.add(slat);
      }
      for (const lx of [-0.9, 0.9]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.6, 0.5), metalMat);
        leg.position.set(sx + lx, by + 0.3, bz);
        scene.add(leg);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.46), metalMat);
        arm.position.set(sx + lx, by + 0.72, bz);
        scene.add(arm);
      }
      addBox({ position: new THREE.Vector3(sx, by, bz) }, 2.1, 0.6, 0.75);
      contact.push([sx, by, bz, 1.5]);
    }
  }
  for (let z = -47; z <= 47; z += 23) {
    for (const sx of [-10.6, 10.6]) {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.9, 8), metalMat);
      bin.position.set(sx, heightAt(sx, z) + 0.45, z);
      scene.add(bin);
      const tx = sx + Math.sign(sx) * 1.7, tz = z + 3, ty = heightAt(tx, tz);
      const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.6, 10), woodMat);
      tub.position.set(tx, ty + 0.3, tz);
      scene.add(tub);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 12), woodMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(tx, ty + 0.6, tz);
      scene.add(rim);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 10), new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 1 }));
      soil.position.set(tx, ty + 0.6, tz);
      scene.add(soil);
      for (let b = 0; b < 3; b++) {
        const bush = new THREE.Mesh(new THREE.ConeGeometry(0.26 - b * 0.05, 0.7 + b * 0.25, 6), leafMat);
        bush.position.set(tx + (rnd() - 0.5) * 0.3, ty + 0.9 + b * 0.25, tz + (rnd() - 0.5) * 0.3);
        scene.add(bush);
      }
      addBox(tub, 1.1, 1.1, 1.4);
      contact.push([tx, ty, tz, 0.9]);
    }
  }

  // overhead cables between the lamp posts
  const cableMat = new THREE.MeshBasicMaterial({ color: '#14181c' });
  for (let z = -60; z <= 60; z += 26) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 17, 4), cableMat);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(0, 6.2, z);
    scene.add(cable);
  }

  // lit windows stepped up the near buildings so the avenue reads at night
  const winMat = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
  const winMatCool = new THREE.MeshBasicMaterial({ color: '#9fd8ff' });
  for (const c of colliders) {
    const p = c.mesh.position;
    if (!p || Math.abs(p.x) > 26 || Math.abs(p.z) > 74) continue;
    if (c.h < 6 || c.w < 4) continue;
    const side = Math.sign(p.x) || 1;
    const rows = Math.min(6, Math.floor(c.h / 3));
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < 3; k++) {
        if (rnd() > 0.62) continue;
        const ww = 0.9 + rnd() * 0.7, wh = 1.15 + rnd() * 0.9;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), rnd() > 0.78 ? winMatCool : winMat);
        win.position.set(p.x - side * (c.w / 2 + 0.03), 2.6 + r * 2.7, p.z - c.d / 2 + 1.3 + k * 2.2);
        win.rotation.y = -side * Math.PI / 2;
        win.material = win.material.clone();
        win.material.color.offsetHSL(0, 0, (rnd() - 0.5) * 0.14);
        scene.add(win);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.16, wh + 0.16, 0.06), new THREE.MeshStandardMaterial({ color: '#0d1114', roughness: 0.9 }));
        frame.position.set(p.x - side * (c.w / 2 + 0.005), 2.6 + r * 2.7, p.z - c.d / 2 + 1.3 + k * 2.2);
        scene.add(frame);

    // ground floor: awning, door, ac unit
    if (c.h > 5 && rnd() > 0.35) {
      const awMat = new THREE.MeshStandardMaterial({ color: rnd() > 0.5 ? '#8c2f3f' : '#245c46', roughness: 0.95 });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.5), awMat);
      awning.position.set(p.x - side * (c.w / 2 + 0.7), 2.9, p.z + c.d / 2 - 2.2);
      awning.rotation.z = side * 0.14;
      awning.castShadow = true;
      scene.add(awning);
      const valance = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.34, 0.08), awMat);
      valance.position.set(p.x - side * (c.w / 2 + 1.42), 2.62, p.z + c.d / 2 - 2.2);
      scene.add(valance);
    }
    if (rnd() > 0.5) {
      const doorMat = new THREE.MeshStandardMaterial({ color: '#1b2024', roughness: 0.7, metalness: 0.3 });
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.1), doorMat);
      door.position.set(p.x - side * (c.w / 2 + 0.02), 1.1, p.z - c.d / 2 + 3.4);
      scene.add(door);
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshStandardMaterial({ color: '#d8b25a', metalness: 0.8, roughness: 0.3 }));
      handle.position.set(p.x - side * (c.w / 2 + 0.1), 1.1, p.z - c.d / 2 + 3.9);
      scene.add(handle);
    }
    if (c.h > 9 && rnd() > 0.45) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.42), new THREE.MeshStandardMaterial({ color: '#8d959b', roughness: 0.8, metalness: 0.35 }));
      ac.position.set(p.x - side * (c.w / 2 + 0.22), 4.6, p.z + c.d / 2 - 4.6);
      ac.castShadow = true;
      scene.add(ac);
      const grille = new THREE.Mesh(new THREE.CircleGeometry(0.19, 10), new THREE.MeshStandardMaterial({ color: '#2b3238', roughness: 0.9 }));
      grille.position.set(p.x - side * (c.w / 2 + 0.44), 4.6, p.z + c.d / 2 - 4.6);
      grille.rotation.y = -side * Math.PI / 2;
      scene.add(grille);
    }
    // roof parapet
    const par = new THREE.Mesh(new THREE.BoxGeometry(c.w + 0.3, 0.42, c.d + 0.3), new THREE.MeshStandardMaterial({ color: '#3a4249', roughness: 0.95 }));
    par.position.set(p.x, c.h + 0.2, p.z);
    scene.add(par);
      }
    }
  }
}


/* ============================ PAVEMENT, CURBS, TREES ============================ */
{
  const curbMat = new THREE.MeshStandardMaterial({ color: '#9aa2a8', roughness: 0.85 });
  const walkMat = new THREE.MeshStandardMaterial({ map: texPaving(), color: '#b9c0c6', roughness: 0.95 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 });
  const leafA = new THREE.MeshStandardMaterial({ color: '#2f6b35', roughness: 1, flatShading: true });
  const leafB = new THREE.MeshStandardMaterial({ color: '#3f8a45', roughness: 1, flatShading: true });

  // sidewalks + curbs flanking the avenue
  for (const sx of [-9.6, 9.6]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 150), walkMat);
    walk.position.set(sx, 0.12, -3);
    walk.receiveShadow = true;
    scene.add(walk);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 150), curbMat);
    curb.position.set(sx - Math.sign(sx) * 1.66, 0.17, -3);
    scene.add(curb);
  }

  // zebra crossing + stop line at the plaza mouth
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(15, 150), new THREE.MeshStandardMaterial({ map: texAsphalt(), color: '#b9c0c6', roughness: 0.95 }));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, 0.015, -3);
  asphalt.receiveShadow = true;
  scene.add(asphalt);
  const paint = new THREE.MeshBasicMaterial({ color: '#f4f7ee' });
  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.04, 0.5), paint);
    stripe.position.set(0, 0.05, 8 + i * 1.45);
    scene.add(stripe);
  }

  // street trees: instanced so 40+ trees cost four draw calls
  const spots = [];
  for (let z = -60; z <= 58; z += 19) for (const sx of [-12.6, 12.6]) spots.push([sx, z]);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 6);
  const leafGeo = new THREE.IcosahedronGeometry(1.05, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const crowns = new THREE.InstancedMesh(leafGeo, leafA, spots.length * 2);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const mtx = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  spots.forEach(([sx, z], i) => {
    const y = heightAt(sx, z);
    mtx.compose(new THREE.Vector3(sx, y + 1.2, z), quat, new THREE.Vector3(1, 1, 1));
    trunks.setMatrixAt(i, mtx);
    for (let c = 0; c < 2; c++) {
      mtx.compose(
        new THREE.Vector3(sx + (rnd() - 0.5) * 0.6, y + 3 + c * 0.8, z + (rnd() - 0.5) * 0.6),
        quat,
        new THREE.Vector3(1 - c * 0.25, 1 - c * 0.15, 1 - c * 0.25)
      );
      crowns.setMatrixAt(i * 2 + c, mtx);
    }
    addBox({ position: new THREE.Vector3(sx, y, z) }, 0.5, 0.5, 3);
    contact.push([sx, y, z, 1.3]);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  scene.add(trunks, crowns);

  // contact shadows: one instanced disc per prop
  const blobGeo = new THREE.CircleGeometry(0.5, 12);
  const blobMat = new THREE.MeshBasicMaterial({ color: '#050708', transparent: true, opacity: 0.28, depthWrite: false });
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, contact.length);
  const bq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  contact.forEach(([x, y, z, s], i) => {
    mtx.compose(new THREE.Vector3(x, y + 0.03, z), bq, new THREE.Vector3(s, s, s));
    blobs.setMatrixAt(i, mtx);
  });
  blobs.instanceMatrix.needsUpdate = true;
  scene.add(blobs);
}

/* ============================ TIME OF DAY + WEATHER ============================ */
const skyState = { t: 0.32, rain: 0, wind: 1 };
let skyTick = 0;
const SKY_KEYS = [
  { t: 0.0, top: '#0a1626', mid: '#183049', low: '#25404f', sun: '#8fb8ff', sunI: 0.25, hemi: 0.7 },
  { t: 0.25, top: '#123a57', mid: '#5f9ec0', low: '#c8d8c9', sun: '#fff0d0', sunI: 2.4, hemi: 2.1 },
  { t: 0.5, top: '#1b6ea0', mid: '#7cc0dd', low: '#d9e6d4', sun: '#fff6e0', sunI: 3.0, hemi: 2.4 },
  { t: 0.75, top: '#12203a', mid: '#4a6f96', low: '#b3877a', sun: '#ffcf9a', sunI: 1.5, hemi: 1.4 },
  { t: 1.0, top: '#0a1626', mid: '#183049', low: '#25404f', sun: '#8fb8ff', sunI: 0.25, hemi: 0.7 },
];
function skyLerp(t) {
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
    if (t >= a.t && t <= b.t) {
      const k = (t - a.t) / (b.t - a.t);
      return {
        top: new THREE.Color(a.top).lerp(new THREE.Color(b.top), k),
        mid: new THREE.Color(a.mid).lerp(new THREE.Color(b.mid), k),
        low: new THREE.Color(a.low).lerp(new THREE.Color(b.low), k),
        sun: new THREE.Color(a.sun).lerp(new THREE.Color(b.sun), k),
        sunI: lerp(a.sunI, b.sunI, k), hemi: lerp(a.hemi, b.hemi, k),
      };
    }
  }
  return null;
}
function paintSky() {
  const s = skyLerp(skyState.t);
  if (!s) return;
  const pos = sky.geometry.attributes.position;
  const col = sky.geometry.attributes.color;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = clamp(pos.getY(i) / 320, -1, 1);
    c.copy(h > 0.15 ? s.mid.clone().lerp(s.top, clamp((h - 0.15) / 0.8, 0, 1)) : s.low.clone().lerp(s.mid, clamp((h + 0.35) / 0.5, 0, 1)));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  sun.color.copy(s.sun);
  sun.intensity = s.sunI;
  hemi.intensity = s.hemi;
  scene.fog.color.copy(s.low).lerp(new THREE.Color('#0a0f14'), 0.35);
  renderer.toneMappingExposure = 0.9 + skyState.t * 0.25;
}

// rain
const rainGeo = new THREE.BufferGeometry();
{
  const N = 1600;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = rrange(-40, 40); pos[i * 3 + 1] = rrange(0, 40); pos[i * 3 + 2] = rrange(-40, 40);
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
}
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: '#cfe6ff', size: 0.18, transparent: true, opacity: 0.55 }));
rain.visible = false;
scene.add(rain);

/* ============================ INTERIORS + SHOPS ============================ */
const INTERIOR_Y = -320;
const interiors = [];
const SHOP_STOCK = [
  { id: 'seeds', label: 'SEED PACK', price: 40 },
  { id: 'wood', label: 'WOOD x5', price: 25 },
  { id: 'glass', label: 'GLASS x3', price: 45 },
  { id: 'neon', label: 'NEON x2', price: 70 },
  { id: 'seeds_gold', label: 'GOLD SEED', price: 130 },
  { id: 'glass', label: 'GLASS x5', price: 70 },
  { id: 'neon', label: 'NEON x4', price: 120 },
  { id: 'wood', label: 'WOOD x10', price: 45 },
];
function buildInterior(i, kind, name) {
  const g = new THREE.Group();
  const x = i * 60;
  g.position.set(x, INTERIOR_Y, 0);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(26, 0.4, 26), new THREE.MeshStandardMaterial({ color: '#39424c', roughness: 0.95 }));
  floor.receiveShadow = true; g.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: kind === 'arcade' || kind === 'lounge' ? '#2c2140' : '#333a41', roughness: 0.95 });
  for (const [wx, wz, ww, wd] of [[0, -13, 26, 1], [-13, 0, 1, 26], [13, 0, 1, 26]]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 7, wd), wallMat);
    w.position.set(wx, 3.5, wz); w.castShadow = true; g.add(w);
  }
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(26, 0.4, 26), new THREE.MeshStandardMaterial({ color: '#171c21', roughness: 1 }));
  ceil.position.y = 7; g.add(ceil);
  const lamp = new THREE.PointLight(kind === 'arcade' ? '#c9a0ff' : '#b9ffd8', 6, 30);
  lamp.position.set(0, 5.6, 0); g.add(lamp);

  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 3),
    new THREE.MeshBasicMaterial({ map: (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const cx = c.getContext('2d');
      cx.fillStyle = '#07090b'; cx.fillRect(0, 0, 512, 128);
      cx.fillStyle = '#39ff9b'; cx.font = '900 52px ui-sans-serif,sans-serif'; cx.textAlign = 'center';
      cx.fillText(name.toUpperCase().slice(0, 18), 256, 82);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })(), toneMapped: false })
  );
  label.position.set(0, 4.6, -12.4); g.add(label);

  // counter / desks
  const counter = new THREE.Mesh(new THREE.BoxGeometry(9, 1.1, 1.6), new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 0.9 }));
  counter.position.set(0, 0.75, -6); counter.castShadow = true; g.add(counter);

  // exit door trigger at the front
  const exit = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ color: '#39ff9b', transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
  exit.position.set(0, 1.6, 12.6); g.add(exit);

  const propMat = new THREE.MeshStandardMaterial({ color: '#6b6a5c', roughness: 0.85 });
  const addProp = (px, pz, w, h, d, mat = propMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(px, h / 2 + 0.2, pz); m.castShadow = true; g.add(m);
    return m;
  };
  if (kind === 'arcade' || kind === 'lounge') {
    for (let k = 0; k < 5; k++) addProp(-10 + k * 5, -11, 1.6, 2.4, 1.2, k % 2 ? M.neon : M.violet);
    addProp(8, 4, 3, 1.4, 3);
  } else if (kind === 'house' || kind === 'apartment') {
    addProp(-7, -4, 5, 1.1, 2.4, M.wood);
    addProp(7, -8, 3.4, 2.2, 2.4, M.dark);
    addProp(0, 2, 4, 0.8, 2, M.wood);
  } else if (kind === 'vault') {
    for (let k = 0; k < 6; k++) addProp(-9 + (k % 3) * 8, -8 + Math.floor(k / 3) * 6, 2.2, 1.8, 2.2, M.gold);
  } else if (kind === 'studio') {
    addProp(-8, -9, 6, 2.6, 1), addProp(6, 2, 4, 1.2, 3, M.glass);
    const l = new THREE.PointLight('#a06bff', 3, 18); l.position.set(0, 5.4, -2); g.add(l);
  } else if (kind === 'shop') {
    // shelving along the back with stock, counter, stools, price cards
    for (let k = 0; k < 4; k++) {
      const sx = -10 + k * 6.5;
      addProp(sx, -11, 5, 3.2, 1, M.wood);
      addProp(sx, -10.55, 4.6, 0.3, 2.6, M.dark);
      for (let r = 0; r < 3; r++) {
        addProp(sx, -10.1, 4.4, 0.14, 0.62, M.wood).position.y = 0.9 + r * 0.8;
        for (let it = 0; it < 3; it++) {
          addProp(sx - 1.4 + it * 1.4, -10.05, 0.36, 0.36, 0.36, r % 2 ? M.neon : M.gold).position.y = 1.1 + r * 0.8;
        }
      }
    }
    addProp(0, -4.5, 9, 1.15, 1.6, M.gold);
    for (let k = -2; k <= 2; k++) {
      addProp(k * 2.2, -2.2, 0.5, 0.5, 1.05, M.dark);
      addProp(k * 2.2, -2.2, 0.62, 0.62, 0.1, M.gold).position.y = 1.1;
    }
    const sh = new THREE.PointLight('#ffe9a8', 4, 16); sh.position.set(0, 5, -5); g.add(sh);
    const sh2 = new THREE.PointLight('#39ff9b', 2.2, 12); sh2.position.set(0, 4, 3); g.add(sh2);
  } else if (kind === 'hq') {
    // trophy wall: plinths with gold, plus a founder banner
    addProp(0, -8, 10, 1.2, 3, M.gold);
    addProp(-8, -4, 3, 2, 1.4, M.dark);
    for (let k = 0; k < 4; k++) {
      addProp(-9 + k * 3, -10.6, 1.1, 1.1, 1.2, M.dark);
      addProp(-9 + k * 3, -10.6, 0.5, 0.5, 1.1, M.gold).position.y = 1.5;
    }
    const glow = new THREE.PointLight('#39ff9b', 2.4, 14); glow.position.set(0, 4.4, -6); g.add(glow);
  } else if (kind === 'office') {
    addProp(0, -9, 8, 1.2, 2.4, M.wood);
    addProp(7, -5, 2.4, 2.4, 2.4, M.dark);
  } else if (kind === 'garage') {
    addProp(-8, -8, 5, 1.6, 3, M.dark); addProp(8, -8, 4, 2.2, 3, M.dark);
    const l = new THREE.PointLight('#e8b53c', 2.4, 20); l.position.set(0, 5.4, 0); g.add(l);
  } else if (kind === 'warehouse') {
    for (let i = 0; i < 10; i++) addProp(-9 + (i % 5) * 4.4, -6 + Math.floor(i / 5) * 5, 3, 3, 1.6 + (i % 3), M.wood);
    addProp(0, -9, 9, 1.4, 3, M.dark);
    const l = new THREE.PointLight('#ffb46b', 3, 22); l.position.set(0, 5.6, -2); g.add(l);
  } else if (kind === 'arena') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      addProp(Math.cos(a) * 9, Math.sin(a) * 9, 1.4, 1.4, 1.1, M.rock);
    }
    addProp(0, -9, 7, 1.2, 2.6, M.gold);
    const l = new THREE.PointLight('#ff6b6b', 3.2, 26); l.position.set(0, 6, 0); g.add(l);
  }
  const room = { group: g, x, kind, name };
  interiors.push(room);
  return room;
}
['apartment', 'shop', 'shop', 'arcade', 'lounge', 'vault', 'house', 'office', 'studio', 'hq', 'garage', 'warehouse', 'arena'].forEach((k, i) => { const r = buildInterior(i, k, k); if (k === 'shop') r.stock = i % SHOP_STOCK.length; });

let inside = null;
const fadeEl = document.createElement('div');
fadeEl.style.cssText = 'position:fixed;inset:0;background:#050607;opacity:0;pointer-events:none;transition:.28s;z-index:5';
document.body.appendChild(fadeEl);

function enterInterior(door) {
  const idx = ['apartment', 'shop', 'shop', 'arcade', 'lounge', 'vault', 'house', 'office', 'studio', 'hq', 'garage', 'warehouse', 'arena'].indexOf(door.kind);
  const room = interiors[Math.max(0, idx)] || interiors[0];
  fadeEl.style.opacity = '1';
  setTimeout(() => {
    inside = room;
    scene.add(room.group);
    if (door.kind === 'shop' && typeof door.stock === 'number') { room.stock = door.stock; room.name = door.name || room.name; }
    player.pos.set(room.x, INTERIOR_Y + 0.4, 6);
    player.vel.set(0, 0, 0);
    rig.position.copy(player.pos);
  footBlob.position.set(player.pos.x, heightAt(player.pos.x, player.pos.z) + 0.03, player.pos.z);
  footBlob.scale.setScalar(player.onGround ? 1 : 0.7);
    camYaw = 0;
    fadeEl.style.opacity = '0';
    toast(room.name.toUpperCase());
  }, 280);
}
function leaveInterior() {
  fadeEl.style.opacity = '1';
  setTimeout(() => {
    const back = 4 + Math.random() * 2;
    if (inside?.kind === 'hq') player.pos.set(0, heightAt(0, -19), -19 + back);
    else player.pos.set(player.pos.x, 0, 0);
    // return to the street nearest the district the room belongs to
    const d = DISTRICTS[['apartment', 'shop', 'arcade', 'lounge', 'vault', 'house', 'office', 'studio', 'hq', 'garage'].indexOf(inside.kind)] ? DISTRICTS[0] : DISTRICTS[0];
    player.pos.set(inside.x * 0.02 + 4, heightAt(4, 20), 20 + back);
    if (inside?.group) scene.remove(inside.group);
    inside = null;
    fadeEl.style.opacity = '0';
  }, 260);
}
function interiorBounds() {
  if (!inside) return;
  const lx = player.pos.x - inside.x;
  player.pos.x = inside.x + clamp(lx, -12, 11);
  player.pos.z = clamp(player.pos.z, -12.2, 12.2);
  player.pos.y = INTERIOR_Y + 0.4;
}

/* ============================ PLAYER ============================ */
const state = { week: { mult: 1, kind: '', label: '' }, ach: {}, visited: {},
  id: localStorage.getItem('sz-id') || 'p' + Math.random().toString(36).slice(2, 9),
  name: '', buds: 0, collected: [], inventory: {}, missions: {}, cosmetics: { hoodie: '#39ff9b', pants: '#2a3138', sneakers: '#f2f4f0', hat: 'cap', chain: false, glasses: false, pack: true, goat: false },
  inCar: null, buildMode: false, playing: false, blocks: [],
};
localStorage.setItem('sz-id', state.id);
Object.defineProperty(state, 'book', { get: () => huntProgress.book });
Object.defineProperty(state, 'found', { get: () => huntProgress.found });
state.completed = {};

const rig = new THREE.Group();
const skinMat = new THREE.MeshStandardMaterial({ color: '#c98d63', roughness: 0.8 });
const bodyMat = new THREE.MeshStandardMaterial({ color: '#39ff9b', roughness: 0.8 });
const pantsMat = new THREE.MeshStandardMaterial({ color: '#2a3138', roughness: 0.9 });
const shoeMat = new THREE.MeshStandardMaterial({ color: '#f2f4f0', roughness: 0.7 });
const goldMatC = new THREE.MeshStandardMaterial({ color: '#e8b53c', metalness: 0.8, roughness: 0.3 });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
const faceMat = new THREE.MeshStandardMaterial({ color: '#12161a', roughness: 0.55 });

// juggalo face paint: flat white-out with black mask geometry, drawn to canvas
const paintCache = new Map();
function paintTexture(style) {
  if (paintCache.has(style)) return paintCache.get(style);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#f7f1e4';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#12161a';
  if (style === 'mask') {
    x.beginPath(); x.moveTo(34, 34); x.lineTo(58, 46); x.lineTo(34, 58); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(94, 34); x.lineTo(70, 46); x.lineTo(94, 58); x.closePath(); x.fill();
    x.fillRect(30, 66, 68, 4);
    x.beginPath(); x.ellipse(64, 102, 26, 14, 0, 0, Math.PI); x.fill();
    x.fillStyle = '#f7f1e4'; x.fillRect(48, 104, 32, 6);
  } else if (style === 'cross') {
    x.fillRect(56, 16, 16, 96); x.fillRect(16, 44, 96, 14);
  } else if (style === 'teeth') {
    x.fillRect(24, 74, 80, 30);
    x.fillStyle = '#f7f1e4';
    for (let i = 0; i < 6; i++) x.fillRect(28 + i * 13, 74, 5, 30);
  } else if (style === 'dots') {
    for (let i = 0; i < 16; i++) {
      x.beginPath(); x.arc(20 + (i % 4) * 30, 24 + Math.floor(i / 4) * 26, 5, 0, Math.PI * 2); x.fill();
    }
  } else if (style === 'blaze') {
    x.beginPath(); x.moveTo(20, 118); x.lineTo(44, 30); x.lineTo(64, 62); x.lineTo(84, 30); x.lineTo(108, 118); x.closePath(); x.fill();
    x.fillStyle = '#f7f1e4';
    x.beginPath(); x.moveTo(38, 118); x.lineTo(52, 62); x.lineTo(64, 84); x.lineTo(76, 62); x.lineTo(90, 118); x.closePath(); x.fill();
  }
  x.fillStyle = '#c42a2c';
  x.beginPath(); x.ellipse(64, 96, 20, 6, 0, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  paintCache.set(style, t);
  return t;
}
const soleMat = new THREE.MeshStandardMaterial({ color: '#c9cec7', roughness: 0.95 });
const armMat = new THREE.MeshStandardMaterial({ color: '#0f7a4a', roughness: 0.85 });
const metalSmall = new THREE.MeshStandardMaterial({ color: '#cfd6d0', metalness: 0.7, roughness: 0.35 });

// torso: hoodie body, hood roll, chest pocket, drawstrings
const torso = box(0.62, 0.74, 0.36, bodyMat, 0, 1.06, 0);
rig.add(torso);
rig.add(box(0.66, 0.13, 0.4, bodyMat, 0, 1.44, -0.01));      // hood roll
rig.add(box(0.3, 0.16, 0.02, bodyMat, 0, 0.9, 0.185));        // pocket
rig.add(box(0.05, 0.06, 0.34, pantsMat, 0, 0.7, 0));          // hem
for (const sx of [-0.1, 0.1]) {
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4), soleMat);
  string.position.set(sx, 1.36, 0.19);
  rig.add(string);
}

// head: cube with jaw, ears, eyes, brows, nose
const head = box(0.46, 0.44, 0.42, skinMat, 0, 1.83, 0);
rig.add(head);
rig.add(box(0.4, 0.1, 0.38, skinMat, 0, 1.63, 0));            // jaw
for (const sx of [-0.25, 0.25]) rig.add(box(0.05, 0.12, 0.1, skinMat, sx, 1.8, 0)); // ears
const facePaint = new THREE.Mesh(
  new THREE.PlaneGeometry(0.45, 0.43),
  new THREE.MeshBasicMaterial({ map: paintTexture('mask'), transparent: true, toneMapped: false })
);
facePaint.position.set(0, 1.845, 0.213);
rig.add(facePaint);
for (const sx of [-0.1, 0.1]) {
  rig.add(box(0.09, 0.07, 0.03, faceMat, sx, 1.87, 0.215));   // eyes
  rig.add(box(0.11, 0.03, 0.02, pantsMat, sx, 1.94, 0.215));  // brows
}
rig.add(box(0.08, 0.09, 0.06, skinMat, 0, 1.78, 0.23));       // nose
rig.add(box(0.18, 0.03, 0.02, faceMat, 0, 1.68, 0.215));      // mouth
// hair cap under the hats
rig.add(box(0.49, 0.12, 0.45, pantsMat, 0, 2.03, 0));

// arms pivot at the shoulder, legs at the hip
const armGeo = new THREE.BoxGeometry(0.16, 0.52, 0.18);
armGeo.translate(0, -0.26, 0);
const armL = new THREE.Mesh(armGeo, armMat);
armL.position.set(-0.38, 1.4, 0); armL.castShadow = true; rig.add(armL);
const armR = armL.clone(); armR.position.x = 0.38; rig.add(armR);
rig.add(box(0.13, 0.14, 0.15, skinMat, -0.38, 0.86, 0.01));   // hands
rig.add(box(0.13, 0.14, 0.15, skinMat, 0.38, 0.86, 0.01));
rig.add(box(0.19, 0.12, 0.2, bodyMat, -0.38, 1.38, 0));      // shoulder caps
rig.add(box(0.19, 0.12, 0.2, bodyMat, 0.38, 1.38, 0));

const legGeo = new THREE.BoxGeometry(0.21, 0.52, 0.22);
legGeo.translate(0, -0.26, 0);
const legL = new THREE.Mesh(legGeo, pantsMat);
legL.position.set(-0.16, 0.7, 0); legL.castShadow = true; rig.add(legL);
const legR = legL.clone(); legR.position.x = 0.16; rig.add(legR);

const shoeGeo = new THREE.BoxGeometry(0.24, 0.13, 0.42);
const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
shoeL.position.set(-0.16, 0.07, 0.06); shoeL.castShadow = true; rig.add(shoeL);
const shoeR = shoeL.clone(); shoeR.position.x = 0.16; rig.add(shoeR);
rig.add(box(0.25, 0.05, 0.44, soleMat, -0.16, 0.025, 0.06));  // soles
rig.add(box(0.25, 0.05, 0.44, soleMat, 0.16, 0.025, 0.06));
for (const sx of [-0.16, 0.16]) {
  for (let i = 0; i < 3; i++) rig.add(box(0.16, 0.02, 0.02, metalSmall, sx, 0.13, 0.12 + i * 0.07)); // laces
}

const hatGroup = new THREE.Group();
hatGroup.position.y = 2.12;
const capMesh = box(0.52, 0.17, 0.5, bodyMat, 0, 0.02, 0);
capMesh.add(box(0.5, 0.06, 0.26, bodyMat, 0, -0.02, 0.32));
const bandanaMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.52), new THREE.MeshStandardMaterial({ color: '#c42a2c', roughness: 0.9 }));
bandanaMesh.position.y = -0.02;
bandanaMesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.06), new THREE.MeshStandardMaterial({ color: '#c42a2c', roughness: 0.9 })).translateZ(-0.28));
const dcapMesh = capMesh.clone();
dcapMesh.material = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.85 });
const dLetter = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.14), new THREE.MeshBasicMaterial({ map: paintTexture('dots'), transparent: true }));
dLetter.position.set(0, 0.01, 0.253); dcapMesh.add(dLetter);
const beanieMesh = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), pantsMat);
beanieMesh.position.y = -0.04; beanieMesh.castShadow = true;
const crownMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.16, 6), goldMatC);
const hornL = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12, Math.PI), goldMatC);
hornL.position.set(-0.2, 0.06, 0); hornL.rotation.set(Math.PI / 2, 0, 0.5);
const hornR = hornL.clone(); hornR.position.x = 0.2; hornR.rotation.z = -0.5;
hatGroup.add(capMesh, beanieMesh, crownMesh, bandanaMesh, dcapMesh, hornL, hornR);
rig.add(hatGroup);

const chain = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 6, 14), goldMatC);
chain.position.set(0, 1.42, 0.06); chain.rotation.x = Math.PI / 2.4; rig.add(chain);
const glasses = box(0.42, 0.12, 0.06, faceMat, 0, 1.87, 0.22);
glasses.add(box(0.02, 0.02, 0.06, metalSmall, -0.21, 0, 0));
glasses.add(box(0.02, 0.02, 0.06, metalSmall, 0.21, 0, 0));
rig.add(glasses);
const packMat = new THREE.MeshStandardMaterial({ color: '#5a3f2c', roughness: 0.95 });
const backpack = box(0.42, 0.46, 0.22, packMat, 0, 1.14, -0.28);
backpack.add(box(0.3, 0.12, 0.04, packMat, 0, 0.1, 0.06));
backpack.add(box(0.44, 0.05, 0.06, goldMatC, 0, -0.1, 0.04));
rig.add(backpack);
for (const sx of [-0.16, 0.16]) rig.add(box(0.06, 0.4, 0.04, packMat, sx, 1.2, 0.16)); // straps

rig.position.set(0, 0, 18);
scene.add(rig);

const footBlob = new THREE.Mesh(
  new THREE.CircleGeometry(0.52, 16),
  new THREE.MeshBasicMaterial({ color: '#04070a', transparent: true, opacity: 0.32, depthWrite: false })
);
footBlob.rotation.x = -Math.PI / 2;
scene.add(footBlob);

function applyCosmetics() {
  const c = state.cosmetics;
  bodyMat.color.set(c.hoodie || '#39ff9b');
  armMat.color.set(c.hoodie || '#39ff9b').multiplyScalar(0.55);
  pantsMat.color.set(c.pants || '#2a3138');
  shoeMat.color.set(c.sneakers || '#f2f4f0');
  chain.visible = Boolean(c.chain);
  glasses.visible = Boolean(c.glasses);
  backpack.visible = c.pack !== false;
  capMesh.visible = c.hat === 'cap';
  bandanaMesh.visible = c.hat === 'bandana';
  dcapMesh.visible = c.hat === 'dcap';
  const paint = c.paint || '';
  facePaint.visible = Boolean(paint);
  if (paint) facePaint.material.map = paintTexture(paint);
  beanieMesh.visible = c.hat === 'beanie';
  crownMesh.visible = c.hat === 'crown' || Boolean(c.goat);
  hornL.visible = hornR.visible = Boolean(c.goat);
  if (c.goat) {
    bodyMat.color.set('#e8b53c');
    pantsMat.color.set('#1a1a20');
    shoeMat.color.set('#e8b53c');
    chain.visible = true;
  }
}

const player = { pos: new THREE.Vector3(0, 0, 18), vel: new THREE.Vector3(), yaw: Math.PI, onGround: true, speed: 7.2, crouch: false, sprint: false, coyote: 0, camMode: 1, squash: 0, stepT: 0, fovKick: 0, camDist: innerWidth < 820 ? 0.82 : 1 };
const _camBox = new THREE.Box3();
const _camRay = new THREE.Ray();
const _camTarget = new THREE.Vector3();
const _head = new THREE.Vector3();

// shorten the camera arm when a collider sits between the player and the lens
function cameraClearance(origin, dir, want) {
  let best = want;
  _camRay.set(origin, dir);
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const p = c.mesh.position;
    if (!p) continue;
    const dx = Math.abs(p.x - origin.x), dz = Math.abs(p.z - origin.z);
    if (dx > want + c.w && dz > want + c.d) continue;
    _camBox.set(
      new THREE.Vector3(p.x - c.w / 2, p.y, p.z - c.d / 2),
      new THREE.Vector3(p.x + c.w / 2, p.y + (c.h || 4), p.z + c.d / 2)
    );
    const hit = _camRay.intersectBox(_camBox, new THREE.Vector3());
    if (hit) {
      const d = hit.distanceTo(origin);
      if (d < best) best = d;
    }
  }
  return Math.max(1.2, best - 0.45);
}

/* ============================ VEHICLES ============================ */
const VEHICLE_TYPES = {
  sport: { label: 'SPORTS CAR', max: 34, accel: 2.6, steer: 1.45, price: 300, color: '#ff5e5b', w: 2.1, len: 4.3 },
  muscle: { label: 'MUSCLE CAR', max: 29, accel: 3.1, steer: 1.15, price: 240, color: '#e8b53c', w: 2.3, len: 4.7 },
  moto: { label: 'MOTORCYCLE', max: 31, accel: 2.9, steer: 1.95, price: 180, color: '#a06bff', w: 0.7, len: 2.2 },
  dirt: { label: 'DIRT BIKE', max: 25, accel: 3.4, steer: 2.2, price: 140, color: '#7dff8f', w: 0.8, len: 2.3 },
  atv: { label: 'ATV', max: 22, accel: 3.0, steer: 2.4, price: 200, color: '#7fd7ff', w: 2.0, len: 2.6 },
};
const wheelMat = new THREE.MeshStandardMaterial({ color: '#12161a', roughness: 0.9 });
const vehicles = [];

function buildVehicle(type, x, z) {
  const spec = VEHICLE_TYPES[type];
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.35, metalness: 0.45, emissive: spec.color, emissiveIntensity: 0.15 });
  const bike = type === 'moto' || type === 'dirt';
  if (bike) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.36, spec.len * 0.8), paint);
    frame.position.y = 0.82; frame.castShadow = true; g.add(frame);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.9, 0.16, 0.7), wheelMat);
    seat.position.set(0, 1.06, -0.3); g.add(seat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), wheelMat);
    bar.position.set(0, 1.14, 0.6); g.add(bar);
    for (const wz of [spec.len * 0.42, -spec.len * 0.42]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(type === 'dirt' ? 0.44 : 0.38, type === 'dirt' ? 0.44 : 0.38, 0.2, 12), wheelMat);
      w.rotation.z = Math.PI / 2; w.position.set(0, type === 'dirt' ? 0.48 : 0.38, wz); g.add(w);
    }
  } else {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.55, spec.len), paint);
    chassis.position.y = 0.72; chassis.castShadow = true; g.add(chassis);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.86, 0.6, spec.len * 0.44), blockMat.glass);
    cabin.position.set(0, 1.26, -0.2); g.add(cabin);
    if (type === 'atv') {
      for (const [wx, wz] of [[-1.1, 0.95], [1.1, 0.95], [-1.1, -0.95], [1.1, -0.95]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.36, 10), wheelMat);
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.5, wz); g.add(w);
      }
    } else {
      for (const [wx, wz] of [[-1, 1.4], [1, 1.4], [-1, -1.4], [1, -1.4]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.34, 12), wheelMat);
        w.rotation.z = Math.PI / 2; w.position.set(wx * (spec.w / 2), 0.44, wz); g.add(w);
      }
    }
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.7, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: '#fff3c4' }));
    lamp.position.set(0, 0.8, spec.len / 2 + 0.02); g.add(lamp);
  }
  g.position.set(x, heightAt(x, z), z);
  scene.add(g);
  const v = { mesh: g, speed: 0, yaw: 0, type, spec };
  vehicles.push(v);
  return v;
}

buildVehicle('sport', 8, 22);
buildVehicle('moto', 2, 26);
buildVehicle('dirt', -6, 30);
registerLots();
let community = { points: [], creatorPoints: [] };
let creatorsDB = [];
let newsDB = [];
loadCommunity().then(({ creators, news }) => {
  creatorsDB = creators || [];
  newsDB = news || [];
  community = buildCommunity({ scene, heightAt, rnd, creatorRow: D('creator'), addBox, M: world.M });
  creatorsDB.forEach((c, i) => { if (i < 8) { try { community.placeCreator(c, i); } catch {} } });
  community.creatorPoints.forEach((p) => community.points.push({ x: p.x, z: p.z, label: p.label, kind: 'profile', creator: p.creator }));
});
fetch(API('/api/events')).then((r) => r.json()).then((evs) => { newsDB.push(...evs.map((e) => ({ title: `EVENT · ${e.title}`, body: e.body || '' }))); }).catch(() => {});
fetch(API('/api/week')).then((r) => r.json()).then((wk) => {
  state.week = wk;
  const bar = document.getElementById('weekBar');
  if (bar) { bar.innerHTML = `<b>${wk.label}</b> ${wk.blurb}`; bar.classList.remove('hidden'); }
}).catch(() => {});
fetch(API('/api/hunt/custom')).then((r) => r.json()).then((rows) => { for (const r of rows) { try { hunt.place(r.type, r.x, r.z, {}); } catch {} } }).catch(() => {});
setInterval(() => loadCommunity().then(({ creators, news }) => { creatorsDB = creators || []; newsDB = news || []; renderPeople(); }), 60000);
for (const lot of world.lots) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.4, 10, 32), new THREE.MeshBasicMaterial({ color: '#e8b53c', transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(lot.x, heightAt(lot.x, lot.z) + 0.12, lot.z);
  scene.add(ring);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), blockMat.dark);
  post.position.set(lot.x + 6, heightAt(lot.x + 6, lot.z) + 1.2, lot.z);
  scene.add(post);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const cx = c.getContext('2d');
  cx.fillStyle = '#07090b'; cx.fillRect(0, 0, 256, 96);
  cx.strokeStyle = '#e8b53c'; cx.lineWidth = 4; cx.strokeRect(6, 6, 244, 84);
  cx.fillStyle = '#e8b53c'; cx.font = '900 40px ui-sans-serif,sans-serif'; cx.textAlign = 'center';
  cx.fillText('LOT ' + lot.id, 128, 46);
  cx.fillStyle = '#8f9a93'; cx.font = '700 20px ui-monospace,monospace';
  cx.fillText(lot.price + ' BUDS', 128, 76);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  board.position.set(lot.x + 6, heightAt(lot.x + 6, lot.z) + 2.6, lot.z);
  scene.add(board);
}

/* ============================ INPUT ============================ */
const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (!state.playing) return;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyF') toggleVehicle();
  if (e.code === 'KeyB') { toggleBuild(); renderHotbar(); }
  if (/^Digit[1-8]$/.test(e.code)) pickStyle(Number(e.code.slice(5)) - 1);
  if (e.code === 'KeyC') openCraft();
  if (e.code === 'Escape') pause();
  if (e.code === 'KeyV') player.camMode = (player.camMode + 1) % 4;
  if (e.code === 'ControlLeft' || e.code === 'KeyX') player.crouch = !player.crouch;
});
addEventListener('keyup', (e) => keys.delete(e.code));

let camYaw = 0, camPitch = 0.34, dragging = false, lastX = 0, lastY = 0;
const settings = { sens: Number(localStorage.getItem('sz-sens') || 5), quality: localStorage.getItem('sz-q') || 'normal', sound: localStorage.getItem('sz-snd') !== '0' };
const isTouch = matchMedia('(hover: none)').matches;
canvas.addEventListener('mousedown', (e) => {
  if (state.buildMode && e.button === 0) { placeBlock(); return; }
  if (state.buildMode && e.button === 2) { removeBlock(); return; }
  dragging = true; lastX = e.clientX; lastY = e.clientY;
});
addEventListener('mouseup', () => (dragging = false));
addEventListener('mousemove', (e) => {
  if (!dragging || state.inCar) return;
  const k = settings.sens / 5;
  camYaw -= (e.clientX - lastX) * 0.005 * k;
  camPitch = clamp(camPitch + (e.clientY - lastY) * 0.004 * k, -0.15, 0.9);
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
  if (!state.playing) return;
  camPitch = clamp(camPitch + e.deltaY * 0.0012, -0.15, 0.9);
}, { passive: true });

// touch look
let lookId = null, lookX = 0, lookY = 0;
canvas.addEventListener('touchstart', (e) => {
  const t = e.changedTouches[0];
  lookId = t.identifier; lookX = t.clientX; lookY = t.clientY;
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  const t = [...e.changedTouches].find((x) => x.identifier === lookId);
  if (!t || state.inCar) return;
  const k = settings.sens / 5;
  camYaw -= (t.clientX - lookX) * 0.006 * k;
  camPitch = clamp(camPitch + (t.clientY - lookY) * 0.005 * k, -0.15, 0.9);
  lookX = t.clientX; lookY = t.clientY;
}, { passive: true });
canvas.addEventListener('touchend', () => (lookId = null));

// joystick — dynamic origin, deadzone, push-past-85% sprints
const stick = document.getElementById('stick');
const knob = document.getElementById('knob');
const move = { x: 0, y: 0 };
let stickId = null, stickOx = 0, stickOy = 0, stickR = 56, stickSprint = false;
const buzz = (ms = 12) => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

function stickMove(e) {
  const t = [...e.changedTouches].find((x) => x.identifier === stickId);
  if (!t) return;
  let dx = t.clientX - stickOx, dy = t.clientY - stickOy;
  const m = Math.hypot(dx, dy);
  if (m < 7) { move.x = 0; move.y = 0; knob.style.transform = ''; stickSprint = false; return; }
  const k = Math.min(1, m / stickR);
  move.x = (dx / m) * k; move.y = (dy / m) * k;
  const px = Math.min(stickR * 0.92, dx * 0.85), py = Math.min(stickR * 0.92, dy * 0.85);
  knob.style.transform = `translate(${px}px,${py}px)`;
  if (!stickSprint && k > 0.85) { stickSprint = true; buzz(8); }
  if (stickSprint && k < 0.72) stickSprint = false;
}
function stickEnd() {
  stickId = null; move.x = 0; move.y = 0; stickSprint = false;
  knob.style.transform = ''; stick.classList.remove('live');
}
stick.addEventListener('touchstart', (e) => {
  const r = stick.getBoundingClientRect();
  stickR = Math.max(46, r.width / 2);
  stickId = e.changedTouches[0].identifier;
  // origin follows the thumb when the press lands inside the pad
  stickOx = r.left + r.width / 2; stickOy = r.top + r.height / 2;
  stick.classList.add('live');
  stickMove(e);
}, { passive: true });
stick.addEventListener('touchmove', stickMove, { passive: true });
stick.addEventListener('touchend', stickEnd);
stick.addEventListener('touchcancel', stickEnd);

// pinch to zoom the camera
let pinchD = 0, pinchBase = 0;
const pinchStart = (e) => { if (e.touches.length !== 2) return; pinchD = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); pinchBase = player.camDist; };
const pinchMove = (e) => {
  if (e.touches.length !== 2 || !pinchD) return;
  const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  player.camDist = Math.max(2.4, Math.min(9, pinchBase * (pinchD / d)));
};
renderer.domElement.addEventListener('touchstart', pinchStart, { passive: true });
renderer.domElement.addEventListener('touchmove', pinchMove, { passive: true });
renderer.domElement.addEventListener('touchend', () => { pinchD = 0; });

document.querySelectorAll('#mobile .btns button').forEach((b) => {
  b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'jump') { player.vel.y = 6.4; buzz(10); }
    if (a === 'more') document.getElementById('mobile').classList.toggle('open');
    if (a === 'use') interact();
    if (a === 'car') toggleVehicle();
    if (a === 'build') toggleBuild();
    if (a === 'cam') player.camMode = (player.camMode + 1) % 4;
    if (a === 'crouch') player.crouch = !player.crouch;
    if (a === 'sprint') {
      move.sprint = !move.sprint;
      b.style.background = move.sprint ? '#39ff9b' : '';
      b.style.color = move.sprint ? '#05130b' : '';
    }
  });
});

/* ============================ MOVEMENT / COLLISION ============================ */
function resolve(pos, radius) {
  for (const c of colliders) {
    const p = c.mesh.position;
    const dx = pos.x - p.x, dz = pos.z - p.z;
    const ox = c.w / 2 + radius - Math.abs(dx);
    const oz = c.d / 2 + radius - Math.abs(dz);
    if (ox > 0 && oz > 0 && pos.y < p.y + c.h / 2 + 0.4) {
      if (ox < oz) pos.x += Math.sign(dx) * ox;
      else pos.z += Math.sign(dz) * oz;
    }
  }
  pos.x = clamp(pos.x, -HALF + 2, HALF - 2);
  pos.z = clamp(pos.z, -HALF + 2, HALF - 2);
}

function updatePlayer(dt) {
  const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const side = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let ix = side - move.x * 1.2;
  let iz = -fwd + move.y * 1.2;
  const len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; }

  if (state.inCar) return driveVehicle(dt, ix, iz);

  player.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || move.sprint || stickSprint;
  const moving = len > 0.05;
  const target = player.crouch ? 2.6 : player.sprint && moving ? 10.4 : moving ? (state.inventory.seedpotion ? 9.2 : 7.2) : 0;
  const dir = new THREE.Vector3(ix, 0, iz).applyAxisAngle(new THREE.Vector3(0, 1, 0), camYaw);
  const accel = player.onGround ? (target > 8 ? 26 : 40) : 10;
  player.vel.x = lerp(player.vel.x, dir.x * target, clamp(accel * dt / 8, 0, 1));
  player.vel.z = lerp(player.vel.z, dir.z * target, clamp(accel * dt / 8, 0, 1));
  player.vel.y -= 19 * dt;

  if (player.onGround) player.coyote = 0.12; else player.coyote -= dt;
  if (keys.has('Space') && player.coyote > 0 && !player.crouch) {
    player.vel.y = player.sprint ? 7.6 : 6.4;
    player.onGround = false; player.coyote = 0;
  }

  player.pos.addScaledVector(player.vel, dt);
  if (inside) interiorBounds(); else resolve(player.pos, player.crouch ? 0.5 : 0.45);

  if (!inside) {
    const g = heightAt(player.pos.x, player.pos.z);
    if (player.pos.y <= g) {
      if (!player.onGround) {
        player.squash = Math.min(1, Math.abs(player.vel.y) / 12);
        if (player.vel.y < -6) step('land');
      }
      player.pos.y = g; player.vel.y = 0; player.onGround = true;
    }
  }

  if (moving) player.yaw = Math.atan2(dir.x, dir.z);
  rig.position.copy(player.pos);
  footBlob.position.set(player.pos.x, heightAt(player.pos.x, player.pos.z) + 0.03, player.pos.z);
  footBlob.scale.setScalar(player.onGround ? 1 : 0.7);
  rig.rotation.y = player.yaw;
  if (!state.inCar) {
    const bob = player.crouch ? 0.28 : 0;
    rig.scale.set(1, player.crouch ? 0.74 : 1, 1);
    rig.position.y -= bob;
  }
  // landing squash
  player.squash = Math.max(0, player.squash - dt * 4.2);
  const squash = 1 - player.squash * 0.22;
  rig.scale.set(1 / Math.max(0.82, squash) ** 0.35, squash, 1 / Math.max(0.82, squash) ** 0.35);

  const cadence = player.sprint ? 0.026 : 0.014;
  const air = !player.onGround && !state.inCar;
  const swing = Math.sin(performance.now() * cadence) * (moving ? (player.sprint ? 1.15 : 0.72) : 0);
  if (air) {
    legL.rotation.x = -0.5; legR.rotation.x = 0.28;
    armL.rotation.x = -0.9; armR.rotation.x = -0.9;
  } else {
    legL.rotation.x = swing; legR.rotation.x = -swing;
    armL.rotation.x = -swing * 0.7; armR.rotation.x = swing * 0.7;
  }

  if (player.emoteT > 0) {
    player.emoteT -= dt;
    const et = performance.now() * 0.006;
    if (player.emote === 'wave') { armL.rotation.z = 2.3 + Math.sin(et * 3) * 0.4; }
    else if (player.emote === 'dance') { armL.rotation.z = Math.sin(et) * 1.1; armR.rotation.z = -Math.sin(et) * 1.1; rig.rotation.y += dt * 3; }
    else if (player.emote === 'point') { armR.rotation.x = -1.4; }
    else if (player.emote === 'smoke') { armL.rotation.x = -1.1; }
    if (player.emoteT <= 0) { armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0); }
  }

  // footsteps: dust + click, paced by cadence
  if (moving && player.onGround) {
    player.stepT -= dt * (player.sprint ? 1.5 : 1);
    if (player.stepT <= 0) {
      player.stepT = player.sprint ? 0.26 : 0.38;
      puff(player.pos);
      step(player.sprint ? 'run' : 'walk');
    }
  }

  const far = innerWidth < 820 ? 1.55 : 1;
  let dist = player.camMode === 0 ? 0.001 : (player.camMode === 2 ? 4.6 : player.camMode === 3 ? 9.4 : 6.4) * far * (player.camDist || 1);
  const lift = (player.crouch ? 1.0 : 1.6) + (player.camMode === 0 ? 0.1 : 0);
  if (player.camMode !== 0 && !inside) {
    _head.set(player.pos.x, player.pos.y + lift, player.pos.z);
    const dir = _camTarget.set(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch)).normalize();
    dist = cameraClearance(_head, dir, dist);
  }
  const cx = player.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * dist;
  const cz = player.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * dist;
  const cy = player.pos.y + lift + Math.sin(camPitch) * dist;
  camera.position.lerp(_camTarget.set(cx, cy, cz), clamp(dt * (player.camMode === 0 ? 22 : 9), 0, 1));
  camera.lookAt(player.pos.x, player.pos.y + (player.crouch ? 0.9 : 1.3), player.pos.z);

  // sprint widens the lens a touch; falls away when you stop
  player.fovKick = lerp(player.fovKick, player.sprint && moving && !state.inCar ? 7 : 0, clamp(dt * 4, 0, 1));
  camera.fov = (innerWidth < 820 ? 76 : 62) + player.fovKick;
  camera.updateProjectionMatrix();
  rig.visible = player.camMode !== 0;
}

/* ============================ VEHICLES ============================ */
function nearestVehicle() {
  let best = null, bd = 4;
  for (const v of vehicles) {
    const d = v.mesh.position.distanceTo(player.pos);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}
function toggleVehicle() {
  if (state.inCar) {
    const v = state.inCar;
    state.inCar = null;
    if (settings.sound) engine(false);
    player.pos.set(v.mesh.position.x + 2.2, heightAt(v.mesh.position.x + 2.2, v.mesh.position.z), v.mesh.position.z);
    rig.visible = true;
    return;
  }
  const v = nearestVehicle();
  if (!v) return toast('no ride nearby');
  state.inCar = v;
  v.yaw = player.yaw;
  rig.visible = false;
  toast(v.type === 'bike' ? 'bike' : 'car');
}
function driveVehicle(dt, ix, iz) {
  const v = state.inCar;
  const spec = v.spec;
  const brake = iz < 0;
  const accel = brake ? spec.accel * 1.4 : spec.accel;
  v.speed = lerp(v.speed, iz !== 0 ? -iz * spec.max : 0, clamp(dt * accel, 0, 1));
  if (settings.sound) engine(true, v.speed);
  const grip = clamp(Math.abs(v.speed) / 6, 0.15, 1);
  v.yaw += ix * spec.steer * grip * dt * Math.sign(v.speed || 1);
  v.mesh.rotation.y = v.yaw;
  v.mesh.rotation.z = lerp(v.mesh.rotation.z, -ix * 0.12 * grip, clamp(dt * 6, 0, 1));
  v.mesh.position.x += Math.sin(v.yaw) * v.speed * dt;
  v.mesh.position.z += Math.cos(v.yaw) * v.speed * dt;
  resolve(v.mesh.position, v.type === 'moto' || v.type === 'dirt' ? 0.7 : 1.6);
  v.mesh.position.y = heightAt(v.mesh.position.x, v.mesh.position.z);
  player.pos.copy(v.mesh.position);

  const dist = player.camMode === 3 ? 13 : player.camMode === 2 ? 7.5 : 9.5;
  const back = player.camMode === 0 ? 0.6 : dist;
  camera.position.lerp(new THREE.Vector3(
    v.mesh.position.x - Math.sin(v.yaw) * back,
    v.mesh.position.y + (player.camMode === 0 ? 1.1 : 4.2),
    v.mesh.position.z - Math.cos(v.yaw) * back
  ), clamp(dt * 6, 0, 1));
  camera.lookAt(v.mesh.position.x, v.mesh.position.y + 1.2, v.mesh.position.z);
}

/* ============================ INTERACT / COLLECT ============================ */
const promptEl = document.getElementById('prompt');
const hintEl = document.getElementById('hint');
const clockEl = document.getElementById('clock');
function toast(t) {
  promptEl.textContent = t;
  promptEl.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => promptEl.classList.add('hidden'), 1600);
}

function plotText() {
  const { title, hint } = plotState;
  document.getElementById('plot').innerHTML = `<b>${title}</b><span>${hint}</span>`;
}

async function storyBoot() {
  try {
    const s = await fetch(API('/api/story/' + encodeURIComponent(state.id))).then((r) => r.json());
    story.step = s.step || 0;
    plotState = s.done ? { title: 'THE SUPPLY RUN · done', hint: 'the Row pays you a retainer' } : { title: `THE SUPPLY RUN ${s.step + 1}/${s.total}`, hint: s.beat?.hint || '' };
    plotText();
  } catch {}
}

function advanceStory() {
  const step = story.step;
  const beat = story.beat();
  if (!beat) return;
  const [who, line] = PLOT_LINES[step] || ['', ''];
  toast(`${who} · ${line}`, 5200);
  fetch(API('/api/story'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: state.id, step }) })
    .then((r) => r.json())
    .then((res) => {
      if (!res.ok) return;
      state.buds += res.reward || 0;
      story.step = res.step;
      if (res.done) {
        state.missions.story = 'done';
        addRes('chain', 1);
        pushAch('story_done');
        plotState = { title: 'THE SUPPLY RUN · done', hint: 'seal delivered · retainer secured' };
        toast(`SEAL DELIVERED · +${res.reward} buds · gold chain unlocked`, 5000);
        state.cosmetics.chain = true;
        applyCosmetics?.();
      } else {
        plotState = { title: `THE SUPPLY RUN ${res.step + 1}/${story.beats.length}`, hint: res.next?.hint || '' };
        toast(`+${res.reward} buds`);
      }
      plotText(); syncHud(); save();
      bumpMissions('story', 1);
    })
    .catch(() => toast('story server asleep — try again'));
}

let plotState = { title: 'THE SUPPLY RUN', hint: '' };

function interact() {
  if (!inside) {
    const beat = story.nearest(player.pos);
    if (beat) return advanceStory();
    const npc = npcSys.nearest(player.pos);
    if (npc) return talkTo(npc);
  }
  if (inside) {
    if (player.pos.z > 10.6) return leaveInterior();
    if (inside.kind === 'shop' && Math.abs(player.pos.z + 4.5) < 5.2 && Math.abs(player.pos.x - inside.x) < 5.5) {
      const item = SHOP_STOCK[inside.stock];
      const price = Math.round(item.price * priceMult());
      if (state.buds < price) return toast(`${item.label} · needs ${price} buds`);
      state.buds -= price;
      state.buys = (state.buys || 0) + 1;
      if (state.buys >= 5) pushAch('shopaholic');
      addRes(item.id, item.id === 'wood' ? 5 : item.id === 'glass' ? 3 : item.id === 'neon' ? 2 : 1);
      toast(`${item.label} bought · -${item.price} buds`);
      syncHud(); save();
    } else if (inside.kind === 'garage') {
      openWardrobe();
    } else if (inside.kind === 'warehouse') {
      const key = 'wh_' + inside.name;
      if (!state.missions[key]) {
        const loot = 40 + Math.floor(Math.random() * 50);
        state.missions[key] = 'done'; state.buds += loot;
        toast(`${inside.name} cleared · +${loot} buds`); syncHud(); save(); bumpMissions('warehouse', 1);
      } else toast('this warehouse is already stripped');
    } else if (inside.kind === 'arena') {
      if (!state.missions.arena) {
        state.missions.arena = 'done'; state.buds += 100; pushAch('arena_champ');
        toast('PIT CHAMPION · +100 buds'); syncHud(); save();
      } else toast('the pit already knows your name');
    } else if (inside.kind === 'vault') {
      if (state.missions.vault !== 'done') {
        state.missions.vault = 'done'; state.buds += 150; bumpMissions('vault', 'x');
        toast('VAULT OPENED · legendary find +150 buds'); syncHud(); save();
      } else toast('vault already looted');
    } else if (inside.kind === 'hq' && (state.inventory.seeds || 0) >= 3 && state.missions.deliver !== 'done') {
      state.inventory.seeds -= 3; state.missions.deliver = 'done'; state.buds += 60;
      toast('HQ accepted 3 seeds · +60 buds'); syncHud(); save();
    } else toast(inside.name.toUpperCase());
    return;
  }
  const dropTrap = Math.hypot(player.pos.x - (D('trap').x + 18), player.pos.z - (D('trap').z - 12)) < 5;
  const dropCreator = Math.hypot(player.pos.x - D('creator').x, player.pos.z - D('creator').z) < 8;
  if (state.parcel && (dropTrap || dropCreator)) {
    state.parcel = null;
    bumpMissions('delivery', 'x');
    toast('parcel delivered · +progress');
    save();
    return;
  }
  if (!state.parcel && !prog.done.deliver1 && player.pos.distanceTo(new THREE.Vector3(HQ.x, 0, HQ.z + 9)) < 6) {
    state.parcel = 'seed parcel';
    toast('parcel picked up · take it to the Trap lounge');
    return;
  }
  if (state.parcel && !dropTrap && !dropCreator) return toast('parcel in hand · drop at the Trap lounge or Creator Row');
  const cp = community.points.find((p) => Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 3.6);
  if (cp) {
    if (cp.kind === 'kick') return openUrl(OFFICIAL.kick);
    if (cp.kind === 'discord') return openUrl(OFFICIAL.discord);
    if (cp.kind === 'directory') return openCommunity('streamers');
    if (cp.kind === 'trophies') return toast(`${huntProgress.found.length} finds on record · keep filling the shelves`);
    if (cp.kind === 'profile' && cp.creator) return openProfile(cp.creator);
  }
  const door = world.doors.find((d) => Math.hypot(d.x - player.pos.x, d.z - player.pos.z) < 3.4);
  if (door) return enterInterior(door);
  const near = items.find((i) => !i.userData.taken && i.position.distanceTo(player.pos) < 2.6);
  if (near) return collect(near);
  if (player.pos.distanceTo(new THREE.Vector3(HQ.x, 0, HQ.z + 9)) < 6) {
    if ((state.inventory.seeds || 0) >= 3 && state.missions.deliver !== 'done') {
      state.inventory.seeds -= 3;
      state.missions.deliver = 'done';
      state.buds += 60;
      toast('HQ accepted 3 seeds · +60 buds');
      syncHud(); save();
      return;
    }
    return toast(state.missions.deliver === 'done' ? 'HQ says: stay safe out there' : 'bring 3 seeds here');
  }
  const t = trees.find((t) => t.position.distanceTo(player.pos) < 3.2);
  if (t) { addRes('wood', 3); toast('+3 wood'); return; }
  const r = rocks.find((r) => r.position.distanceTo(player.pos) < 2.6);
  if (r) { addRes('stone', 2); toast('+2 stone'); return; }
  const lever = hunt.vaultDoors.find((l) => !l.userData.on && l.position.distanceTo(player.pos) < 2.8);
  if (lever) {
    hunt.hitLever(lever, () => {
      hunt.revealStash(DISTRICTS.find((d) => d.id === 'tunnels').x, DISTRICTS.find((d) => d.id === 'tunnels').z - 8);
      toast('all three levers down — stash opened');
    });
    bumpMissions('lever', 'x');
    toast(`lever ${hunt.puzzle.hit}/${hunt.puzzle.total}`);
    blip('rare');
    save();
    return;
  }
  const node = nodes.find((n) => n.userData.cool <= 0 && n.position.distanceTo(player.pos) < 2.6);
  if (node) {
    const kind = NODE_KINDS[node.userData.kind];
    const n = 1 + Math.floor(rnd() * 2);
    addRes(kind.yield, n);
    toast(`+${n} ${kind.yield}`);
    node.userData.cool = 25;
    node.visible = false;
    return;
  }
  const lot = (world.lots || []).find((l) => Math.hypot(l.x - player.pos.x, l.z - player.pos.z) < 8);
  if (lot) {
    if (lot.owner === state.name) return toast(`LOT ${lot.id} · yours — build here`);
    return buyLot(lot);
  }
  toast('nothing here');
}

function talkTo(npc) {
  const { text, done } = npcSys.line(npc);
  document.getElementById('npcName').textContent = npc.name;
  document.getElementById('npcText').textContent = text;
  npcBox.classList.remove('hidden');
  state.playing = false;
  const btn = document.getElementById('npcQuest');
  btn.classList.toggle('hidden', !done || !!npc.quest);
  btn.onclick = () => {
    if (npc.quest) return;
    const family = npc.name === 'Wino87' ? ['bong_mini', 'bong_gold', 'bong_legend'] : npc.name === 'Kiwi' ? ['bong_gold'] : ['Murphy', 'Perpertium'].includes(npc.name) ? ['goat'] : ['seeds', 'seeds_gold'];
    const label = npc.name === 'Kiwi' ? 'golden bongs' : npc.name === 'Wino87' ? 'bongs' : ['Murphy', 'Perpertium'].includes(npc.name) ? 'goat statues' : 'seed packets';
    npc.quest = { family, label, need: 3, got: 0 };
    toast(`${npc.name} wants 3 ${npc.quest.label}`);
    npcBox.classList.add('hidden');
    state.playing = true;
    syncQuest();
  };
}

document.getElementById('npcClose').onclick = () => { npcBox.classList.add('hidden'); state.playing = true; };

function syncQuest() {
  const el = document.getElementById('questLine');
  const active = npcSys.npcs.find((n) => n.quest && n.quest.got < n.quest.need);
  if (!active) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.textContent = `${active.name}: ${active.quest.got}/${active.quest.need} ${active.quest.label}`;
}

function stepQuests(typeId) {
  for (const n of npcSys.npcs) {
    if (!n.quest || n.quest.got >= n.quest.need || !n.quest.family.includes(typeId)) continue;
    n.quest.got++;
    if (n.quest.got >= n.quest.need) {
      n.quest.done = true;
      state.buds += npcQuest.reward;
      addRes('neon', 2);
      toast(`${n.name} paid out · +${npcQuest.reward} buds +2 neon`);
      syncHud(); save();
    }
    syncQuest();
  }
}

let combo = { n: 0, at: 0 };
function burst(pos, color) {
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.07),
      new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos);
    m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 4, 2.4 + Math.random() * 2.6, (Math.random() - 0.5) * 4);
    m.userData.life = 1;
    scene.add(m);
    bursts.push(m);
  }
}
const bursts = [];
function collect(mesh) {
  mesh.userData.taken = true;
  mesh.userData.pop = 0;
  state.collected.push(mesh.userData.id);
  const now = performance.now();
  combo.n = now - combo.at < 20000 ? combo.n + 1 : 1;
  combo.at = now;
  const comboBonus = combo.n >= 3 ? Math.min(50, (combo.n - 2) * 5) : 0;
  const bud = Math.round((RARITY[mesh.userData.rarity] || RARITY.common).buds * weekMult()) + comboBonus;
  state.buds += bud;
  burst(mesh.position, (RARITY[mesh.userData.rarity] || RARITY.common).color);
  if (comboBonus) toast(`COMBO x${combo.n} · +${comboBonus} bonus buds`);
  addRes(mesh.userData.typeId, 1);
  discovered(mesh);
  prog.stats.finds++;
  prog.stats.byRarity[mesh.userData.rarity] = (prog.stats.byRarity[mesh.userData.rarity] || 0) + 1;
  addXp(prog, Math.round(({ common: 6, uncommon: 10, rare: 18, epic: 40, legendary: 80, mythic: 160 }[mesh.userData.rarity] || 6) * weekMult()), levelUp);
  bumpMissions('type', mesh.userData.typeId);
  stepQuests(mesh.userData.typeId);
  checkAch();
  if (prog.stats.finds >= 1) pushAch('first_find');
  if (prog.stats.finds >= 10) pushAch('ten_finds');
  if (state.buds >= 500) pushAch('rich_500');
  if (prog.level >= 5) pushAch('level_5');
  if (prog.level >= 10) pushAch('level_10');
  blip(mesh.userData.rarity);
  showFind(mesh);
  fetch(API('/api/find'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: state.name, item: mesh.userData.typeId }) });
  if (state.collected.length >= items.length) toast('EVERYTHING FOUND — you are the GOAT');
  if (mesh.userData.district) {
    state.visited[mesh.userData.district] = 1;
    if (Object.keys(state.visited).length >= DISTRICTS.length) pushAch('cartographer');
  }
  syncHud(); save();
}

async function openPlayerCard(id) {
  const panel = document.getElementById('cardPanel');
  const body = document.getElementById('cardBody');
  document.getElementById('cardName').textContent = id === state.id ? 'YOUR CARD' : 'PLAYER';
  body.innerHTML = '<p style="font-size:11px;color:var(--dim)">loading…</p>';
  panel.classList.remove('hidden');
  try {
    const p = await fetch(API('/api/profile/' + encodeURIComponent(id))).then((r) => r.json());
    if (!p.found) { body.innerHTML = '<p style="font-size:11px">no card yet — go find something</p>'; return; }
    document.getElementById('cardName').textContent = (p.name || 'anon').toUpperCase();
    const next = 100 + p.level * 60;
    body.innerHTML = `
      <div class="profrow"><span>level</span><b>${p.level}</b></div>
      <div class="barwrap"><i style="width:${Math.min(100, (p.xp % next) / next * 100)}%"></i></div>
      <div class="profrow"><span>found</span><b>${p.finds}</b></div>
      <div class="profrow"><span>buds</span><b>${p.buds}</b></div>
      <div class="profrow"><span>hunt rank</span><b>#${p.rank}</b></div>
      <div class="profrow"><span>badges</span><b>${p.achievements.length}</b></div>
      <div class="badges">${p.achievements.length ? p.achievements.map((k) => `<span>${k.replace(/_/g, ' ')}</span>`).join('') : '<span style="opacity:.5">none yet</span>'}</div>`;
  } catch { body.innerHTML = '<p style="font-size:11px">could not load card</p>'; }
}
document.getElementById('closeCard').onclick = () => document.getElementById('cardPanel').classList.add('hidden');

function showFind(mesh) {
  const spec = RARITY[mesh.userData.rarity] || RARITY.common;
  const el = document.createElement('div');
  el.className = 'find';
  el.innerHTML = `<b>${spec.label}</b><span>${mesh.userData.name}</span>`;
  el.style.setProperty('--c', spec.color);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function levelUp(lvl) {
  toast(`LEVEL ${lvl} · ${unlockText(lvl)}`);
  blip('legendary');
  for (const u of LEVEL_UNLOCKS[lvl] || []) grant(u);
  syncHud(); save();
}
const LEVEL_UNLOCKS = {
  2: ['style:planter'], 3: ['hat:beanie'], 4: ['deco:lamp'], 5: ['vehicle:dirt'],
  8: ['style:gold'], 10: ['hat:crown'], 12: ['vehicle:atv'], 15: ['outfit:goat'], 20: ['deco:pylon'],
};
const unlockText = (l) => (LEVEL_UNLOCKS[l] || ['keep going'])[0].replace(':', ' ');
function grant(u) {
  prog.unlock[u] = 1;
  const [kind, id] = u.split(':');
  if (kind === 'vehicle') { state.garage = [...new Set([...(state.garage || []), id])]; }
  if (kind === 'style') { const s = STYLES.find((x) => x.id === id); if (s) s.unlocked = true; }
  if (kind === 'outfit' && id === 'goat') { state.cosmetics.goat = true; applyCosmetics(); }
  if (kind === 'hat') { state.cosmetics.hat = id; applyCosmetics(); }
}
function pushAch(key) {
  if (!key || state.ach[key]) return;
  state.ach[key] = 1;
  fetch(API('/api/achievements'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: state.id, key }) }).catch(() => {});
}
const weekMult = () => (state.week?.kind === 'buds' || state.week?.kind === 'xp' ? 2 : 1);
const priceMult = () => (state.week?.kind === 'market' ? 0.75 : 1);

function checkAch() {
  for (const a of checkAchievements(prog)) {
    toast(`ACHIEVEMENT · ${a.title}`);
    pushAch(a.id);
    if (a.xp) addXp(prog, a.xp, levelUp);
    save();
  }
}
function bumpMissions(kind, value) {
  for (const m of MISSIONS) {
    if (m.done) continue;
    if (prog.done[m.id]) continue;
    let hit = false;
    if (kind === 'type' && m.type === 'type' && m.types.includes(value)) hit = true;
    else if (kind === m.type) hit = true;
    if (!hit) continue;
    prog.progress[m.id] = (prog.progress[m.id] || 0) + (kind === 'dist' ? value : 1);
    if (prog.progress[m.id] >= m.need) completeMission(m);
    syncJournal();
  }
}
function completeMission(m) {
  prog.done[m.id] = 1;
  state.buds += m.buds;
  addXp(prog, m.xp, levelUp);
  if (m.unlock) grant(m.unlock);
  toast(`MISSION DONE · ${m.title} · +${m.buds} buds +${m.xp} xp`);
  blip('epic');
  checkAch(); syncHud(); save();
}

function addRes(k, n) {
  state.inventory[k] = (state.inventory[k] || 0) + n;
  renderInv();
}

/* ============================ BUILD ============================ */
const buildMat = {
  wood: new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ color: '#7d8489', roughness: 0.95 }),
  brick: new THREE.MeshStandardMaterial({ color: '#b5623f', roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: '#8fe6ff', transparent: true, opacity: 0.55, metalness: 0.3 }),
  neon: new THREE.MeshStandardMaterial({ color: '#39ff9b', emissive: '#39ff9b', emissiveIntensity: 1.2 }),
  gold: new THREE.MeshStandardMaterial({ color: '#e8b53c', metalness: 0.8, roughness: 0.3, emissive: '#4a3204', emissiveIntensity: 0.4 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffe9a8', emissiveIntensity: 1.6 }),
  planter: new THREE.MeshStandardMaterial({ color: '#3f8a45', roughness: 0.9 }),
};
const STYLES = [
  { id: 'wood', label: 'WOOD', cost: { wood: 1 }, solid: true },
  { id: 'stone', label: 'STONE', cost: { stone: 1 }, solid: true },
  { id: 'brick', label: 'BRICK', cost: { stone: 2, wood: 1 }, solid: true },
  { id: 'glass', label: 'GLASS', cost: { glass: 1 }, solid: true },
  { id: 'neon', label: 'NEON', cost: { neon: 1 }, solid: true },
  { id: 'gold', label: 'GOLD', cost: { gold: 1 }, solid: true },
  { id: 'lamp', label: 'LAMP', cost: { wood: 1, lamp: 1 }, solid: false, h: 1.4, w: 0.5 },
  { id: 'planter', label: 'PLANTER', cost: { wood: 1, fiber: 2 }, solid: false, h: 0.9, w: 1.2 },
];
let selectedStyle = 0;
const ghost = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: '#39ff9b', transparent: true, opacity: 0.35 }));
ghost.visible = false;
scene.add(ghost);
const ghostBad = new THREE.MeshStandardMaterial({ color: '#ff6b6b', transparent: true, opacity: 0.35 });

function toggleBuild() {
  state.buildMode = !state.buildMode;
  ghost.visible = state.buildMode;
  document.getElementById('hotbar').classList.toggle('hidden', !state.buildMode);
  document.getElementById('btnBuild').style.background = state.buildMode ? '#39ff9b' : '';
  document.getElementById('btnBuild').style.color = state.buildMode ? '#05130b' : '';
  if (state.buildMode) toast('1-8 pick · click place · right-click remove');
}

function style() { return STYLES[selectedStyle]; }

function propertyAt(x, z) {
  const lots = world.lots || [];
  return lots.find((l) => Math.hypot(l.x - x, l.z - z) < 10) || null;
}

function ghostCell() {
  const p = player.pos.clone();
  const reach = state.inCar ? 8 : 3.6;
  p.add(new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw)).multiplyScalar(reach));
  p.x = Math.round(p.x / 2) * 2;
  p.z = Math.round(p.z / 2) * 2;
  let y = Math.round(heightAt(p.x, p.z) / 2) * 2 + 1;
  // stack on top of whatever is already there
  for (const c of colliders) {
    if (Math.abs(c.mesh.position.x - p.x) < 1.05 && Math.abs(c.mesh.position.z - p.z) < 1.05 && c.h >= 1.9) {
      y = Math.max(y, c.mesh.position.y + c.h / 2 + 1);
    }
  }
  for (const b of state.blocks) {
    if (Math.abs(b.x - p.x) < 1.05 && Math.abs(b.z - p.z) < 1.05) y = Math.max(y, b.y + (b.solid ? 2 : 1));
  }
  p.y = y;
  return p;
}

function canBuildAt(cell) {
  const lot = propertyAt(cell.x, cell.z);
  const inSektion = Math.hypot(cell.x, cell.z) < 58;
  if (!inSektion && !(lot && lot.owner === state.name)) return 'only in the Sektion or a lot you own';
  const clash = colliders.some((c) =>
    Math.abs(c.mesh.position.x - cell.x) < 1.05 && Math.abs(c.mesh.position.z - cell.z) < 1.05 &&
    Math.abs(c.mesh.position.y - cell.y) < 1.05) ||
    state.blocks.some((b) => Math.abs(b.x - cell.x) < 1.05 && Math.abs(b.z - cell.z) < 1.05 && Math.abs(b.y - cell.y) < 1.05);
  if (clash) return 'cell occupied';
  if (Math.hypot(cell.x - player.pos.x, cell.z - player.pos.z) < 1.2) return 'you are standing there';
  return null;
}

function refreshGhost() {
  if (!state.buildMode) return;
  const s = style();
  ghost.scale.set((s.w || 2) / 2, (s.h || 2) / 2, (s.w || 2) / 2);
  ghost.position.copy(ghostCell());
  const msg = canBuildAt(ghost.position);
  ghost.material = msg ? ghostBad : new THREE.MeshStandardMaterial({ color: '#39ff9b', transparent: true, opacity: 0.35 });
  ghost.visible = true;
}


function makeBlockMesh(id) {
  const s = STYLES.find((x) => x.id === (id || 'wood')) || STYLES[0];
  let m;
  if (s.id === 'lamp') {
    m = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.3, 6), buildMat.wood);
    post.position.y = 0.65; m.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), buildMat.lamp);
    bulb.position.y = 1.35; m.add(bulb);
    const lt = new THREE.PointLight('#ffe9a8', 2.4, 11); lt.position.y = 1.4; m.add(lt);
  } else if (s.id === 'planter') {
    m = new THREE.Group();
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), buildMat.wood);
    tub.position.y = 0.25; m.add(tub);
    for (let k = 0; k < 3; k++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 5), buildMat.planter);
      leaf.position.set(-0.3 + k * 0.3, 0.8, (k % 2) * 0.2 - 0.1); m.add(leaf);
    }
  } else {
    m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), buildMat[s.id]);
  }
  m.castShadow = true; m.receiveShadow = true;
  m.userData.blockId = s.id;
  return m;
}

const remoteBlocks = new Map();
const blockKey = (x, y, z) => `${x}|${y}|${z}`;

function postBlocks(puts, dels) {
  fetch(API('/api/blocks'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: state.id, puts, dels }),
  }).catch(() => {});
}

function addRemoteBlock(b, mine) {
  const k = blockKey(b.x, b.y, b.z);
  if (remoteBlocks.has(k)) return;
  if (mine && state.blocks.some((s2) => s2.x === b.x && s2.y === b.y && s2.z === b.z)) return;
  const m = makeBlockMesh(b.m);
  m.position.set(b.x, b.y, b.z);
  scene.add(m);
  const s = STYLES.find((x) => x.id === b.m);
  if (s && s.solid) addBox(m, 2, 2, 2);
  remoteBlocks.set(k, { mesh: m, x: b.x, y: b.y, z: b.z });
}

function dropRemoteBlock(x, y, z) {
  const rec = remoteBlocks.get(blockKey(x, y, z));
  if (!rec) return;
  scene.remove(rec.mesh);
  const col = colliders.find((c) => c.mesh === rec.mesh);
  if (col) colliders.splice(colliders.indexOf(col), 1);
  remoteBlocks.delete(blockKey(x, y, z));
}

let lastChunk = '';
setInterval(() => {
  if (!state.playing) return;
  const cx = Math.round(player.pos.x / 32), cz = Math.round(player.pos.z / 32);
  const key = cx + ':' + cz;
  if (key === lastChunk) return;
  lastChunk = key;
  fetch(API(`/api/blocks?x=${Math.round(player.pos.x)}&z=${Math.round(player.pos.z)}&r=52`))
    .then((r) => r.json())
    .then((rows) => {
      for (const b of rows) addRemoteBlock(b, b.player === state.id);
      for (const [k, rec] of remoteBlocks) {
        if (Math.abs(rec.x - player.pos.x) > 88 || Math.abs(rec.z - player.pos.z) > 88) dropRemoteBlock(rec.x, rec.y, rec.z);
      }
    })
    .catch(() => {});
}, 2200);

function placeBlock() {
  const s = style();
  const cell = ghostCell();
  const msg = canBuildAt(cell);
  if (msg) return toast(msg);
  for (const [k, v] of Object.entries(s.cost)) {
    if ((state.inventory[k] || 0) < v) return toast(`need ${v} ${k}`);
  }
  for (const [k, v] of Object.entries(s.cost)) state.inventory[k] -= v;

  const m = makeBlockMesh(s.id);
  m.position.copy(cell);
  scene.add(m);
  if (s.solid) addBox(m, 2, 2, 2);
  state.blocks.push({ x: cell.x, y: cell.y, z: cell.z, m: s.id, solid: s.solid ? 1 : 0 });
  postBlocks([{ x: cell.x, y: cell.y, z: cell.z, m: s.id }], []);
  prog.stats.blocks++;
  if (propertyAt(cell.x, cell.z)?.owner === state.name) {
    bumpMissions('build', 'x');
    const styles = new Set(state.blocks.filter((b) => propertyAt(b.x, b.z)?.owner === state.name).map((b) => b.m));
    prog.progress.buildmix = styles.size;
    if (styles.size >= 4) completeMission(missionById('buildmix'));
  }
  checkAch();
  renderInv(); save(); refreshGhost();
}

function removeBlock() {
  const cell = ghostCell();
  const hit = colliders
    .filter((c) => Math.abs(c.mesh.position.x - cell.x) < 1.15 && Math.abs(c.mesh.position.z - cell.z) < 1.15 &&
      Math.abs(c.mesh.position.y - cell.y) < 3.4 && c.mesh.userData.blockId)
    .sort((a, b) => Math.abs(a.mesh.position.y - cell.y) - Math.abs(b.mesh.position.y - cell.y))[0];
  const decor = state.blocks.find((b) => !b.solid && Math.abs(b.x - cell.x) < 1.15 && Math.abs(b.z - cell.z) < 1.15 && Math.abs(b.y - cell.y) < 3.4);
  if (!hit && !decor) return toast('nothing to remove');
  if (hit) {
    const rec = state.blocks.find((b) => b.solid && Math.abs(b.x - hit.mesh.position.x) < 0.6 && Math.abs(b.z - hit.mesh.position.z) < 0.6);
    scene.remove(hit.mesh);
    colliders.splice(colliders.indexOf(hit), 1);
    if (rec) {
      const s = STYLES.find((x) => x.id === rec.m);
      if (s) for (const [k, v] of Object.entries(s.cost)) addRes(k, Math.ceil(v / 2));
      state.blocks.splice(state.blocks.indexOf(rec), 1);
      postBlocks([], [{ x: rec.x, y: rec.y, z: rec.z }]);
    }
  } else {
    scene.remove(decor.mesh);
    const s = STYLES.find((x) => x.id === decor.m);
    if (s) for (const [k, v] of Object.entries(s.cost)) addRes(k, Math.ceil(v / 2));
    state.blocks.splice(state.blocks.indexOf(decor), 1);
    postBlocks([], [{ x: decor.x, y: decor.y, z: decor.z }]);
  }
  renderInv(); save(); refreshGhost();
}

function pickStyle(i) {
  selectedStyle = clamp(i, 0, STYLES.length - 1);
  document.querySelectorAll('#hotbar .slot').forEach((el, k) => el.classList.toggle('on', k === selectedStyle));
  refreshGhost();
}
function renderHotbar() {
  const bar = document.getElementById('hotbar');
  bar.innerHTML = '';
  STYLES.forEach((s, i) => {
    const el = document.createElement('button');
    el.className = 'slot' + (i === selectedStyle ? ' on' : '');
    const have = Object.entries(s.cost).every(([k, v]) => (state.inventory[k] || 0) >= v);
    el.style.borderColor = have ? '' : '#ff6b6b55';
    el.innerHTML = `<b>${i + 1}</b><span>${s.label}</span>`;
    el.onclick = () => pickStyle(i);
    bar.appendChild(el);
  });
}

/* ============================ RESOURCE NODES ============================ */
const NODE_KINDS = {
  fiber: { color: '#7dff8f', geo: () => new THREE.ConeGeometry(0.5, 1.2, 5), yield: 'fiber' },
  scrap: { color: '#c8b18b', geo: () => new THREE.BoxGeometry(1, 0.7, 1), yield: 'scrap' },
  crystal: { color: '#b9a8ff', geo: () => new THREE.OctahedronGeometry(0.6), yield: 'crystal' },
};
const nodes = [];
function spawnNodes(kindId, count, cx, cz, r) {
  const kind = NODE_KINDS[kindId];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, rr = 6 + rnd() * r;
    const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    const m = new THREE.Mesh(kind.geo(), new THREE.MeshStandardMaterial({ color: kind.color, emissive: kind.color, emissiveIntensity: 0.5, roughness: 0.6 }));
    m.position.set(x, heightAt(x, z) + 0.6, z);
    m.castShadow = true;
    m.userData = { kind: kindId, cool: 0 };
    scene.add(m);
    nodes.push(m);
  }
}
spawnNodes('fiber', 14, D('green').x, D('green').z, D('green').r - 12);
spawnNodes('scrap', 12, D('trap').x, D('trap').z, D('trap').r - 14);
spawnNodes('crystal', 10, D('tunnels').x, D('tunnels').z, D('tunnels').r - 14);

/* ============================ PROPERTY ============================ */
function registerLots() {
  const e = D('estates');
  for (let i = 0; i < 6; i++) {
    const x = e.x - 45 + i * 18, z = e.z - 12;
    world.lots.push({ id: i + 1, x, z, owner: state.lots?.[i] ? state.name : null, price: 250 + i * 50 });
  }
}
function buyLot(lot) {
  if (lot.owner === state.name) return toast('already yours');
  if (state.buds < lot.price) return toast(`lot ${lot.id} costs ${lot.price} buds`);
  state.buds -= lot.price;
  state.lots = state.lots || {};
  state.lots[lot.id - 1] = 1;
  lot.owner = state.name;
  prog.stats.lots = Object.keys(state.lots || {}).length;
  bumpMissions('lots', 'x'); checkAch();
  state.buds += 0;
  toast(`LOT ${lot.id} is yours · build inside the marked area`);
  syncHud(); save();
}

/* ============================ CRAFT ============================ */
const RECIPES = [
  { id: 'wood', name: 'wood block', cost: { wood: 2 } },
  { id: 'stone', name: 'stone block', cost: { stone: 2 } },
  { id: 'brick', name: 'brick block', cost: { stone: 3, wood: 1 } },
  { id: 'glass', name: 'glass block', cost: { stone: 1, seeds: 1 } },
  { id: 'neon', name: 'neon block', cost: { seeds: 2, stone: 2 } },
  { id: 'gold', name: 'gold block', cost: { crystal: 1, stone: 2 } },
  { id: 'lamp', name: 'lamp post', cost: { wood: 2, scrap: 2 } },
  { id: 'planter', name: 'planter', cost: { wood: 1, fiber: 3 } },
];
function openCraft() {
  document.getElementById('craftPanel').classList.remove('hidden');
  const r = document.getElementById('recipes');
  r.innerHTML = '';
  for (const rec of RECIPES) {
    const can = Object.entries(rec.cost).every(([k, v]) => (state.inventory[k] || 0) >= v);
    const el = document.createElement('div');
    el.className = 'recipe' + (can ? '' : ' short');
    el.innerHTML = `<span>${rec.name} <em>${Object.entries(rec.cost).map(([k, v]) => `${Math.min(state.inventory[k] || 0, v)}/${v} ${k}`).join(' + ')}</em></span>`;
    const b = document.createElement('button');
    b.textContent = 'craft';
    b.className = can ? 'primary' : '';
    b.onclick = () => {
      if (!can) return toast('missing materials');
      for (const [k, v] of Object.entries(rec.cost)) state.inventory[k] -= v;
      addRes(rec.id, 1);
      selectedMat = rec.id;
      openCraft();
      save();
    };
    el.appendChild(b);
    r.appendChild(el);
  }
  renderInv();
}
function renderInv() {
  const el = document.getElementById('inv');
  if (!el) return;
  el.innerHTML = Object.entries(state.inventory).filter(([, v]) => v > 0)
    .map(([k, v]) => `<div class="invrow"><span>${k}</span><b>${v}</b></div>`).join('') || '<div class="invrow">empty</div>';
}

/* ============================ WARDROBE + GARAGE ============================ */
const SLOTS = [
  { key: 'hoodie', label: 'hoodie', opts: [['#39ff9b', 0], ['#a06bff', 0], ['#e8b53c', 0], ['#f2f4f0', 0], ['#ff5e5b', 60], ['#7fd7ff', 60]] },
  { key: 'pants', label: 'pants', opts: [['#2a3138', 0], ['#1a1a20', 0], ['#4a5560', 40], ['#5a3f2c', 40]] },
  { key: 'sneakers', label: 'sneakers', opts: [['#f2f4f0', 0], ['#39ff9b', 40], ['#e8b53c', 40], ['#ff5e5b', 40]] },
  { key: 'hat', label: 'hat', opts: [['cap', 0], ['beanie', 30], ['crown', 90], ['none', 0]] },
  { key: 'chain', label: 'chain', opts: [['off', 0], ['gold', 80]] },
  { key: 'glasses', label: 'shades', opts: [['off', 0], ['on', 55]] },
  { key: 'goat', label: 'GOAT outfit', opts: [['off', 0], ['on', 250]] },
  { key: 'paint', label: 'face paint', opts: [['off', 0], ['mask', 60], ['cross', 60], ['teeth', 60], ['blaze', 90]] },
  { key: 'hat', label: 'hat', opts: [['off', 0], ['bandana', 45], ['dcap', 55]] },
];
function openWardrobe() {
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('wardrobe').classList.remove('hidden');
  const box = document.getElementById('wSlots');
  box.innerHTML = '';
  for (const s of SLOTS) {
    const row = document.createElement('div');
    row.className = 'recipe';
    row.innerHTML = `<span>${s.label}</span>`;
    const wrap = document.createElement('span');
    for (const [val, price] of s.opts) {
      const b = document.createElement('button');
      b.textContent = val === 'off' ? '—' : val;
      b.style.marginLeft = '4px';
      if (price) b.title = `${price} buds`;
      b.onclick = () => {
        if (price && state.buds < price) return note(`need ${price} buds`);
        if (price) state.buds -= price;
        applySlot(s.key, val);
        note(`${s.label} → ${val}`);
        syncHud(); save(); openWardrobe();
      };
      wrap.appendChild(b);
    }
    row.appendChild(wrap);
    box.appendChild(row);
  }
  const gb = document.getElementById('wGarage');
  gb.innerHTML = '';
  for (const [type, spec] of Object.entries(VEHICLE_TYPES)) {
    const owned = (state.garage || []).includes(type);
    const row = document.createElement('div');
    row.className = 'recipe';
    row.innerHTML = `<span>${spec.label}</span>`;
    const b = document.createElement('button');
    b.textContent = owned ? 'spawn' : `${spec.price} buds`;
    b.onclick = () => {
      if (!owned) {
        if (state.buds < spec.price) return note(`need ${spec.price} buds`);
        state.buds -= spec.price;
        state.garage = [...(state.garage || []), type];
        note(`${spec.label} unlocked`);
      } else {
        const p = player.pos;
        buildVehicle(type, p.x + Math.sin(player.yaw) * 3, p.z + Math.cos(player.yaw) * 3);
        note(`${spec.label} delivered`);
      }
      syncHud(); save(); openWardrobe();
    };
    row.appendChild(b);
    gb.appendChild(row);
  }
}
function applySlot(key, val) {
  const c = state.cosmetics;
  if (key === 'chain') c.chain = val === 'gold';
  else if (key === 'glasses') c.glasses = val === 'on';
  else if (key === 'goat') c.goat = val === 'on';
  else if (key === 'hat' || key === 'paint') c[key] = val === 'off' ? '' : val;
  else c[key] = val;
  applyCosmetics();
}
const note = (t) => { document.getElementById('wNote').textContent = t; };
document.getElementById('openWardrobe').onclick = openWardrobe;
document.getElementById('closeWardrobe').onclick = () => {
  document.getElementById('wardrobe').classList.add('hidden');
  state.playing = true;
};

/* ============================ REALTIME MULTIPLAYER ============================ */
const peers = new Map();
window.__peers = peers;
window.__scene = scene;
window.__rig = rig;
window.__myEmote = (k) => myEmote(k);
window.__place = () => placeBlock();
window.__inside = () => inside && inside.kind;
window.__enter = (i) => enterInterior({ x: interiors[i].x, kind: interiors[i].kind, name: interiors[i].kind });
window.__ghost = () => ghostCell();
window.__remove = () => removeBlock();
window.__remote = remoteBlocks;
window.__say = (t) => { if (socket && socket.readyState === 1) socket.send(JSON.stringify({ t: 'chat', text: t })); };
let socket = null;
const chatLog = document.getElementById('chatLog');
const chatInput = document.getElementById('chatInput');
state.friends = state.friends || [];

function nameSprite(text, color) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g2 = c.getContext('2d');
  g2.fillStyle = '#05070acc'; g2.fillRect(0, 0, 256, 64);
  g2.fillStyle = color; g2.font = '700 28px ui-sans-serif,sans-serif'; g2.textAlign = 'center';
  g2.fillText(String(text).slice(0, 16), 128, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
}

const PEER_EMOTE = { wave: 0, dance: 0, point: 0, smoke: 0 };

function makeAvatar(color) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: '#c98d63', roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: '#20262b', roughness: 0.95 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.7, 0.34), cloth);
  torso.position.y = 1.02; torso.castShadow = true; g.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.4), skin);
  head.position.y = 1.62; head.castShadow = true; g.add(head);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.43), dark)).position.y = 1.85;
  for (const sx of [-0.16, 0.16]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.5, 0.2), dark);
    leg.position.set(sx, 0.42, 0); g.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.38), new THREE.MeshStandardMaterial({ color: '#eef2ee', roughness: 0.8 }));
    shoe.position.set(sx, 0.06, 0.05); g.add(shoe);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.17), cloth);
    arm.position.set(sx * 2.6, 0.98, 0);
    arm.userData.arm = true;
    g.add(arm);
  }
  g.userData.arms = g.children.filter((c) => c.userData.arm);
  return g;
}

function bubble(text) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(6,10,12,.92)';
  x.beginPath();
  x.roundRect(4, 4, 376, 62, 18);
  x.fill();
  x.fillStyle = '#e9f3ec';
  x.font = '600 26px ui-sans-serif,sans-serif';
  x.textAlign = 'center';
  const clipped = text.length > 40 ? text.slice(0, 38) + '…' : text;
  x.fillText(clipped, 192, 44);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addPeer(p) {
  if (!p.id || p.id === state.id) return;
  let e = peers.get(p.id);
  if (!e) {
    const g = makeAvatar(p.color || '#7fd7ff');
    const label = nameSprite(p.name, p.color || '#7fd7ff');
    label.position.y = 2.12; label.scale.set(1.6, 0.4, 1); g.add(label);
    g.userData = { ...g.userData, target: new THREE.Vector3(p.x, p.y, p.z), name: p.name, label, emote: '', emoteT: 0, bubble: null };
    scene.add(g);
    e = g;
    peers.set(p.id, g);
  }
  e.userData.target.set(p.x, p.y, p.z);
  e.userData.name = p.name;
  e.userData.yaw = p.yaw || 0;
  if (p.emote && e.userData.emote !== p.emote) { e.userData.emote = p.emote; e.userData.emoteT = 1.6; }
  e.visible = true;
}

function removePeer(id) {
  const g = peers.get(id);
  if (!g) return;
  scene.remove(g);
  peers.delete(id);
}

function peerSay(name, text) {
  for (const [, g] of peers) {
    if (g.userData.name !== name) continue;
    g.userData.label.material.map = bubble(text);
    g.userData.label.scale.set(2.4, 0.6, 1);
    clearTimeout(g.userData.bubble);
    g.userData.bubble = setTimeout(() => {
      g.userData.label.material.map = nameSprite(name, '#7fd7ff');
      g.userData.label.scale.set(1.6, 0.4, 1);
    }, 5000);
  }
}

function myEmote(kind) {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ t: 'emote', kind }));
  player.emote = kind; player.emoteT = 1.6;
  toast(kind);
}
document.querySelectorAll('[data-emote]').forEach((b) => { b.onclick = () => myEmote(b.dataset.emote); });
document.addEventListener('click', (e) => {
  if (settings.sound && e.target.closest('button')) click();
}, { passive: true });
addEventListener('keydown', (e) => {
  if (!state.playing) return;
  const map = { Digit1: 'wave', Digit2: 'dance', Digit3: 'point', Digit4: 'smoke' };
  if (map[e.code]) myEmote(map[e.code]);
});

function connectWS() {
  try {
    socket = new WebSocket(WS_URL());
    socket.onopen = () => socket.send(JSON.stringify({ t: 'hi', id: state.id, name: state.name, color: state.cosmetics.hoodie, x: player.pos.x, z: player.pos.z }));
    socket.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'welcome' && m.history) {
        for (const line of m.history) {
          const l = document.createElement('div');
          l.innerHTML = `<b>${line.name}</b> ${line.text}`;
          chatLog.appendChild(l);
        }
        while (chatLog.children.length > 7) chatLog.firstChild.remove();
      } else if (m.t === 'leave') {
        removePeer(m.id);
      } else if (m.t === 'blocks') {
        for (const b of m.puts || []) addRemoteBlock(b, m.id === state.id);
        for (const d of m.dels || []) dropRemoteBlock(d.x, d.y, d.z);
      } else if (m.t === 'emote') {
        const g2 = peers.get(m.id);
        if (g2) { g2.userData.emote = m.kind; g2.userData.emoteT = 1.6; }
      } else if (m.t === 'peers') {
        document.getElementById('online').textContent = m.n;
        const ids = new Set();
        for (const p of m.people) { if (p.id === state.id) continue; ids.add(p.id); addPeer(p); }
        for (const id of [...peers.keys()]) if (!ids.has(id)) removePeer(id);
      } else if (m.t === 'chat') {
        const line = document.createElement('div');
        line.innerHTML = `<b>${m.name}</b> ${m.text}`;
        chatLog.appendChild(line);
        while (chatLog.children.length > 7) chatLog.firstChild.remove();
        peerSay(m.name, m.text);
      }
    };
    socket.onclose = () => setTimeout(connectWS, 4000);
  } catch {}
}
setInterval(() => {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ t: 'pos', x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw }));
}, 90);

addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && state.playing) {
    if (chatInput.classList.contains('hidden')) { chatInput.classList.remove('hidden'); chatInput.focus(); }
    else {
      const text = chatInput.value.trim();
      if (text && socket?.readyState === 1) socket.send(JSON.stringify({ t: 'chat', text }));
      chatInput.value = '';
      chatInput.classList.add('hidden');
    }
  }
});
chatInput.addEventListener('keydown', (e) => { if (e.code === 'Enter') e.stopPropagation(); });

async function toggleFriend(slug) {
  const on = !state.friends.includes(slug);
  state.friends = on ? [...state.friends, slug] : state.friends.filter((f) => f !== slug);
  fetch(API('/api/friends'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: state.id, friend: slug, on }) }).catch(() => {});
  save();
  if (on) pushAch('crew_up');
  toast(on ? 'friend added' : 'friend removed');
}


/* ============================ SHARE ============================ */
const GAME_URL = () => location.href.split('#')[0];
const SHARE_TEXT = 'SMOKERZ SEKTION: THE UNDERGROUND — enter the sektion, build your world, find your legacy.';

async function copyLink() {
  try { await navigator.clipboard.writeText(GAME_URL()); toast('link copied'); } catch { toast(GAME_URL()); }
}
document.querySelectorAll('[data-share]').forEach((b) => {
  b.onclick = async () => {
    const kind = b.dataset.share;
    const url = encodeURIComponent(GAME_URL());
    const text = encodeURIComponent(SHARE_TEXT);
    if (kind === 'discord') { await copyLink(); window.open('https://discord.com/app', '_blank', 'noopener'); }
    else if (kind === 'facebook') window.open(`https://www.facebook.com/sharer/sharer.php?u=${url}`, '_blank', 'noopener');
    else if (kind === 'instagram') { await copyLink(); window.open('https://www.instagram.com/', '_blank', 'noopener'); }
    else if (kind === 'sms') location.href = `sms:?&body=${text}%20${url}`;
    else if (kind === 'native' && navigator.share) navigator.share({ title: 'Smokerz Sektion', text: SHARE_TEXT, url: GAME_URL() }).catch(() => {});
  };
});
if (navigator.share) document.getElementById('shareNative')?.classList.remove('hidden');
document.getElementById('closeBoard').onclick = () => document.getElementById('boardPanel').classList.add('hidden');
document.getElementById('btnCard').onclick = () => { document.getElementById('pause').classList.add('hidden'); openPlayerCard(state.id); };
async function openBoard() {
  document.getElementById('pause').classList.add('hidden');
  const panel = document.getElementById('boardPanel');
  const body = document.getElementById('boardBody');
  panel.classList.remove('hidden');
  body.innerHTML = '<p style="font-size:11px;color:var(--dim)">loading…</p>';
  try {
    const rows = await fetch(API('/api/players')).then((r) => r.json());
    const board = await fetch(API('/api/leaderboard')).then((r) => r.json());
    body.innerHTML = board.map((r, i) => `<button class="profrow boardrow" data-name="${r.name}"><span>#${i + 1} ${r.name || 'anon'}</span><b>${r.finds}</b></button>`).join('') || '<p style="font-size:11px">no hunters yet</p>';
    body.querySelectorAll('.boardrow').forEach((btn) => {
      const hit = rows.find((p) => p.name === btn.dataset.name);
      btn.onclick = () => { panel.classList.add('hidden'); if (hit) openPlayerCard(hit.id || hit.name); };
    });
  } catch { body.innerHTML = '<p style="font-size:11px">could not load</p>'; }
}
document.getElementById('lbLink').onclick = openBoard;

/* ============================ COMMUNITY ============================ */
const openUrl = (u) => { if (u) window.open(u, '_blank', 'noopener'); else toast('no link set'); };

function renderPeople() {
  const list = document.getElementById('peopleList');
  if (!list) return;
  list.innerHTML = creatorsDB.map((c) => `<div class="person">
    <div class="av" style="background:${c.color || '#39ff9b'}">${(c.name || '?').slice(0, 1).toUpperCase()}</div>
    <div><b>${c.name}</b><span>${c.role}</span></div>
    ${c.live ? '<span class="live">LIVE</span>' : ''}
    <button data-prof="${c.slug}">open</button></div>`).join('') || '<p class="save">no creators yet</p>';
  const news = document.getElementById('newsList');
  news.innerHTML = (newsDB || []).map((a) => `<div class="news"><b>${a.title}</b>${a.body || ''}</div>`).join('');
}
function openCommunity(mode) {
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('community').classList.remove('hidden');
  document.getElementById('comTitle').textContent = mode === 'streamers' ? 'MEET THE STREAMERS' : 'COMMUNITY BOARD';
  renderPeople();
}
function openProfile(c) {
  document.getElementById('community').classList.add('hidden');
  document.getElementById('profile').classList.remove('hidden');
  document.getElementById('pName').textContent = c.name;
  document.getElementById('pRole').textContent = c.role || 'CREATOR';
  document.getElementById('pBio').textContent = c.bio || '';
  const box = document.getElementById('pLinks');
  box.innerHTML = '';
  if (c.kick) {
    const w = document.createElement('button');
    w.className = 'primary';
    w.textContent = 'WATCH IN GAME';
    w.onclick = () => openStreams(String(c.kick).split('/').pop());
    box.appendChild(w);
  }
  for (const [label, url] of [['KICK PAGE', c.kick], ['DISCORD', c.discord], ['SOCIAL', c.social]]) {
    if (!url) continue;
    const b = document.createElement('button');
    b.className = 'primary';
    b.textContent = label;
    b.onclick = () => openUrl(url);
    box.appendChild(b);
  }
  const fb = document.createElement('button');
  fb.className = 'ghost';
  fb.textContent = state.friends.includes(c.name) ? 'UNFRIEND' : 'ADD FRIEND';
  fb.onclick = () => { toggleFriend(c.name); fb.textContent = state.friends.includes(c.name) ? 'UNFRIEND' : 'ADD FRIEND'; };
  box.appendChild(fb);
  if (!box.children.length) box.innerHTML = '<p class="save">no links set</p>';
}
document.getElementById('ctaDiscord').onclick = () => openUrl(OFFICIAL.discord);
document.getElementById('ctaWatch').onclick = () => openUrl(OFFICIAL.kick);
document.getElementById('ctaPeople').onclick = () => openCommunity('board');
document.getElementById('ctaStreamers').onclick = () => openCommunity('streamers');
document.getElementById('closeCommunity').onclick = () => {
  document.getElementById('community').classList.add('hidden');
  state.playing = true;
};
document.getElementById('closeProfile').onclick = () => {
  document.getElementById('profile').classList.add('hidden');
  state.playing = true;
};
document.addEventListener('click', (e) => {
  const slug = e.target.dataset?.prof;
  if (!slug) return;
  const c = creatorsDB.find((x) => x.slug === slug);
  if (c) openProfile(c);
});

/* ============================ JOURNAL / TRIALS ============================ */
const beacons = document.createElement('div');
beacons.innerHTML = '<div id="beacon" class="hidden"></div><div id="beaconLbl" class="hidden"></div>';
document.body.appendChild(beacons);

function syncJournal() {
  const lvlEl = document.getElementById('lvl');
  if (lvlEl) {
    lvlEl.textContent = prog.level;
    const need = xpFor(prog.level);
    document.getElementById('xpTxt').textContent = `${prog.xp}/${need}`;
    document.querySelector('#xpBar i').style.width = `${clamp((prog.xp / need) * 100, 0, 100)}%`;
  }
  const list = document.getElementById('jList');
  if (!list || list.parentElement.classList.contains('hidden')) return;
  list.innerHTML = '';
  for (const m of MISSIONS) {
    const done = prog.done[m.id];
    const got = Math.min(prog.progress[m.id] || 0, m.need);
    const row = document.createElement('div');
    row.className = 'mis' + (done ? ' done' : '');
    row.innerHTML = `<div><b>${m.cat}</b>${m.title}<span style="color:var(--dim);font-size:10px;display:block">${m.desc} · +${m.buds} buds +${m.xp} xp</span></div>
      <div style="display:flex;gap:8px;align-items:center"><div class="bar"><i style="width:${(got / m.need) * 100}%"></i></div><span style="font-size:10px;color:var(--dim)">${got}/${m.need}</span></div>`;
    const b = document.createElement('button');
    b.textContent = done ? 'done' : prog.active === m.id ? 'tracking' : 'track';
    if (!done) b.onclick = () => { prog.active = m.id; if (m.type === 'trial') startTrial(m.id); syncJournal(); save(); };
    row.appendChild(b);
    list.appendChild(row);
  }
  const s = prog.stats;
  document.getElementById('jStats').innerHTML = `
    <div class="invrow"><span>level</span><b>${prog.level}</b></div>
    <div class="invrow"><span>finds</span><b>${s.finds}</b></div>
    <div class="invrow"><span>rare+ found</span><b>${s.byRarity.rare + s.byRarity.epic + s.byRarity.legendary + s.byRarity.mythic}</b></div>
    <div class="invrow"><span>walked m</span><b>${Math.round(s.dist)}</b></div>
    <div class="invrow"><span>driven m</span><b>${Math.round(s.driven)}</b></div>
    <div class="invrow"><span>blocks placed</span><b>${s.blocks}</b></div>
    <div class="invrow"><span>achievements</span><b>${Object.keys(prog.ach).length}/${ACHIEVEMENT_COUNT}</b></div>`;
  document.getElementById('jTrack').textContent = prog.active ? `tracking: ${missionById(prog.active)?.title}` : 'no mission tracked';
}

const TRIALS = {
  race1: { name: 'Sektion circuit', limit: 95, cps: [[120, 0], [147, 147], [0, 208], [-147, 147], [-208, 0], [-147, -147], [0, -208], [147, -147]] },
  race2: { name: 'Greenlands trail', limit: 70, cps: [[178, 60], [210, 100], [178, 116], [146, 140], [178, 172]] },
};
let trial = null;

function startTrial(id) {
  const t = TRIALS[id];
  if (!t) return;
  trial = { id, i: 0, t0: performance.now(), t, meshes: [] };
  for (const [x, z] of t.cps) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 8, 20), new THREE.MeshStandardMaterial({ color: '#e8b53c', emissive: '#e8b53c', emissiveIntensity: 1.2 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, heightAt(x, z) + 2, z);
    scene.add(ring);
    trial.meshes.push(ring);
  }
  toast(`${t.name} · reach the rings · limit ${t.limit}s`);
  const el = document.createElement('div');
  el.id = 'trial';
  document.body.appendChild(el);
}
function updateTrial() {
  if (!trial) {
    document.getElementById('beacon').classList.add('hidden');
    document.getElementById('beaconLbl').classList.add('hidden');
    return;
  }
  const el = document.getElementById('trial');
  const secs = ((performance.now() - trial.t0) / 1000);
  if (secs > trial.t.limit) {
    el.textContent = `FAILED · ${secs.toFixed(1)}s over ${trial.t.limit}s · press track to retry`;
    for (const m of trial.meshes) scene.remove(m);
    prog.active = null;
    trial = null;
    setTimeout(() => el.remove(), 4000);
    return;
  }
  el.textContent = `${trial.t.name} · ${trial.i}/${trial.t.cps.length} · ${secs.toFixed(1)}s`;
  const cp = trial.t.cps[trial.i];
  const r = trial.meshes[trial.i];
  pointBeacon(r.position, `CHECKPOINT ${trial.i + 1}`);
  if (player.pos.distanceTo(r.position) < 4) {
    scene.remove(r);
    trial.i++;
    blip('rare');
    if (trial.i >= trial.t.cps.length) {
      el.textContent = `FINISHED · ${secs.toFixed(1)}s`;
      if (secs <= trial.t.limit) completeMission(missionById(trial.id));
      setTimeout(() => el.remove(), 3500);
      prog.active = null;
      trial = null;
    }
  }
}

function pointBeacon(pos, label) {
  const v = pos.clone().project(camera);
  const on = v.z < 1 && Math.abs(v.x) < 1.4 && Math.abs(v.y) < 1.4;
  const b = document.getElementById('beacon');
  const l = document.getElementById('beaconLbl');
  b.classList.toggle('hidden', !on);
  l.classList.toggle('hidden', !on);
  if (!on) return;
  b.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
  b.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  l.style.left = b.style.left;
  l.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight + 22}px`;
  l.textContent = label;
}

function objectiveFor(mission) {
  if (!mission) return null;
  if (mission.type === 'type') {
    const target = items.filter((i) => !i.userData.taken && mission.types.includes(i.userData.typeId))
      .sort((a, b) => a.position.distanceTo(player.pos) - b.position.distanceTo(player.pos))[0];
    return target ? { pos: target.position, label: target.userData.name } : null;
  }
  if (mission.type === 'vault') return { pos: new THREE.Vector3(D('tunnels').x + 6, 0, D('tunnels').z - 8), label: 'THE VAULT' };
  if (mission.type === 'lever') return { pos: new THREE.Vector3(D('tunnels').x - 34, 0, D('tunnels').z - 20), label: 'LEVERS' };
  if (mission.type === 'districts') return { pos: new THREE.Vector3(D('creator').x, 0, D('creator').z), label: 'CREATOR ROW' };
  if (mission.type === 'build' || mission.type === 'variety') return { pos: new THREE.Vector3(D('estates').x, 0, D('estates').z), label: 'YOUR LOT' };
  return null;
}

document.getElementById('btnJournal').onclick = () => {
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('journal').classList.remove('hidden');
  syncJournal();
};
document.getElementById('closeJournal').onclick = () => {
  document.getElementById('journal').classList.add('hidden');
  state.playing = true;
};
const ACHIEVEMENT_COUNT = 10;


/* ============================ STREAMS ============================ */
const streamPanel = document.getElementById('streamPanel');
const streamFrame = document.getElementById('streamFrame');
const streamList = document.getElementById('streamList');
const streamTitle = document.getElementById('streamTitle');

async function openStreams(slug) {
  streamPanel.classList.remove('hidden');
  state.playing = false;
  streamList.innerHTML = '';
  const roster = creatorsDB.length ? creatorsDB : [{ slug: 'traystrees50', name: 'Traystrees50', kick: 'traystrees50' }];
  for (const c of roster) {
    const handle = (c.kick || c.slug || '').split('/').pop();
    if (!handle) continue;
    const row = document.createElement('button');
    row.className = 'streamRow';
    row.innerHTML = `<b>${c.name || handle}</b><span class="dot"></span>`;
    row.onclick = () => loadStream(handle, c.name);
    streamList.appendChild(row);
    fetch(API(`/api/kick/${handle}`)).then((r) => r.json()).then((d) => {
      if (d.live) row.classList.add('live');
      else row.classList.add('off');
      row.querySelector('.dot').textContent = d.live ? `LIVE · ${d.viewers}` : 'offline';
    }).catch(() => {});
  }
  const first = slug || (roster[0] && (roster[0].kick || roster[0].slug)) || 'traystrees50';
  loadStream(String(first).split('/').pop(), roster[0]?.name);
}

function loadStream(handle, name) {
  streamTitle.textContent = `${name || handle} · kick.com/${handle}`;
  streamFrame.src = `https://player.kick.com/${handle}?autoplay=true&muted=false`;
  [...streamList.children].forEach((b) => b.classList.toggle('active', b.textContent.startsWith(name || handle)));
}

document.getElementById('closeStream').onclick = () => {
  streamPanel.classList.add('hidden');
  streamFrame.src = 'about:blank';
  state.playing = true;
};
document.getElementById('openStreams').onclick = () => openStreams();
document.getElementById('pauseStreams').onclick = () => { document.getElementById('pause').classList.add('hidden'); openStreams(); };
window.__openStreams = openStreams;


/* ============================ MINIMAP ============================ */
const mini = document.getElementById('mini');
const mctx = mini.getContext('2d');
let miniOn = localStorage.getItem('sz-mini') !== '0';
const miniBlocks = [];
let miniatureTick = 0;
for (const c of colliders) {
  const p = c.mesh && c.mesh.position;
  if (!p || (c.h || 0) < 4) continue;
  miniBlocks.push({ x: p.x, z: p.z, w: c.w, d: c.d });
}

let waypoint = null;
const want2 = (p) => Math.atan2(waypoint.x - p.x, waypoint.z - p.z) - camYaw;
const wpBar = document.getElementById('wpBar');
const wpDist = document.getElementById('wpDist');
const wpArrow = document.getElementById('wpArrow');
function setWaypoint(x, z) { waypoint = { x, z }; wpBar.classList.remove('hidden'); }
function clearWaypoint() { waypoint = null; wpBar.classList.add('hidden'); }
document.getElementById('wpClear').onclick = (e) => { e.stopPropagation(); clearWaypoint(); };
document.getElementById('mini').addEventListener('click', (e) => {
  if (!state.playing || inside) return;
  const r = e.currentTarget.getBoundingClientRect();
  const span = 130;
  const cx = player.pos.x + ((e.clientX - r.left) / r.width - 0.5) * span;
  const cz = player.pos.z + ((e.clientY - r.top) / r.height - 0.5) * span;
  setWaypoint(cx, cz);
  buzz(14);
});

function drawMini() {
  if (!miniOn) return;
  const W = mini.width, H = mini.height;
  const span = 130;
  const ox = player.pos.x, oz = player.pos.z;
  const px = (x) => ((x - ox) / span + 0.5) * W;
  const pz = (z) => ((z - oz) / span + 0.5) * H;
  mctx.fillStyle = 'rgba(8,11,13,.9)';
  mctx.fillRect(0, 0, W, H);
  // roads: the avenue grid the world is built on
  mctx.strokeStyle = '#2b3238';
  mctx.lineWidth = Math.max(4, (7 / span) * W);
  mctx.beginPath();
  mctx.moveTo(px(0), 0); mctx.lineTo(px(0), H);
  mctx.moveTo(0, pz(0)); mctx.lineTo(W, pz(0));
  mctx.stroke();
  // buildings as blocks (pre-filtered once)
  mctx.fillStyle = '#1c2328';
  for (const c of miniBlocks) {
    const x = px(c.x), z = pz(c.z);
    if (x < -20 || z < -20 || x > W + 20 || z > H + 20) continue;
    mctx.fillRect(x - (c.w / span) * W / 2, z - (c.d / span) * H / 2, Math.max(2, (c.w / span) * W), Math.max(2, (c.d / span) * H));
  }
  for (const d of DISTRICTS) {
    const x = px(d.x), z = pz(d.z);
    if (x < -40 || z < -40 || x > W + 40 || z > H + 40) continue;
    mctx.strokeStyle = d.accent + '66';
    mctx.beginPath(); mctx.arc(x, z, (d.r / span) * W, 0, Math.PI * 2); mctx.stroke();
  }
  if (waypoint) {
    const wx = px(waypoint.x), wz = pz(waypoint.z);
    mctx.fillStyle = '#ffd54a';
    mctx.beginPath(); mctx.arc(wx, wz, 4, 0, Math.PI * 2); mctx.fill();
    mctx.strokeStyle = '#ffd54a'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.arc(wx, wz, 8, 0, Math.PI * 2); mctx.stroke();
  }
  for (const it of items) {
    if (it.userData.taken) continue;
    const x = px(it.position.x), z = pz(it.position.z);
    if (x < 0 || z < 0 || x > W || z > H) continue;
    mctx.fillStyle = RARITY[it.userData.rarity].color;
    mctx.globalAlpha = 0.85; mctx.fillRect(x - 1.5, z - 1.5, 3, 3); mctx.globalAlpha = 1;
  }
  for (const n of npcSys.npcs) {
    const x = px(n.mesh.position.x), z = pz(n.mesh.position.z);
    mctx.fillStyle = '#e8b53c'; mctx.beginPath(); mctx.arc(x, z, 2.6, 0, Math.PI * 2); mctx.fill();
  }
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 2;
  mctx.beginPath(); mctx.moveTo(W / 2, H / 2 - 5); mctx.lineTo(W / 2 + 4, H / 2 + 4); mctx.lineTo(W / 2 - 4, H / 2 + 4); mctx.closePath(); mctx.stroke();
  mctx.fillStyle = '#8f9a93'; mctx.font = '9px ui-monospace,monospace'; mctx.textAlign = 'left';
  mctx.fillText('N', 4, 11);
}

document.getElementById('btnMini').onclick = () => {
  miniOn = !miniOn;
  localStorage.setItem('sz-mini', miniOn ? '1' : '0');
  mini.classList.toggle('hidden', !miniOn);
};

/* ============================ TUTORIAL ============================ */
const TUT = [
  'WASD or the left stick to move. Shift sprints, Space jumps, Ctrl crouches.',
  'Drag the mouse (or right side of the screen) to swing the camera. V cycles camera modes.',
  'Walk up to a glowing collectible and press E (or the E button) to take it.',
  'B opens build mode, C opens crafting. Everything you place, find or buy saves automatically.'
];
let tutStep = 0;
function showTut() {
  document.getElementById('tutStep').textContent = `${tutStep + 1} / ${TUT.length}`;
  document.getElementById('tutText').textContent = TUT[tutStep];
  document.getElementById('tut').classList.remove('hidden');
  state.playing = false;
}
function endTut() {
  localStorage.setItem('sz-tut', '1');
  document.getElementById('tut').classList.add('hidden');
  state.playing = true;
}
document.getElementById('tutNext').onclick = () => {
  tutStep++;
  if (tutStep >= TUT.length) endTut(); else showTut();
};
document.getElementById('tutSkip').onclick = () => { tutStep = 0; endTut(); };

/* ============================ BOOK + MAP ============================ */
function openBook() {
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('bookPanel').classList.remove('hidden');
  const grid = document.getElementById('bookGrid');
  grid.innerHTML = '';
  for (const t of TYPES) {
    const total = items.filter((i) => i.userData.typeId === t.id).length;
    const got = huntProgress.book[t.id] || 0;
    const el = document.createElement('div');
    el.className = 'bk';
    el.style.borderColor = got >= total && total ? RARITY[t.rarity].color : '';
    el.innerHTML = `<b style="color:${RARITY[t.rarity].color}">${RARITY[t.rarity].label}</b>${t.name}<span>${got} / ${total}${got >= total && total ? ' · COMPLETE' : ''}</span><span style="display:block;opacity:.6">${got ? t.hint : '???'}</span>`;
    grid.appendChild(el);
  }
  const c = document.getElementById('chalLine');
  c.textContent = `daily · ${challenges.daily.text} (${challenges.daily.got}/${challenges.daily.need}) +${challenges.daily.reward} · weekly · ${challenges.weekly.text} (${challenges.weekly.got}/${challenges.weekly.need}) +${challenges.weekly.reward}`;
  drawMap();
}
function drawMap() {
  const cv = document.getElementById('huntMap');
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.fillStyle = '#07090b'; ctx.fillRect(0, 0, W, H);
  const toPx = (x, z) => [(x / (HALF * 2) + 0.5) * W, (z / (HALF * 2) + 0.5) * H];
  for (const d of DISTRICTS) {
    const [px, py] = toPx(d.x, d.z);
    ctx.strokeStyle = d.accent + '55';
    ctx.beginPath(); ctx.arc(px, py, (d.r / (HALF * 2)) * W, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = d.accent; ctx.font = '8px ui-monospace,monospace'; ctx.textAlign = 'center';
    ctx.fillText(d.name.toUpperCase(), px, py + 3);
  }
  for (const it of items) {
    const [px, py] = toPx(it.position.x, it.position.z);
    if (it.userData.taken) {
      ctx.fillStyle = '#2a3530'; ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    } else {
      ctx.fillStyle = RARITY[it.userData.rarity].color;
      ctx.globalAlpha = 0.9; ctx.fillRect(px - 2, py - 2, 4, 4); ctx.globalAlpha = 1;
    }
  }
  const [px, py] = toPx(player.pos.x, player.pos.z);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(px, py - 4); ctx.lineTo(px + 3, py + 3); ctx.lineTo(px - 3, py + 3); ctx.closePath(); ctx.stroke();
  document.getElementById('bookNote').textContent = `${huntProgress.found.length} found · dim squares are taken, lit squares are still out there`;
}
document.getElementById('btnBook').onclick = openBook;
document.getElementById('closeBook').onclick = () => {
  document.getElementById('bookPanel').classList.add('hidden');
  state.playing = true;
};

/* ============================ MISSIONS ============================ */
const STEPS = [
  { key: 'hq', text: 'find the HQ (north)', done: () => player.pos.distanceTo(new THREE.Vector3(HQ.x, 0, HQ.z)) < 14 },
  { key: 'find', text: 'collect 5 eggs', done: () => huntProgress.book.egg >= 5 },
  { key: 'deliver', text: 'bring 3 seeds to the HQ', done: () => state.missions.deliver === 'done' },
  { key: 'drive', text: 'drive a ride 200m', done: () => (state.missions.driven || 0) > 200 },
  { key: 'build', text: 'place 6 blocks', done: () => state.blocks.length >= 6 },
  { key: 'tour', text: 'visit all nine districts', done: () => Object.keys(state.missions.visited || {}).length >= DISTRICTS.length },
];
function checkMissions() {
  const step = STEPS.find((s) => !state.missions[s.key]);
  if (!step) return;
  if (step.done()) {
    state.missions[step.key] = true;
    state.buds += 40;
    toast(`mission done: ${step.text} · +40 buds`);
    syncHud(); save();
  }
}
function syncHud() {
  const budsEl = document.getElementById('buds');
  if (budsEl.textContent !== String(state.buds)) {
    budsEl.textContent = state.buds;
    budsEl.classList.remove('pop'); void budsEl.offsetWidth; budsEl.classList.add('pop');
  }
  document.getElementById('finds').textContent = huntProgress.found.length;
  document.getElementById('findTotal').textContent = items.length;
  const cw = document.getElementById('comboWrap');
  if (cw) {
    cw.classList.toggle('hidden', combo.n < 2);
    document.getElementById('combo').textContent = 'x' + combo.n;
  }
  const step = STEPS.find((s) => !state.missions[s.key]);
  const idx = step ? STEPS.indexOf(step) + 1 : STEPS.length;
  document.getElementById('missionStep').textContent = `${idx}/${STEPS.length}`;
  document.getElementById('missionText').textContent = step ? step.text : 'all missions cleared';
}

/* ============================ SAVE ============================ */
let saveTimer = null;
function payload() {
  return {
    id: state.id, name: state.name, x: player.pos.x, y: player.pos.y, z: player.pos.z,
    buds: state.buds, prog, cosmetics: state.cosmetics, garage: state.garage || [], book: huntProgress.book, challenges, lots: state.lots, collected: state.collected,
    inventory: state.inventory, missions: state.missions, blocks: state.blocks,
  };
}
function save() {
  const data = payload();
  try { localStorage.setItem('sz-save', JSON.stringify(data)); } catch {}
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (Auth.auth.mode === 'cloud' || Auth.auth.mode === 'device') {
      Auth.storeAccountSave(data).catch(() => {});
    }
    if (Auth.auth.mode !== 'device') {
      fetch(API('/api/save'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(Auth.auth.token ? { authorization: `Bearer ${Auth.auth.token}` } : {}) },
        body: JSON.stringify(data),
      }).catch(() => {});
    }
  }, 900);
}

/* ============================ GHOSTS ============================ */
const ghosts = new Map();
async function pollPlayers() {
  try {
    const rows = await fetch(API('/api/players')).then((r) => r.json());
    for (const r of rows) {
      if (r.name === state.name) continue;
      let g = ghosts.get(r.name);
      if (!g) {
        g = new THREE.Group();
        const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.6, 3, 8), new THREE.MeshStandardMaterial({ color: r.cosmetics?.color || '#7fd7ff', transparent: true, opacity: 0.55 }));
        b.position.y = 1; g.add(b);
        const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.34), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
        tag.position.y = 2.1; g.add(tag);
        g.userData.tag = r.name;
        scene.add(g);
        ghosts.set(r.name, g);
      }
      g.position.set(r.x, r.y, r.z);
    }
  } catch {}
}

/* ============================ LOOP ============================ */
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.playing) {
    updatePlayer(dt);
    if (state.buildMode) refreshGhost();
    const dd = districtAt(player.pos.x, player.pos.z);
    if (dd && !inside) {
      state.missions.visited = state.missions.visited || {};
      if (!state.missions.visited[dd.id]) { state.missions.visited[dd.id] = 1; bumpMissions('districts', dd.id); checkAch(); }
    }
    if (state.inCar) {
      const add = Math.abs(state.inCar.speed) * dt * 3.6;
      state.missions.driven = (state.missions.driven || 0) + add;
      prog.stats.driven += add;
      bumpMissions('dist', add);
    } else prog.stats.dist += Math.hypot(player.vel.x, player.vel.z) * dt;
    checkMissions();
    updateTrial();
    if (!trial && prog.active) {
      const obj = objectiveFor(missionById(prog.active));
      if (obj) pointBeacon(obj.pos, obj.label);
    }
  }

  for (const it of items) {
    if (it.userData.taken) {
      if (it.userData.pop !== undefined && it.userData.pop < 1) {
        it.userData.pop += dt * 3;
        it.scale.setScalar(1 + it.userData.pop * 1.4);
        it.rotation.y += dt * 9;
        if (it.userData.pop >= 1) scene.remove(it);
      }
      continue;
    }
    if (it.position.distanceToSquared(player.pos) > 3600) continue;
    it.rotation.y += dt * 1.6;
    const pulse = 1 + Math.sin(performance.now() * 0.004 + it.position.x * 2) * 0.07;
    it.scale.setScalar(pulse);
    it.position.y = it.userData.base + Math.sin(performance.now() * 0.0022 + it.position.x) * 0.16;
  }
  for (const [id, g] of peers) {
    const d = g.position.distanceTo(player.pos);
    if (d > 140) { g.visible = false; continue; }
    g.visible = true;
    g.position.lerp(g.userData.target, clamp(dt * (d > 40 ? 3 : 8), 0, 1));
    if (g.userData.yaw !== undefined) g.rotation.y = g.userData.yaw;
    const em = g.userData.emote;
    if (g.userData.emoteT > 0) {
      g.userData.emoteT -= dt;
      const t = performance.now() * 0.006;
      if (em === 'wave') { g.userData.arms[0].rotation.z = 2.3 + Math.sin(t * 3) * 0.4; g.userData.arms[1].rotation.z = -0.1; }
      else if (em === 'dance') { g.rotation.y += dt * 5; g.userData.arms.forEach((a, i) => { a.rotation.z = Math.sin(t + i) * 1.2; }); }
      else if (em === 'point') { g.userData.arms[1].rotation.x = -1.4; }
      else if (em === 'smoke') { g.userData.arms[0].rotation.x = -1.1; }
      if (g.userData.emoteT <= 0) g.userData.arms.forEach((a) => { a.rotation.set(0, 0, 0); });
    }
    g.position.y = heightAt(g.position.x, g.position.z);
  }

  story.tick(performance.now());
  watchFps(dt);
  updateDust(dt);
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.userData.life -= dt * 1.4;
    b.userData.v.y -= dt * 7;
    b.position.addScaledVector(b.userData.v, dt);
    b.rotation.x += dt * 7; b.rotation.y += dt * 9;
    b.material.opacity = Math.max(0, b.userData.life);
    if (b.userData.life <= 0) { scene.remove(b); b.geometry.dispose(); b.material.dispose(); bursts.splice(i, 1); }
  }
  if (combo.n >= 2 && performance.now() - combo.at > 20000) combo.n = 0;
  if (state.playing && miniatureTick++ % 3 === 0) drawMini();
  if (state.playing && waypoint && !stickId && !inside) {
    const dx = waypoint.x - player.pos.x, dz = waypoint.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.6) { clearWaypoint(); buzz(20); }
    else {
      // swing the camera onto the bearing, then feed the stick camera-relative
      const want = Math.atan2(dx, dz);
      const turn = Math.atan2(Math.sin(want - camYaw), Math.cos(want - camYaw));
      camYaw += clamp(turn, -2.4 * dt, 2.4 * dt);
      const wx = dx / d, wz = dz / d;
      const c = Math.cos(camYaw), s = Math.sin(camYaw);
      move.x = -(wx * c - wz * s) / 1.2;
      move.y = (wx * s + wz * c) / 1.2;
      stickSprint = false;
    }
    wpDist.textContent = Math.round(d) + 'm';
    wpArrow.style.transform = `rotate(${((want2(player.pos) * 180) / Math.PI).toFixed(0)}deg)`;
  }
  else if (state.playing && !waypoint && !stickId && !inside) { move.x = 0; move.y = 0; }
  if (state.playing && !inside) {
    const beat = story.nearest(player.pos);
    const talk = beat ? null : npcSys.nearest(player.pos);
    const pick = talk || beat ? null : items.find((i) => !i.userData.taken && i.position.distanceTo(player.pos) < 2.6);
    if (pick && !talk && pick.position.distanceTo(player.pos) < 1.7) { collect(pick); buzz(16); }
    if (beat) hintEl.innerHTML = '<b>E</b> ' + beat.text;
    else if (talk) hintEl.innerHTML = '<b>E</b> talk to ' + talk.name;
    else if (pick) hintEl.innerHTML = '<b>E</b> take ' + pick.userData.name;
    hintEl.classList.toggle('hidden', !beat && !talk && !pick);
  } else hintEl.classList.add('hidden');
  if (state.playing) npcSys.update(dt, player.pos);

  // time of day (sky repainted ~10x/s, not per frame)
  skyState.t = (skyState.t + dt / 480) % 1;
  skyTick += dt;
  if (skyTick > 0.1) { skyTick = 0; paintSky(); }
  clockEl.textContent = (() => {
    const mins = Math.floor(skyState.t * 1440);
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    return `${h}:${m}`;
  })();

  // weather
  if (skyState.rain > 0.01) {
    const rp = rain.geometry.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      let y = rp.getY(i) - dt * 55;
      if (y < 0) y = 40;
      rp.setY(i, y);
      rp.setX(i, rp.getX(i) + dt * 6);
    }
    rp.needsUpdate = true;
    rain.position.set(camera.position.x, camera.position.y - 8, camera.position.z);
  }
  rain.visible = skyState.rain > 0.01;
  rain.material.opacity = 0.2 + skyState.rain * 0.55;

  // sway vegetation
  const t = performance.now() * 0.0009;
  for (let i = 0; i < trees.length; i++) {
    const tr = trees[i];
    tr.rotation.z = Math.sin(t + i) * 0.03 * skyState.wind;
  }

  // resource nodes respawn
  for (const n of nodes) {
    if (n.userData.cool > 0) {
      n.userData.cool -= dt;
      if (n.userData.cool <= 0) n.visible = true;
    }
  }

  // chunk culling
  for (const [key, grp] of world.chunks) {
    const [cx, cz] = key.split(',').map(Number);
    const dist = Math.hypot(cx * CELLS + CELLS / 2 - camera.position.x, cz * CELLS + CELLS / 2 - camera.position.z);
    grp.visible = dist < 210;
  }

  for (const it of items) {
    if (it.userData.taken) { it.visible = false; continue; }
    it.visible = it.position.distanceTo(camera.position) < 135;
  }

  if (window.__smoke) {
    const arr = window.__smoke.geometry.attributes.position;
    for (let i = 0; i < arr.count; i++) {
      let y = arr.getY(i) + dt * 0.45;
      if (y > 11) y = 0.4;
      arr.setY(i, y);
      arr.setX(i, arr.getX(i) + Math.sin(performance.now() * 0.0003 + i) * dt * 0.22);
    }
    arr.needsUpdate = true;
  }
  sky.position.set(camera.position.x, 0, camera.position.z);
  renderer.render(scene, camera);
}
animate();

/* ============================ MENU ============================ */
const COLORS = ['#39ff9b', '#a06bff', '#e8b53c', '#f4f7f2'];
const HATS = [['cap', 'C', 'cap'], ['beanie', 'B', 'beanie'], ['crown', 'K', 'crown'], ['none', 'N', 'no hat']];
const colorBox = document.getElementById('colors');
for (const c of COLORS) {
  const b = document.createElement('div');
  b.className = 'swatch'; b.style.background = c;
  b.onclick = () => { state.cosmetics.hoodie = c; applyCosmetics(); [...colorBox.children].forEach((x) => x.classList.remove('on')); b.classList.add('on'); };
  colorBox.appendChild(b);
}
colorBox.firstChild.classList.add('on');
const hatBox = document.getElementById('hats');
for (const [h, glyph, label] of HATS) {
  const b = document.createElement('div');
  b.className = 'hat'; b.textContent = glyph;
  b.title = label; b.setAttribute('aria-label', label);
  b.onclick = () => {
    state.cosmetics.hat = h === 'none' ? '' : h;
    applyCosmetics();
    [...hatBox.children].forEach((x) => x.classList.remove('on')); b.classList.add('on');
  };
  hatBox.appendChild(b);
}
hatBox.firstChild.classList.add('on');

for (const el of document.querySelectorAll('[data-crew]')) {
  const handle = el.dataset.crew;
  el.style.cursor = 'pointer';
  el.onclick = () => openStreams(handle);
  fetch(API(`/api/kick/${handle}`)).then((r) => r.json()).then((d) => {
    el.classList.add(d.live ? 'live' : 'off');
    el.title = d.live ? 'live now' : 'offline';
  }).catch(() => {});
}


/* ============================ ACCOUNTS UI ============================ */
let authTab = 'signin'; // signin | create | guest | recover
function authSignedIn(session) {
  document.getElementById('authFields').classList.add('hidden');
  document.getElementById('authNote').classList.add('hidden');
  const who = document.getElementById('authWho');
  who.classList.remove('hidden');
  who.textContent = `signed in as ${session.username || Auth.auth.username} · ${session.mode === 'cloud' ? 'cloud save on' : 'save kept on this device'}`;
  document.getElementById('signOut').classList.remove('hidden');
}
function setAuthTab(tab) {
  authTab = tab;
  for (const [id, t] of [['tabSignin', 'signin'], ['tabCreate', 'create'], ['tabGuest', 'guest']]) {
    document.getElementById(id).classList.toggle('on', t === tab);
  }
  document.getElementById('authFields').classList.toggle('hidden', tab === 'guest');
  document.getElementById('recoverField').classList.toggle('hidden', tab !== 'recover');
  document.getElementById('authGo').textContent =
    tab === 'create' ? 'CREATE ACCOUNT' : tab === 'recover' ? 'RESET PASSWORD' : 'SIGN IN';
  document.getElementById('authPass').autocomplete = tab === 'signin' ? 'current-password' : 'new-password';
  document.getElementById('authNote').textContent =
    tab === 'guest' ? 'guest progress saves on this device only — sign in to keep it everywhere'
    : tab === 'create' ? 'pick a username + password — your current progress becomes your account save'
    : tab === 'recover' ? 'enter your recovery code and a new password'
    : 'sign in to load your saved session';
}
document.getElementById('tabSignin').onclick = () => setAuthTab('signin');
document.getElementById('tabCreate').onclick = () => setAuthTab('create');
document.getElementById('tabGuest').onclick = () => setAuthTab('guest');
document.getElementById('authForgot').onclick = () => setAuthTab('recover');
document.getElementById('authGo').onclick = async () => {
  const note = document.getElementById('authNote');
  const username = document.getElementById('authUser').value.trim();
  const password = document.getElementById('authPass').value;
  const display = document.getElementById('name').value.trim() || username;
  if (!/^[a-z0-9_]{3,20}$/i.test(username)) { note.textContent = 'username: 3-20 letters, numbers or _'; return; }
  if (password.length < 8) { note.textContent = 'password needs 8+ characters'; return; }
  note.textContent = 'working…';
  const res = authTab === 'create'
    ? await Auth.register(username, password, display, state.id)
    : authTab === 'recover'
      ? await Auth.recover(username, document.getElementById('authRecover').value, password)
      : await Auth.login(username, password);
  if (res.error) { note.textContent = res.error; return; }
  if (res.playerId) { state.id = res.playerId; localStorage.setItem('sz-id', state.id); }
  if (res.display) document.getElementById('name').value = res.display;
  authSignedIn({ username, mode: res.mode });
  if (res.recoveryCode) {
    const who = document.getElementById('authWho');
    who.textContent = `signed in as ${username} · RECOVERY CODE ${res.recoveryCode} — screenshot it, it is shown once`;
  }
  toast(`welcome, ${username}`);
};
document.getElementById('signOut').onclick = async () => {
  save();
  await Auth.signOut();
  location.reload();
};

async function boot() {
  const session = await Auth.restoreSession().catch(() => ({ ok: false }));
  if (session.ok) {
    if (session.playerId) { state.id = session.playerId; localStorage.setItem('sz-id', state.id); }
    if (session.display) document.getElementById('name').value = session.display;
    authSignedIn(session);
  } else {
    const reachable = await Auth.apiReachable().catch(() => false);
    document.getElementById('authNote').textContent = reachable
      ? 'sign in to keep your save on every device'
      : 'accounts on this device for now — cloud sign-in turns on with the game server';
  }
  const local = localStorage.getItem('sz-save');
  if (local) {
    try { if (JSON.parse(local).id === state.id) document.getElementById('saveNote').textContent = 'local progress found'; } catch {}
  }
  const remote = await fetch(API(`/api/load/${state.id}`), { headers: Auth.auth.token ? { authorization: `Bearer ${Auth.auth.token}` } : {} }).then((r) => r.json()).catch(() => ({}));
  if (remote?.found) document.getElementById('saveNote').textContent = `welcome back ${remote.name || ''} · ${remote.collected?.length || 0} found`;
}
boot();

function applySave(data) {
  if (!data) return;
  player.pos.set(data.x ?? 0, data.y ?? 0, data.z ?? 18);
  rig.position.copy(player.pos);
  footBlob.position.set(player.pos.x, heightAt(player.pos.x, player.pos.z) + 0.03, player.pos.z);
  footBlob.scale.setScalar(player.onGround ? 1 : 0.7);
  state.buds = data.buds || 0;
  state.collected = data.collected || [];
  state.inventory = data.inventory || {};
  state.missions = data.missions || {};
  state.cosmetics = { ...state.cosmetics, ...(data.cosmetics || {}) };
  state.garage = data.garage || [];
  Object.assign(huntProgress.book, data.book || {});
  if (data.prog) Object.assign(prog, data.prog), prog.stats = { byRarity: {}, ...(data.prog.stats || {}) };
  huntProgress.found = (data.collected || []).map((id) => {
    const e = items.find((i) => i.userData.id === id);
    return e ? { id, typeId: e.userData.typeId, rarity: e.userData.rarity, x: +e.position.x.toFixed(1), z: +e.position.z.toFixed(1), d: e.userData.district, ts: Date.now() } : { id };
  });
  if (data.challenges) Object.assign(challenges.daily, data.challenges.daily || {}), Object.assign(challenges.weekly, data.challenges.weekly || {});
  applyCosmetics();
  bodyMat.color.set(state.cosmetics.color || '#39ff9b');
  for (const it of items) if (state.collected.includes(it.userData.id)) { it.userData.taken = true; scene.remove(it); }
  for (const b of data.blocks || []) {
    const m = makeBlockMesh(b.m);
    m.position.set(b.x, b.y, b.z);
    scene.add(m);
    if (b.solid !== 0) addBox(m, 2, 2, 2);
    state.blocks.push(b);
  }
  syncHud(); renderInv();
}

const LOAD_TIPS = ['waking the underground…', 'warming the neon…', 'counting every hidden find…', 'the goat is watching…'];
document.getElementById('play').onclick = async () => {
  const load = document.getElementById('loading');
  load.classList.remove('hidden');
  document.getElementById('loadTip').textContent = LOAD_TIPS[Math.floor(Math.random() * LOAD_TIPS.length)];
  const name = document.getElementById('name').value.trim();
  state.name = name || 'anon' + Math.floor(Math.random() * 900 + 100);
  const accountSave = await Auth.loadAccountSave().catch(() => null);
  if (accountSave) applySave(accountSave);
  const remote = accountSave ? {} : await fetch(API(`/api/load/${state.id}`), { headers: Auth.auth.token ? { authorization: `Bearer ${Auth.auth.token}` } : {} }).then((r) => r.json()).catch(() => ({}));
  if (remote?.found) applySave(remote);
  const local = localStorage.getItem('sz-save');
  if (local) {
    try {
      const p = JSON.parse(local);
      const base = accountSave || (remote?.found ? remote : null);
      if (p.id === state.id && (!base || (p.collected?.length || 0) > (base.collected?.length || 0))) applySave(p);
      else if (base && p.id === state.id) {
        // merge: never lose finds or buds from either copy
        const merged = [...new Set([...(base.collected || []), ...(p.collected || [])])];
        if (merged.length > (base.collected?.length || 0) || (p.buds || 0) > state.buds) {
          applySave({ ...base, collected: merged, buds: Math.max(base.buds || 0, p.buds || 0) });
        }
      }
    } catch {}
  }
  if (Auth.auth.username) state.name = document.getElementById('name').value.trim() || Auth.auth.username;
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  if (isTouch || matchMedia('(pointer: coarse)').matches || innerWidth < 820) document.getElementById('mobile').classList.remove('hidden');
  state.playing = true;
  applyCosmetics();
  camYaw = player.yaw + Math.PI;
  syncHud(); syncJournal(); connectWS(); storyBoot();
  pollPlayers();
  setInterval(pollPlayers, 8000);
  setTimeout(() => load.classList.add('hidden'), 1100);
  if (settings.sound) { ambient(true); music(true); }
  setInterval(save, 20000);
  mini.classList.toggle('hidden', !miniOn);
  if (!localStorage.getItem('sz-tut')) setTimeout(showTut, 500);
};

document.getElementById('btnWeather').onclick = () => {
  skyState.rain = skyState.rain > 0.01 ? 0 : 0.8;
  toast(skyState.rain ? 'rain rolling in' : 'clearing up');
  scene.fog.far = skyState.rain ? 150 : 280;
};
document.getElementById('btnBuild').onclick = toggleBuild;
document.getElementById('btnCraft').onclick = openCraft;
document.getElementById('closeCraft').onclick = () => document.getElementById('craftPanel').classList.add('hidden');
document.getElementById('btnMenu').onclick = pause;
document.getElementById('resume').onclick = () => { document.getElementById('pause').classList.add('hidden'); state.playing = true; };
document.getElementById('saveNow').onclick = () => { save(); document.getElementById('pauseNote').textContent = 'saved'; };
document.getElementById('toMenu').onclick = () => location.reload();
function pause() {
  state.playing = false;
  document.getElementById('pause').classList.remove('hidden');
}

/* ============================ SETTINGS ============================ */
function applyQuality() {
  const ratio = settings.quality === 'high' ? Math.min(devicePixelRatio, 2) : settings.quality === 'low' ? 1 : Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(innerWidth < 820 ? Math.min(ratio, 1.2) : ratio);
  renderer.shadowMap.enabled = settings.quality !== 'low';
  sun.castShadow = settings.quality !== 'low';
  scene.traverse((o) => { if (o.isMesh) o.castShadow = settings.quality !== 'low' && o.castShadow; });
}
{
  const sens = document.getElementById('setSens');
  const q = document.getElementById('setQuality');
  const snd = document.getElementById('setSound');
  sens.value = settings.sens;
  q.value = settings.quality;
  snd.checked = settings.sound;
  sens.oninput = () => { settings.sens = Number(sens.value); localStorage.setItem('sz-sens', settings.sens); };
  q.onchange = () => { settings.quality = q.value; localStorage.setItem('sz-q', settings.quality); applyQuality();

// auto-degrade once if the machine is struggling, never auto-upgrade
var fpsSamples = 0, fpsTime = 0, qualityLocked = false;
function watchFps(dt) {
  if (qualityLocked || settings.quality === 'low') return;
  fpsSamples++;
  fpsTime += dt;
  if (fpsTime < 4) return;
  const fps = fpsSamples / fpsTime;
  fpsSamples = 0; fpsTime = 0;
  if (fps < 32) {
    settings.quality = 'low';
    localStorage.setItem('sz-q', 'low');
    document.getElementById('setQuality').value = 'low';
    applyQuality();
    qualityLocked = true;
    toast('quality lowered for smooth play');
  }
} };
  snd.onchange = () => { settings.sound = snd.checked; localStorage.setItem('sz-snd', settings.sound ? '1' : '0'); ambient(settings.sound); };
}
applyQuality();

// auto-degrade once if the machine is struggling, never auto-upgrade
var fpsSamples = 0, fpsTime = 0, qualityLocked = false;
function watchFps(dt) {
  if (qualityLocked || settings.quality === 'low') return;
  fpsSamples++;
  fpsTime += dt;
  if (fpsTime < 4) return;
  const fps = fpsSamples / fpsTime;
  fpsSamples = 0; fpsTime = 0;
  if (fps < 32) {
    settings.quality = 'low';
    localStorage.setItem('sz-q', 'low');
    document.getElementById('setQuality').value = 'low';
    applyQuality();
    qualityLocked = true;
    toast('quality lowered for smooth play');
  }
}

addEventListener('beforeunload', save);

// debug handles for QA
window.__sz = state;
window.__szp = player;
window.__items = items;
window.__vehicles = vehicles;
window.__getInside = () => inside;
window.__hunt = hunt;
window.__hp = huntProgress;
// phones: keep the tab row short — map and streams join the action cluster
if (innerWidth < 700) {
  const btns = document.querySelector('#mobile .btns');
  for (const id of ['btnMini', 'openStreams']) {
    const b = document.getElementById(id);
    if (b && btns) { b.classList.add('sec'); b.removeAttribute('class'); b.classList.add('sec'); btns.appendChild(b); }
  }
}
window.__move = move;
window.__story = story;
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/smokerz-sektion-the-underground/sw.js').catch(() => {});
window.__look = (yaw, dist) => { camYaw = yaw; if (dist) player.camDist = dist; };
window.__collect = (m) => collect(m);
window.__prog = prog;
window.__community = () => community;
window.__startTrial = (id) => startTrial(id);
window.__trial = () => trial;
window.__updTrial = () => { try { updateTrial(); return document.getElementById('trial').textContent; } catch (e) { return 'ERR ' + e.message; } };
window.__bump = (k, v) => bumpMissions(k, v);
window.__ch = challenges;
