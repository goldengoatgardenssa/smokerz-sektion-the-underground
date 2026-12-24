// Street NPCs: wander a small route, talk when you get close, hand out fetch quests.
import * as THREE from 'three';

const DIALOGUE = [
  ['Wino87', 'the sektion runs on buds, not luck', 'bring me 3 bongs and I will pay for the round'],
  ['Murphy', 'goat statue north of the avenue glows at night', 'touch it and the vault levers wake up'],
  ['LadyLotus', 'seeds in the greenlands, gold in the tunnels', '3 seed packets gets you my spare coil'],
  ['Perpertium', 'hop the tunnel mouth past the estates', 'bring me 3 goat statues and I will show you the vault'],
  ['Kiwi', 'races run the ring road at night', 'find me 3 golden bongs and the sport car is yours'],
];

const GREETINGS = ['yo', 'sup', 'watch the lamps', 'stash got raided', 'need something?', 'keep it moving'];

export function createNPCs({ scene, heightAt, addFollower }) {
  const npcs = [];
  const labelCache = new Map();

  const nameSprite = (name, color) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(5,8,10,.72)';
    g.fillRect(0, 0, 256, 64);
    g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(1, 1, 254, 62);
    g.fillStyle = color; g.font = '700 28px ui-sans-serif,sans-serif'; g.textAlign = 'center';
    g.fillText(name, 128, 43);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const bubbleSprite = (text) => {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(6,10,12,.9)';
    g.beginPath();
    g.roundRect(4, 4, 312, 66, 16);
    g.fill();
    g.fillStyle = '#e9f3ec';
    g.font = '600 30px ui-sans-serif,sans-serif';
    g.textAlign = 'center';
    g.fillText(text, 160, 47);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const spawn = (x, z, name, color, route) => {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.66, 4, 10), body);
    torso.position.y = 1.02; torso.castShadow = true; g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: '#c98f63', roughness: 0.9 }));
    head.position.y = 1.66; head.castShadow = true; g.add(head);
    for (const sx of [-0.16, 0.16]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.42, 3, 8), new THREE.MeshStandardMaterial({ color: '#22282d', roughness: 0.9 }));
      leg.position.set(sx, 0.36, 0); g.add(leg);
    }
    const pc = document.createElement('canvas');
    pc.width = pc.height = 64;
    const pg = pc.getContext('2d');
    pg.fillStyle = '#f7f1e4'; pg.fillRect(0, 0, 64, 64);
    pg.fillStyle = '#12161a';
    const v = Math.floor(Math.random() * 3);
    if (v === 0) { pg.fillRect(28, 8, 8, 48); pg.fillRect(8, 22, 48, 7); }
    else if (v === 1) { pg.beginPath(); pg.moveTo(16, 18); pg.lineTo(30, 26); pg.lineTo(16, 34); pg.fill(); pg.beginPath(); pg.moveTo(48, 18); pg.lineTo(34, 26); pg.lineTo(48, 34); pg.fill(); pg.fillRect(14, 36, 36, 3); }
    else { pg.fillRect(12, 38, 40, 14); pg.fillStyle = '#f7f1e4'; for (let i = 0; i < 4; i++) pg.fillRect(16 + i * 10, 38, 3, 14); }
    pg.fillStyle = '#c42a2c'; pg.beginPath(); pg.ellipse(32, 52, 11, 4, 0, 0, Math.PI * 2); pg.fill();
    const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace;
    const paint = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.32), new THREE.MeshBasicMaterial({ map: ptex, transparent: true, toneMapped: false }));
    paint.position.set(0, 1.66, 0.247); g.add(paint);

    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.52),
      new THREE.MeshBasicMaterial({ map: nameSprite(name, color), transparent: true, depthWrite: false })
    );
    label.position.y = 2.18; g.add(label);
    labelCache.set(name, label);

    g.position.set(x, heightAt(x, z), z);
    scene.add(g);
    const npc = { name, color, mesh: g, label, route, i: 0, wait: 1 + Math.random() * 2, yaw: 0, quest: null, talkStep: 0, bubbleT: null };
    npcs.push(npc);
    return npc;
  };

  spawn(0, -18, 'TRAYSTREES50', '#39ff9b', [[0, -18], [0, -24]]);
  spawn(-13, 12, 'Wino87', '#e8b53c', [[-13, 12], [-13, -14]]);
  spawn(14, -6, 'Murphy', '#a06bff', [[14, -6], [15, 22]]);
  spawn(6, 34, 'LadyLotus', '#39ff9b', [[6, 34], [6, 12]]);
  spawn(-16, -22, 'Perpertium', '#ff7a59', [[-16, -22], [-11, -30]]);
  spawn(17, 40, 'Kiwi', '#7fd7ff', [[17, 40], [11, 30]]);

  addFollower?.(npcs);

  function update(dt, playerPos) {
    for (const n of npcs) {
      const [tx, tz] = n.route[n.i];
      const dx = tx - n.mesh.position.x, dz = tz - n.mesh.position.z;
      const d = Math.hypot(dx, dz);
      const near = n.mesh.position.distanceTo(playerPos) < 6;
      if (d < 0.7) {
        n.wait -= dt;
        if (n.wait <= 0) { n.i = (n.i + 1) % n.route.length; n.wait = 2 + Math.random() * 3; }
      } else if (!near) {
        const s = Math.min(1, 1.4 * dt);
        n.mesh.position.x += dx * s;
        n.mesh.position.z += dz * s;
        n.yaw = Math.atan2(dx, dz);
      }
      n.mesh.position.y = heightAt(n.mesh.position.x, n.mesh.position.z);
      const t2 = performance.now() * 0.002;
      if (near) {
        n.mesh.rotation.y = Math.atan2(playerPos.x - n.mesh.position.x, playerPos.z - n.mesh.position.z);
        n.mesh.position.y += Math.sin(t2 * 3) * 0.012;              // idle weight shift
      } else {
        n.mesh.rotation.y = n.yaw + Math.sin(t2 + n.mesh.position.x) * 0.16;
        n.mesh.position.y += Math.abs(Math.sin(t2 * 1.6 + n.mesh.position.z)) * 0.03; // walking bob
      }
      if (near && !n.bubbleT) {
        n.bubbleT = setTimeout(() => {
          n.label.material.map = bubbleSprite(GREETINGS[(Math.random() * GREETINGS.length) | 0]);
          n.greeting = true;
          n.bubble = 2400;
          setTimeout(() => { n.label.material.map = nameSprite(n.name, n.color); n.greeting = false; n.bubbleT = null; }, n.bubble);
        }, 600);
      }
      if (!near && n.greeting) { n.label.material.map = nameSprite(n.name, n.color); n.greeting = false; }
      const face = n.mesh.position.distanceTo(playerPos);
      n.label.material.opacity = face < 12 ? 1 : 0;
      n.label.visible = face < 22;
    }
  }

  function nearest(pos) {
    let best = null, bd = 3.4;
    for (const n of npcs) {
      const d = n.mesh.position.distanceTo(pos);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  function line(npc) {
    const lines = (DIALOGUE.find((d) => d[0] === npc.name) || ['', '...']).slice(1);
    const text = lines[Math.min(npc.talkStep, lines.length - 1)];
    npc.talkStep = Math.min(npc.talkStep + 1, lines.length);
    return { text, done: npc.talkStep >= lines.length };
  }

  return { npcs, update, nearest, line };
}
