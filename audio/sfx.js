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

const STEP = { walk: [150, 90, 0.05], run: [210, 110, 0.075], land: [110, 55, 0.12], jump: [300, 520, 0.06] };

export function step(kind = 'walk') {
  const [from, to, gain] = STEP[kind] || STEP.walk;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = kind === 'land' ? 'triangle' : 'square';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + (kind === 'land' ? 0.13 : 0.1));
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'land' ? 0.18 : 0.14));
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.2);
  } catch {}
}

// low ambient bed: filtered noise, very quiet
let amb = null;
export function ambient(on) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (on && !amb) {
      const len = 2 * ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0.016;
      src.connect(lp).connect(g).connect(ctx.destination);
      src.start();
      amb = { src, g };
    } else if (!on && amb) {
      amb.src.stop();
      amb = null;
    }
  } catch {}
}

// slow two-note pad bed, starts with the world
let pad = null;
export function music(on) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (on && !pad) {
      const gain = ctx.createGain();
      gain.gain.value = 0.0;
      gain.connect(ctx.destination);
      const oscs = [110, 164.8, 220].map((f, i) => {
        const o = ctx.createOscillator();
        o.type = i === 2 ? 'sine' : 'triangle';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = i === 2 ? 0.25 : 0.5;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05 + i * 0.03;
        const lg = ctx.createGain();
        lg.gain.value = 0.22;
        lfo.connect(lg).connect(g.gain);
        lfo.start();
        o.connect(g).connect(gain);
        o.start();
        return { o, lfo };
      });
      gain.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 4);
      pad = { gain, oscs };
    } else if (!on && pad) {
      pad.oscs.forEach(({ o, lfo }) => { try { o.stop(); lfo.stop(); } catch {} });
      pad = null;
    }
  } catch {}
}

// vehicle engine hum, pitch follows speed
let eng = null;
export function engine(on, speed = 0) {
  try {
    if (!ctx) return;
    if (on && !eng) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 60;
      g.gain.value = 0.0001;
      o.connect(g).connect(ctx.destination);
      o.start();
      g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 0.3);
      eng = { o, g };
    } else if (!on && eng) {
      eng.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
      const e = eng; eng = null;
      setTimeout(() => { try { e.o.stop(); } catch {} }, 260);
    } else if (on && eng) {
      eng.o.frequency.setTargetAtTime(52 + Math.min(90, Math.abs(speed) * 4), ctx.currentTime, 0.15);
      eng.g.gain.setTargetAtTime(0.04 + Math.min(0.05, Math.abs(speed) * 0.003), ctx.currentTime, 0.2);
    }
  } catch {}
}

// UI click
export function click() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.05);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + 0.09);
  } catch {}
}
