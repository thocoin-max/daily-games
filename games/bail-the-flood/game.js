"use strict";
/* Bail the Flood — HTML5 arcade game.
 * One cup against a rising storm: scoop the flooding valley dry before it overflows.
 * Pure Canvas 2D art + synthesized WebAudio. No external requests, no CDN.
 */

// ===== Configuration (data-driven; tune gameplay here) =====
const CONFIG = {
  capacity: 30000,        // litres when the lake is full (overflow)
  startLitres: 18000,     // litres at the start of a run
  rainBase: 40,           // litres/second of rain at t=0
  rainRamp: 0.35,         // extra litres/second gained per elapsed second
  rainMax: 100,           // rain cap (L/s)
  surgeInterval: 22,      // seconds between downpours
  surgeDuration: 5,       // seconds each downpour lasts
  surgeMult: 2.2,         // rain multiplier during a downpour
  comboWindow: 1.2,       // seconds allowed between scoops to keep the combo
  comboStep: 0.25,        // drain multiplier added per combo level
  comboMax: 4,            // combo levels that boost the multiplier
  clogStun: 0.7,          // seconds stunned after scooping debris
  tools: [
    { name: "Cup",    drain: 12,  cooldown: 0.16, auto: 0,  at: 0 },
    { name: "Bucket", drain: 30,  cooldown: 0.14, auto: 0,  at: 2500 },
    { name: "Barrel", drain: 70,  cooldown: 0.12, auto: 0,  at: 8000 },
    { name: "Pump",   drain: 130, cooldown: 0.10, auto: 40, at: 20000 },
  ],
  debris: { minInterval: 6, maxInterval: 12, baseSpeed: 40, maxCount: 5, w: 34 },
  toolColors: ["#c98a3b", "#5aa3c9", "#8a5a9c", "#d9534f"],
};

// ===== Small utilities =====
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

// ===== Canvas =====
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let W = 0;
let H = 0;
let gt = 0;            // global visual time (always advances while visible)
let rainDrops = [];

// ===== Game state =====
const BEST_KEY = "bail-the-flood-best";
const S = {
  state: "title",      // "title" | "playing" | "over"
  started: false,
  score: 0,            // litres drained
  litres: CONFIG.startLitres,
  toolIndex: 0,
  combo: 0,
  lastScoop: -1e9,
  cooldownT: 0,
  clogT: 0,
  elapsed: 0,          // gameplay seconds (drives difficulty)
  surgeT: CONFIG.surgeInterval,
  inSurge: false,
  debrisSpawnT: 2,
  debris: [],
  particles: [],
  shake: 0,
  flash: 0,
  banner: null,
  best: { score: 0, time: 0 },
  cursorX: 0,
  cursorY: 0,
  over: null,          // "win" | "lose" when over
};

// ===== Persistence (best score + time) =====
function loadBest() {
  try {
    const v = JSON.parse(localStorage.getItem(BEST_KEY));
    if (v && typeof v.score === "number" && isFinite(v.score)) return v;
  } catch (e) { /* storage unavailable */ }
  return { score: 0, time: 0 };
}
function saveBest() {
  try { localStorage.setItem(BEST_KEY, JSON.stringify(S.best)); } catch (e) { /* ignore */ }
}

// ===== Geometry =====
const FLOOR = () => H * 0.9;      // valley floor line
const FLOOD = () => H * 0.26;     // water height at full/overflow
function surfaceY() {
  const t = 1 - S.litres / CONFIG.capacity;
  return FLOOD() + t * (FLOOR() - FLOOD());
}
function waveY(x, t) {
  return surfaceY() + Math.sin(x * 0.02 + t * 2.2) * 4 + Math.sin(x * 0.007 - t * 1.4) * 3;
}
function tool() { return CONFIG.tools[S.toolIndex]; }

// ===== Audio (synthesized WebAudio; safe to fail) =====
const Audio = {
  ctx: null, master: null, muted: false, ambient: null,
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
      this.startAmbient();
    } catch (e) { this.ctx = null; }
  },
  startAmbient() {
    try {
      const c = this.ctx;
      const len = Math.floor(c.sampleRate * 2);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3; }
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const filt = c.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 500;
      const g = c.createGain(); g.gain.value = 0.05;
      src.connect(filt); filt.connect(g); g.connect(this.master);
      src.start();
      this.ambient = { src, g };
    } catch (e) { /* ignore */ }
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.6;
    return this.muted;
  },
  tone({ f0, f1, dur = 0.12, type = "sine", gain = 0.25, when = 0 }) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime + when;
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* ignore */ }
  },
  noise(dur = 0.05, gain = 0.2, freq = 1200) {
    if (!this.ctx) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq;
      const g = c.createGain(); g.gain.value = gain;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t);
    } catch (e) { /* ignore */ }
  },
  scoop(mult) {
    const p = Math.min(1 + (mult - 1) * 0.15, 1.6);
    this.tone({ f0: 300 * p, f1: 120, dur: 0.1, type: "sine", gain: 0.25 });
    this.noise(0.05, 0.18, 1400);
  },
  clog() {
    this.tone({ f0: 140, f1: 70, dur: 0.25, type: "sawtooth", gain: 0.22 });
    this.noise(0.2, 0.2, 300);
  },
  upgrade() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ f0: f, dur: 0.15, type: "triangle", gain: 0.25, when: i * 0.09 }));
  },
  end(result) {
    const notes = result === "win" ? [392, 523, 659, 784] : [392, 330, 262, 196];
    notes.forEach((f, i) => this.tone({ f0: f, dur: 0.3, type: "triangle", gain: 0.3, when: i * 0.12 }));
  },
};

// ===== State sync (required by the pipeline verifier) =====
function syncGame() {
  window.__game = { state: S.state, score: Math.round(S.score), started: S.started };
}

// ===== Game flow =====
function start() {
  Audio.init();
  S.state = "playing";
  S.started = true;
  S.score = 0;
  S.litres = CONFIG.startLitres;
  S.toolIndex = 0;
  S.combo = 0;
  S.lastScoop = -1e9;
  S.cooldownT = 0;
  S.clogT = 0;
  S.elapsed = 0;
  S.surgeT = CONFIG.surgeInterval;
  S.inSurge = false;
  S.debrisSpawnT = 2;
  S.debris = [];
  S.particles = [];
  S.shake = 0;
  S.flash = 0;
  S.banner = null;
  S.over = null;
  try { window.parent.postMessage({ type: "start" }, "*"); } catch (e) { /* ignore */ }
  syncGame();
}

function endGame(result) {
  if (S.state !== "playing") return;
  S.state = "over";
  S.over = result;
  const t = Math.round(S.elapsed);
  if (S.score > S.best.score) {
    S.best = { score: Math.round(S.score), time: t };
    saveBest();
  }
  Audio.end(result);
  try { window.parent.postMessage({ type: "gameover", score: Math.round(S.score) }, "*"); } catch (e) { /* ignore */ }
  syncGame();
}

function showBanner(text) { S.banner = { text, t: 2.2 }; }

// ===== Scooping (the core interaction) =====
function spawnDebris() {
  const type = Math.random() < 0.5 ? 0 : 1;
  const w = CONFIG.debris.w * rand(0.8, 1.3);
  const speed = Math.min(CONFIG.debris.baseSpeed * rand(0.6, 1.4) * (0.5 + S.elapsed / 120), 160);
  const fromLeft = Math.random() < 0.5;
  S.debris.push({
    x: fromLeft ? w : W - w,
    vx: (fromLeft ? 1 : -1) * speed,
    w, h: w * 0.6, type, phase: Math.random() * Math.PI * 2,
    life: rand(9, 18), // seconds before this debris sinks; keeps the spawn ramp active
  });
}

function spawnSplash(x, y, amount) {
  const n = clamp(Math.round(amount / 3), 6, 16);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(60, 220);
    const life = rand(0.4, 0.85);
    S.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life, max: life, r: rand(2, 5) });
  }
}

function clog() {
  S.combo = 0;
  S.clogT = CONFIG.clogStun;
  S.shake = Math.min(S.shake + 0.5, 1);
  S.flash = 0.3;
  Audio.clog();
}

function scoop(x) {
  if (S.state !== "playing" || S.clogT > 0) return;
  const sy = surfaceY();
  // Debris blocks the scoop and clogs the tool.
  for (const d of S.debris) {
    if (x >= d.x - d.w * 0.5 && x <= d.x + d.w * 0.5) { clog(); return; }
  }
  if (S.cooldownT > 0) return;
  S.cooldownT = tool().cooldown;
  S.combo += 1;
  const mult = 1 + CONFIG.comboStep * Math.min(S.combo, CONFIG.comboMax);
  const amount = tool().drain * mult;
  S.litres -= amount;
  S.score += amount;
  S.lastScoop = S.elapsed;
  spawnSplash(x, sy, amount);
  Audio.scoop(mult);
  S.shake = Math.min(S.shake + 0.06, 0.4);
  // Advance the tool when enough litres have been drained.
  while (S.toolIndex + 1 < CONFIG.tools.length && S.score >= CONFIG.tools[S.toolIndex + 1].at) {
    S.toolIndex += 1;
    showBanner("TOOL UPGRADED: " + tool().name.toUpperCase() + "!");
    S.flash = 0.5;
    Audio.upgrade();
  }
}

// ===== Input =====
let lastInputT = 0;
function handleAction(x, y) {
  const now = performance.now();
  if (now - lastInputT < 40) return; // de-dupe pointerdown + touchstart
  lastInputT = now;
  S.cursorX = clamp(x, 0, W);
  S.cursorY = clamp(y, 0, H);
  if (S.state === "title" || S.state === "over") start();
  else if (S.state === "playing") scoop(S.cursorX);
}

canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  handleAction(e.clientX - rect.left, e.clientY - rect.top);
});
canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  if (e.touches && e.touches.length) {
    const rect = canvas.getBoundingClientRect();
    handleAction(e.touches[0].clientX - rect.left, e.touches[0].clientY - rect.top);
  }
});

window.addEventListener("keydown", (e) => {
  const k = e.key;
  if (k === " " || k === "Enter" || e.code === "Space") {
    e.preventDefault();
    if (S.state === "title" || S.state === "over") start();
    else scoop(S.cursorX);
  } else if (k === "ArrowLeft" || k === "a" || k === "A") {
    S.cursorX -= 24;
  } else if (k === "ArrowRight" || k === "d" || k === "D") {
    S.cursorX += 24;
  } else if (k === "ArrowUp" || k === "w" || k === "W") {
    S.cursorY -= 24;
  } else if (k === "ArrowDown" || k === "s" || k === "S") {
    S.cursorY += 24;
  } else if (k === "m" || k === "M") {
    Audio.toggleMute();
  } else {
    scoop(S.cursorX);
  }
  S.cursorX = clamp(S.cursorX, 0, W);
  S.cursorY = clamp(S.cursorY, 0, H);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { try { Audio.ctx && Audio.ctx.suspend(); } catch (e) {} }
  else { try { Audio.ctx && Audio.ctx.resume(); } catch (e) {} }
});

// ===== Update =====
function updateRain(dt) {
  const sp = S.inSurge ? 1.7 : 1;
  for (const r of rainDrops) {
    r.y += r.sp * sp * dt;
    if (r.y > FLOOR()) { r.y = -r.len - Math.random() * 60; r.x = Math.random() * W; }
  }
}

function update(dt) {
  if (S.state !== "playing") return;
  S.elapsed += dt;
  S.cooldownT -= dt;
  S.clogT -= dt;
  S.surgeT -= dt;

  // Downpour scheduling.
  if (S.surgeT <= 0) {
    S.inSurge = !S.inSurge;
    S.surgeT = S.inSurge ? CONFIG.surgeDuration : CONFIG.surgeInterval;
  }

  // Rain fills the lake.
  const base = Math.min(CONFIG.rainBase + CONFIG.rainRamp * S.elapsed, CONFIG.rainMax);
  S.litres += base * (S.inSurge ? CONFIG.surgeMult : 1) * dt;
  // Pump drains passively.
  S.litres -= tool().auto * dt;

  // Combo window expiry.
  if (S.elapsed - S.lastScoop > CONFIG.comboWindow) S.combo = 0;

  // Debris spawning (faster as the lake drains).
  S.debrisSpawnT -= dt;
  if (S.debrisSpawnT <= 0 && S.debris.length < CONFIG.debris.maxCount) {
    spawnDebris();
    const prog = S.score / CONFIG.capacity;
    S.debrisSpawnT = lerp(CONFIG.debris.maxInterval, CONFIG.debris.minInterval, prog) * rand(0.7, 1.3);
  }

  // Debris drift + expiry.
  for (const d of S.debris) {
    d.x += d.vx * dt;
    d.life -= dt;
    if (d.x < d.w) { d.x = d.w; d.vx = Math.abs(d.vx); }
    else if (d.x > W - d.w) { d.x = W - d.w; d.vx = -Math.abs(d.vx); }
  }
  S.debris = S.debris.filter((d) => d.life > 0);

  // Particles.
  for (const p of S.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 600 * dt;
  }
  S.particles = S.particles.filter((p) => p.life > 0);

  // Juice decay.
  S.shake = Math.max(0, S.shake - dt * 3);
  S.flash = Math.max(0, S.flash - dt * 2.5);
  if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }

  // Clamp and resolve end conditions.
  S.litres = clamp(S.litres, 0, CONFIG.capacity);
  if (S.litres <= 0) endGame("win");
  else if (S.litres >= CONFIG.capacity) endGame("lose");
  syncGame();
}

// ===== Render =====
function ridge(baseY, amp, phase, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const N = 12;
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * W;
    const r = Math.sin(i * 1.9 + phase) * 0.5 + Math.sin(i * 0.71 + phase * 2.3) * 0.3 + Math.sin(i * 3.7 + phase) * 0.15;
    ctx.lineTo(x, baseY - (r * 0.5 + 0.5) * amp * H);
  }
  ctx.lineTo(W, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, FLOOR());
  g.addColorStop(0, "#22303f");
  g.addColorStop(0.6, "#46617c");
  g.addColorStop(1, "#6f93ac");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, FLOOR());
  if (S.inSurge) { ctx.fillStyle = "rgba(10,16,24,0.35)"; ctx.fillRect(0, 0, W, FLOOR()); }
}

function drawRain() {
  ctx.strokeStyle = "rgba(190,220,245,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const r of rainDrops) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 2, r.y + r.len); }
  ctx.stroke();
}

function drawWater() {
  const sy = surfaceY();
  const fy = FLOOR();
  const g = ctx.createLinearGradient(0, sy, 0, fy);
  g.addColorStop(0, "#5fb3d8");
  g.addColorStop(1, "#1f5f8b");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, fy);
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, waveY(x, gt));
  ctx.lineTo(W, fy);
  ctx.closePath();
  ctx.fill();

  // Surface highlight.
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 6) { const y = waveY(x, gt); if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.stroke();

  // Valley floor.
  ctx.fillStyle = "#3a2f28";
  ctx.fillRect(0, fy, W, H - fy);
  ctx.fillStyle = "#4a3a2c";
  ctx.fillRect(0, fy, W, 6);
}

function drawDebris() {
  for (const d of S.debris) {
    const y = waveY(d.x, gt) + Math.sin(gt * 2 + d.phase) * 2;
    ctx.save();
    ctx.globalAlpha = clamp(d.life / 1.5, 0, 1); // fade out as it sinks
    ctx.translate(d.x, y);
    ctx.rotate(Math.sin(gt * 1.5 + d.phase) * 0.2);
    if (d.type === 0) {
      ctx.strokeStyle = "#6b4a2b";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-d.w * 0.5, 0);
      ctx.lineTo(d.w * 0.5, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#4f8a3f";
      ctx.beginPath();
      ctx.ellipse(0, 0, d.w * 0.5, d.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of S.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = "rgba(180,225,255," + a.toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * a, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCursor() {
  if (S.state !== "playing") return;
  const sy = surfaceY();
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(S.cursorX, S.cursorY);
  ctx.lineTo(S.cursorX, sy);
  ctx.stroke();
  const r = 12 + S.toolIndex * 3;
  ctx.fillStyle = CONFIG.toolColors[S.toolIndex];
  ctx.beginPath();
  ctx.arc(S.cursorX, S.cursorY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = "bold " + (10 + r / 2) + "px system-ui,sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tool().name[0], S.cursorX, S.cursorY + 1);
  ctx.textBaseline = "alphabetic";
}

function drawHUD() {
  if (S.state !== "playing") return;
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "bold 20px system-ui,sans-serif";
  ctx.fillText("Drained: " + Math.round(S.score) + " L", 16, 30);
  const pct = Math.round((S.litres / CONFIG.capacity) * 100);
  ctx.fillText("Lake: " + pct + "%", 16, 56);
  ctx.fillText("Tool: " + tool().name, 16, 82);
  if (S.combo > 1) {
    ctx.fillStyle = "#ffd54a";
    ctx.font = "bold 22px system-ui,sans-serif";
    ctx.fillText("Combo x" + S.combo, 16, 112);
  }
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = "15px system-ui,sans-serif";
  ctx.fillText("Best: " + Math.round(S.best.score) + " L", 16, H - 16);
  ctx.textAlign = "right";
  ctx.fillText("M: mute", W - 16, H - 16);

  // Upgrade progress (top-right).
  const next = CONFIG.tools[S.toolIndex + 1];
  if (next) {
    const prev = CONFIG.tools[S.toolIndex].at;
    const prog = clamp((S.score - prev) / (next.at - prev), 0, 1);
    const bw = 180, bh = 10, bx = W - bw - 16, by = 16;
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = "#ffd54a";
    ctx.fillRect(bx, by, bw * prog, bh);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = "12px system-ui,sans-serif";
    ctx.fillText("Next: " + next.name, W - 16, by + bh + 16);
  }
}

function drawBanner() {
  if (!S.banner) return;
  ctx.save();
  ctx.globalAlpha = clamp(S.banner.t, 0, 1);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  const bw = W * 0.7, bh = 70, bx = W / 2 - bw / 2, by = H * 0.3;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = "#ffd54a";
  ctx.font = "bold 28px system-ui,sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(S.banner.text, W / 2, by + bh / 2 + 10);
  ctx.restore();
}

function drawTitle() {
  ctx.fillStyle = "rgba(8,14,22,0.55)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = "bold 54px system-ui,sans-serif";
  ctx.fillText("BAIL THE FLOOD", W / 2, H * 0.32);
  ctx.fillStyle = "#bfe3ff";
  ctx.font = "20px system-ui,sans-serif";
  ctx.fillText("A storm is flooding the valley.", W / 2, H * 0.32 + 40);
  ctx.fillText("Scoop it dry before the water overflows.", W / 2, H * 0.32 + 66);
  ctx.fillStyle = "#ffd54a";
  ctx.font = "bold 22px system-ui,sans-serif";
  ctx.fillText("Click / tap / Space to start", W / 2, H * 0.6);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "16px system-ui,sans-serif";
  ctx.fillText("Scoop water · dodge debris · chain combos · upgrade your tool", W / 2, H * 0.66);
  if (S.best.score > 0) {
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText("Best: " + Math.round(S.best.score) + " L", W / 2, H * 0.72);
  }
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m > 0 ? m + "m " + sec + "s" : sec + "s";
}

function drawOver() {
  ctx.fillStyle = "rgba(8,14,22,0.6)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  const win = S.over === "win";
  ctx.fillStyle = win ? "#ffd54a" : "#ff7a6b";
  ctx.font = "bold 48px system-ui,sans-serif";
  ctx.fillText(win ? "LAKE DRAINED!" : "FLOODED!", W / 2, H * 0.3);
  ctx.fillStyle = "#fff";
  ctx.font = "22px system-ui,sans-serif";
  ctx.fillText("You drained " + Math.round(S.score) + " L", W / 2, H * 0.3 + 44);
  ctx.fillText("Time: " + formatTime(S.elapsed), W / 2, H * 0.3 + 72);
  const isRecord = S.score >= S.best.score && S.score > 0;
  ctx.fillStyle = isRecord ? "#ffd54a" : "rgba(255,255,255,0.8)";
  ctx.font = "bold 20px system-ui,sans-serif";
  ctx.fillText(isRecord ? "NEW RECORD!" : "Best: " + Math.round(S.best.score) + " L", W / 2, H * 0.3 + 104);
  ctx.fillStyle = "#bfe3ff";
  ctx.font = "18px system-ui,sans-serif";
  ctx.fillText("Click / tap / Space to play again", W / 2, H * 0.62);
}

function render() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (S.shake > 0) {
    ctx.translate((Math.random() * 2 - 1) * S.shake * 10, (Math.random() * 2 - 1) * S.shake * 10);
  }
  drawSky();
  ridge(FLOOR(), 0.16, 0, "#39516a");
  ridge(FLOOR(), 0.10, 2.1, "#2c4057");
  drawRain();
  drawWater();
  drawDebris();
  drawParticles();
  drawCursor();
  drawHUD();
  drawBanner();
  if (S.flash > 0) {
    ctx.fillStyle = "rgba(255,255,255," + (S.flash * 0.6).toFixed(3) + ")";
    ctx.fillRect(-20, -20, W + 40, H + 40);
  }
  ctx.restore();
  if (S.state === "title") drawTitle();
  else if (S.state === "over") drawOver();
}

// ===== Main loop =====
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (document.hidden) return; // pause while hidden
  gt += dt;
  updateRain(dt);
  update(dt);
  render();
}

// ===== Boot =====
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  rainDrops = [];
  for (let i = 0; i < 90; i++) {
    rainDrops.push({ x: Math.random() * W, y: Math.random() * H, len: 8 + Math.random() * 12, sp: 500 + Math.random() * 400 });
  }
}

S.best = loadBest();
resize();
window.addEventListener("resize", resize);
syncGame();
requestAnimationFrame(loop);
