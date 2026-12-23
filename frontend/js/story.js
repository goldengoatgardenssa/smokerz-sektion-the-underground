// THE SUPPLY RUN — six-beat plot chain with world markers.
import * as THREE from 'three';

const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, side: THREE.DoubleSide, toneMapped: false });

function ring(x, y, z, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.6, 30), glowMat(color));
  m.renderOrder = 3;
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y + 0.06, z);
  return m;
}

function manifest(x, y, z) {
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.1),
    new THREE.MeshStandardMaterial({ color: '#f4eeda', roughness: 0.85, emissive: '#6b6350', emissiveIntensity: 0.6 }));
  board.position.y = 0.9; g.add(board);
  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: '#c8a13c', metalness: 0.7, roughness: 0.4 }));
  clip.position.y = 1.02; g.add(clip);
  for (let i = 0; i < 4; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.03), new THREE.MeshBasicMaterial({ color: '#5c5748' }));
    line.position.set(0, 0.8 - i * 0.16, 0.05); g.add(line);
  }
  g.position.set(x, y, z);
  g.userData.spin = true;
  g.scale.setScalar(1.15);
  return g;
}

function decoder(x, y, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.6),
    new THREE.MeshStandardMaterial({ color: '#2b333a', roughness: 0.7 }));
  body.position.y = 0.5; g.add(body);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.34),
    new THREE.MeshBasicMaterial({ color: '#39ff9b' }));
  screen.position.set(0, 0.55, 0.31); g.add(screen);
  const dish = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: '#8d99a5', metalness: 0.6, roughness: 0.4 }));
  dish.position.set(0, 0.94, 0); dish.rotation.x = -0.5; g.add(dish);
  g.position.set(x, y, z);
  return g;
}

function relay(x, y, z) {
  const g = new THREE.Group();
  for (const sx of [-0.35, 0.35]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: '#6f7772', metalness: 0.5, roughness: 0.6 }));
    leg.position.set(sx, 1.1, 0); g.add(leg);
  }
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 18),
    new THREE.MeshStandardMaterial({ color: '#cfc3ff', emissive: '#6a4fd0', emissiveIntensity: 1.1 }));
  coil.position.y = 1.9; g.add(coil);
  g.position.set(x, y, z);
  return g;
}

function seal(x, y, z) {
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.5, 12),
    new THREE.MeshStandardMaterial({ color: '#3a3330', roughness: 0.9 }));
  plinth.position.y = 0.25; g.add(plinth);
  const medal = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 18),
    new THREE.MeshStandardMaterial({ color: '#e8b53c', metalness: 0.8, roughness: 0.3, emissive: '#7a5410', emissiveIntensity: 0.7 }));
  medal.rotation.x = Math.PI / 2; medal.position.y = 0.72; g.add(medal);
  g.position.set(x, y, z);
  g.userData.spin = true;
  return g;
}

export function createStory({ scene, heightAt, districts }) {
  const at = (id, dx = 0, dz = 0) => {
    const d = districts.find((x) => x.id === id);
    return [d.x + dx, d.z + dz];
  };
  const beats = [];
  const push = (kind, pos, color, text, build) => {
    const y = heightAt(pos[0], pos[1]) + 0.35;
    const group = new THREE.Group();
    const r = ring(pos[0], y, pos[1], color);
    scene.add(r);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, toneMapped: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.set(pos[0], y + 0.12, pos[1]);
    halo.renderOrder = 2;
    scene.add(halo);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 7, 12, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }));
    col.position.set(pos[0], y + 3.5, pos[1]);
    scene.add(col);
    const prop = build(pos[0], y, pos[1]);
    scene.add(prop);
    beats.push({ kind, x: pos[0], z: pos[1], group, ring: r, prop, color, text });
    return beats.length - 1;
  };

  // 0 brief at the HQ, 1 manifest at the BONDED warehouse door, 2 decoder stall,
  // 3 relay in the tunnels, 4 seal in the arena, 5 delivery on Creator Row
  const beacon = (color) => (x, y, z) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4 }));
    m.position.set(x, y + 2.5, z);
    m.userData.spin = true;
    return m;
  };
  push('brief', at('sektion', 0, -18), '#39ff9b', 'the founder is outside the HQ', beacon('#39ff9b'));
  push('manifest', at('docks', 42.4, 12), '#ffb46b', 'BONDED warehouse, docks', (x, y, z) => manifest(x, y + 0.1, z));
  push('decoder', at('bazaar', 22, 34), '#ff9ecb', 'the decoder stall, bazaar', (x, y, z) => decoder(x, y, z));
  push('relay', at('tunnels', 6, -16), '#cfc3ff', 'the relay mast, tunnels', (x, y, z) => relay(x, y, z));
  push('seal', at('arena', 0, 0), '#ff6b6b', 'the seal, arena pit', (x, y, z) => seal(x, y, z));
  push('deliver', at('creator', 0, 6), '#7fd7ff', 'Murphy on Creator Row', beacon('#7fd7ff'));

  let step = 0;

  function paint() {
    beats.forEach((b, i) => {
      const active = i === step;
      b.ring.visible = i >= step;
      b.prop.visible = i >= step;
      b.ring.material.opacity = active ? 1 : 0.35;
    });
  }
  paint();

  function nearest(pos) {
    const b = beats[step];
    if (!b) return null;
    return Math.hypot(pos.x - b.x, pos.z - b.z) < 3 ? b : null;
  }

  function tick(t) {
    for (const b of beats) {
      if (!b.ring.visible) continue;
      b.ring.scale.setScalar(1 + Math.sin(t * 0.003) * 0.06);
      if (b.prop.userData.spin) b.prop.rotation.y = t * 0.0016;
    }
  }

  return {
    beats,
    get step() { return step; },
    set step(v) { step = v; paint(); },
    nearest,
    tick,
    beat: () => beats[step] || null,
  };
}
