import { API } from './api.js';
// Community layer: founder HQ, creator row from the database, directory + announcements data.
import * as THREE from 'three';

export const OFFICIAL = {
  discord: 'https://discord.gg/TvJe6BV7ge',
  kick: 'https://kick.com/traystrees50',
};

const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

function board(tex, w, h) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
}

export async function loadCommunity() {
  const [creators, news] = await Promise.all([
    fetch(API('/api/creators')).then((r) => r.json()).catch(() => []),
    fetch(API('/api/announcements')).then((r) => r.json()).catch(() => []),
  ]);
  return { creators, news };
}

/** Builds the HQ and every creator structure; returns interactive points. */
export function buildCommunity({ scene, heightAt, rnd, creatorRow, addBox, M }) {
  const points = [];
  const hq = { x: creatorRow.x, z: creatorRow.z + 34 };

  const solid = (w, d, h, mat, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, heightAt(x, z) + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    addBox(m, w, d, h);
    return m;
  };

  /* ---- Traystrees50 HQ ---- */
  solid(26, 20, 14, M.dark, hq.x, hq.z);
  solid(28, 1.2, 2, M.gold, hq.x, hq.z + 10.2);

  const hqSign = board(canvasTex(1024, 192, (g) => {
    g.fillStyle = '#05070a'; g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = '#e8b53c'; g.lineWidth = 10; g.strokeRect(10, 10, 1004, 172);
    g.fillStyle = '#39ff9b'; g.font = '900 96px ui-sans-serif,sans-serif'; g.textAlign = 'center';
    g.fillText('TRAYSTREES50', 512, 112);
    g.fillStyle = '#e8b53c'; g.font = '700 34px ui-monospace,monospace';
    g.fillText('FOUNDER · SEKTION HQ', 512, 158);
  }), 18, 3.4);
  hqSign.position.set(hq.x, heightAt(hq.x, hq.z + 10.3) + 9, hq.z + 10.3);
  scene.add(hqSign);

  // GOAT statue on the HQ forecourt
  {
    const g = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 1.1, 8), new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.9 }));
    plinth.position.y = 0.55; g.add(plinth);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 2.6), M.gold); body.position.y = 1.9; g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.5), M.gold); head.position.set(0, 2.9, 1.2); g.add(head);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.12, 8, 14, Math.PI * 1.1), M.gold);
      horn.position.set(s * 0.5, 3.5, 0.9); horn.rotation.set(Math.PI / 2, 0, s * 0.6); g.add(horn);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: '#39ff9b' }));
      eye.position.set(s * 0.33, 3.0, 1.9); g.add(eye);
      for (const zz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, 0.3), M.gold);
        leg.position.set(s * 0.55, 1.0, zz * 0.8); g.add(leg);
      }
    }
    g.position.set(hq.x - 16, heightAt(hq.x - 16, hq.z + 12), hq.z + 12);
    scene.add(g);
    addBox(g, 5, 5, 4);
    const spot = new THREE.SpotLight('#ffe9a8', 26, 30, 0.6, 0.5);
    spot.position.set(hq.x - 16, 14, hq.z + 16);
    spot.target.position.set(hq.x - 16, 3, hq.z + 12);
    scene.add(spot, spot.target);
  }

  // studio screen (clickable → Kick) and Discord portal (clickable → Discord)
  const screenTex = canvasTex(1024, 576, (g) => {
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, 1024, 576);
    g.fillStyle = '#39ff9b'; g.font = '900 120px ui-sans-serif,sans-serif'; g.textAlign = 'center';
    g.fillText('LIVE', 512, 260);
    g.fillStyle = '#e8b53c'; g.font = '700 44px ui-monospace,monospace';
    g.fillText('kick.com/traystrees50', 512, 350);
    g.strokeStyle = '#39ff9b'; g.lineWidth = 12; g.strokeRect(14, 14, 996, 548);
  });
  const screen = board(screenTex, 10, 5.6);
  screen.position.set(hq.x + 20, heightAt(hq.x + 20, hq.z + 12) + 5, hq.z + 12);
  scene.add(screen);
  points.push({ x: hq.x + 20, z: hq.z + 13, label: 'WATCH TRAYSTREES50', url: OFFICIAL.kick, kind: 'kick' });

  const portalTex = canvasTex(512, 512, (g) => {
    const grd = g.createRadialGradient(256, 256, 40, 256, 256, 250);
    grd.addColorStop(0, '#5865f2'); grd.addColorStop(1, '#0a0d1a');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#fff'; g.font = '900 76px ui-sans-serif,sans-serif'; g.textAlign = 'center';
    g.fillText('DISCORD', 256, 272);
  });
  const portal = new THREE.Mesh(new THREE.CircleGeometry(4.4, 28), new THREE.MeshBasicMaterial({ map: portalTex, side: THREE.DoubleSide }));
  portal.position.set(hq.x - 20, heightAt(hq.x - 20, hq.z + 13) + 4.6, hq.z + 13);
  scene.add(portal);
  points.push({ x: hq.x - 20, z: hq.z + 14, label: 'JOIN DISCORD', url: OFFICIAL.discord, kind: 'discord' });

  // founder NPC
  const npc = (x, z, color, scale = 1) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32 * scale, 0.7 * scale, 4, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    body.position.y = 1.0 * scale; body.castShadow = true; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28 * scale, 12, 10), new THREE.MeshStandardMaterial({ color: '#c98d63' }));
    head.position.y = 1.65 * scale; g.add(head);
    const hat = new THREE.Mesh(new THREE.BoxGeometry(0.48 * scale, 0.14 * scale, 0.48 * scale), new THREE.MeshStandardMaterial({ color }));
    hat.position.y = 1.88 * scale; g.add(hat);
    const glow = new THREE.PointLight(color, 1.4, 8); glow.position.y = 1.6 * scale; g.add(glow);
    g.position.set(x, heightAt(x, z), z);
    scene.add(g);
    return g;
  };
  npc(hq.x + 4, hq.z + 12, '#e8b53c', 1.15);

  // trophy room: shelves that fill with the player's finds
  const trophyWall = solid(0.6, 12, 6, M.concrete, hq.x + 16, hq.z - 6);
  for (let i = 0; i < 3; i++) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 11), M.wood);
    shelf.position.set(hq.x + 16, heightAt(hq.x + 16, hq.z - 6) + 1.6 + i * 1.7, hq.z - 6);
    scene.add(shelf);
  }
  points.push({ x: hq.x + 14, z: hq.z - 6, label: 'TROPHY ROOM', kind: 'trophies' });

  // directory board
  const dirBoard = board(canvasTex(768, 512, (g) => {
    g.fillStyle = '#07090b'; g.fillRect(0, 0, 768, 512);
    g.strokeStyle = '#7fd7ff'; g.lineWidth = 8; g.strokeRect(10, 10, 748, 492);
    g.fillStyle = '#7fd7ff'; g.font = '900 58px ui-sans-serif,sans-serif'; g.textAlign = 'center';
    g.fillText('CREATOR', 384, 150);
    g.fillText('DIRECTORY', 384, 220);
    g.fillStyle = '#8f9a93'; g.font = '700 30px ui-monospace,monospace';
    g.fillText('MEET THE STREAMERS', 384, 320);
  }), 9, 6);
  dirBoard.position.set(hq.x + 3, heightAt(hq.x + 3, hq.z + 10.4) + 6, hq.z + 10.4);
  scene.add(dirBoard);
  points.push({ x: hq.x + 3, z: hq.z + 11, label: 'MEET THE STREAMERS', kind: 'directory' });

  /* ---- creator buildings ---- */
  const creatorPoints = [];
  function placeCreator(c, i) {
    const x = creatorRow.x - 40 + i * 20;
    const z = creatorRow.z - 26;
    const h = c.role === 'FOUNDER' ? 14 : 9;
    solid(12, 11, h, M.dark, x, z);
    const tex = canvasTex(640, 220, (g) => {
      g.fillStyle = '#05070a'; g.fillRect(0, 0, 640, 220);
      g.strokeStyle = c.color || '#39ff9b'; g.lineWidth = 8; g.strokeRect(8, 8, 624, 204);
      g.fillStyle = c.color || '#39ff9b'; g.textAlign = 'center';
      g.font = '900 52px ui-sans-serif,sans-serif';
      g.fillText(String(c.billboard || c.name || '').toUpperCase().slice(0, 18), 320, 92);
      if (c.featured) { g.fillStyle = '#e8b53c'; g.font = '900 26px ui-sans-serif,sans-serif'; g.fillText('★ FEATURED', 320, 34); }
      g.fillStyle = '#e8b53c'; g.font = '700 26px ui-monospace,monospace';
      g.fillText(String(c.role || 'CREATOR'), 320, 140);
      if (c.live) {
        g.fillStyle = '#ff5e5b'; g.beginPath(); g.arc(320, 178, 9, 0, 7); g.fill();
        g.fillStyle = '#ff5e5b'; g.font = '900 24px ui-sans-serif,sans-serif'; g.fillText(' LIVE', 372, 186);
      }
    });
    const sign = board(tex, 10.6, 3.6);
    if (c.image) {
      new THREE.TextureLoader().load(c.image, (img) => {
        sign.material.map = img;
        sign.material.needsUpdate = true;
      });
    }
    sign.position.set(x, heightAt(x, z + 5.6) + h + 1.6, z + 5.6);
    scene.add(sign);
    npc(x + 3, z + 6, c.color || '#39ff9b');
    creatorPoints.push({ x: x, z: z + 6.4, creator: c, label: String(c.name || '').toUpperCase() });
  }

  return { points, creatorPoints, placeCreator, hq };
}
