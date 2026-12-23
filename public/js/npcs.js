// Street NPCs: wander a small route, talk when you get close, hand out fetch quests.
import * as THREE from 'three';

const DIALOGUE = [
  ['Wino87', 'the sektion runs on buds, not luck', 'bring me 3 bongs and I will pay for the round'],
  ['Murphy', 'goat statue north of the avenue glows at night', 'touch it and the vault levers wake up'],
  ['LadyLotus', 'seeds in the greenlands, gold in the tunnels', '3 seed packets gets you my spare coil'],
];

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
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.52),
      new THREE.MeshBasicMaterial({ map: nameSprite(name, color), transparent: true, depthWrite: false })
    );
    label.position.y = 2.18; g.add(label);
    labelCache.set(name, label);

    g.position.set(x, heightAt(x, z), z);
    scene.add(g);
    const npc = { name, mesh: g, label, route, i: 0, wait: 1 + Math.random() * 2, yaw: 0, quest: null, talkStep: 0 };
    npcs.push(npc);
    return npc;
  };

  spawn(-13, 12, 'Wino87', '#e8b53c', [[-13, 12], [-13, -14]]);
  spawn(14, -6, 'Murphy', '#a06bff', [[14, -6], [15, 22]]);
  spawn(6, 34, 'LadyLotus', '#39ff9b', [[6, 34], [6, 12]]);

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
      n.mesh.rotation.y = n.yaw + Math.sin(performance.now() * 0.002 + n.mesh.position.x) * 0.05;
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
