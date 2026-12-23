// Tiny WebAudio synth: one blip per rarity, no sample files needed.
let ctx = null;

const BASE = { common: 520, uncommon: 620, rare: 720, epic: 840, legendary: 980, mythic: 1180 };

export function blip(rarity) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const base = BASE[rarity] || BASE.common;
    osc.type = rarity === 'mythic' || rarity === 'legendary' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.36);
    if (rarity === 'legendary' || rarity === 'mythic') {
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(base * 1.5, t + 0.08);
      g2.gain.setValueAtTime(0.0001, t + 0.08);
      g2.gain.exponentialRampToValueAtTime(0.14, t + 0.1);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o2.connect(g2).connect(ctx.destination);
      o2.start(t + 0.08);
      o2.stop(t + 0.55);
    }
  } catch {}
}

export function step(kind = 'boot') {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(kind === 'jump' ? 300 : 180, t);
    o.frequency.exponentialRampToValueAtTime(kind === 'jump' ? 520 : 120, t + 0.1);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.15);
  } catch {}
}
