"use strict";
/* Neon Vacuum — HTML5 bullet-heaven auto-shooter.
 * You only MOVE the drone; it auto-fires at the nearest enemy. Collect glowing
 * gems to level up and fill the vacuum ring — at full it fires a Magnet Burst
 * that sucks every gem in and doubles your fire rate. Survive the waves.
 * Pure Canvas 2D + synthesized WebAudio. No external requests, no CDN.
 */

// ===== i18n (every string has a Vietnamese + English version) =====
const vi = (navigator.language || "").startsWith("vi");
const L = (en, vn) => (vi ? vn : en);

// ===== Configuration (data-driven; tune gameplay here) =====
const CONFIG = {
  joyRadius: 60,          // floating joystick radius (>= 60px per rules)
  shipR: 14,
  shipSpeed: 300,
  fire: { interval: 0.34, speed: 620, r: 4, damage: 10, spread: 0.12 },
  pool: { bullets: 300, enemies: 150, gems: 240 },
  grace: 20,              // seconds at start where nothing can hurt you
  iframes: 0.8,           // invulnerability after being hit
  magnet: 90,             // base gem pickup radius
  frenzy: { gems: 12, duration: 3, knock: 260 },
  wave: { first: 22, interval: 26, bossEvery: 5 },
  hp: 100,
  enemy: {
    grunt:  { hp: 30, speed: 62,  r: 15, damage: 8,  score: 10, color: "#ff5d6c", shape: "diamond" },
    runner: { hp: 18, speed: 108, r: 12, damage: 6,  score: 8,  color: "#ffa34d", shape: "tri" },
    tank:   { hp: 85, speed: 42,  r: 23, damage: 16, score: 25, color: "#e05bff", shape: "square" },
    boss:   { hp: 900, speed: 30, r: 46, damage: 24, score: 500, color: "#b06bff", shape: "hex" },
  },
  tips: [
    { en: "Collect gems to trigger the Magnet Burst and escape tight spots!", vi: "Nhặt đá để kích hoạt Bùng Nổ Hút và thoát khỏi vòng vây!" },
    { en: "Keep moving — standing still gets you surrounded.", vi: "Hãy di chuyển — đứng yên sẽ bị bao vây." },
    { en: "Pick damage upgrades to clear swarms faster.", vi: "Chọn nâng cấp sát thương để dọn bầy nhanh hơn." },
  ],
};

// ===== Upgrades (icon drawn in code; bilingual name + one-line description) =====
const UPGRADES = {
  dmg:    { icon: "dmg",    name: { en: "Damage +35%",       vi: "Sát thương +35%" },     desc: { en: "Bullets hit harder.",       vi: "Đạn mạnh hơn." } },
  rate:   { icon: "rate",   name: { en: "Fire Rate +30%",    vi: "Tốc bắn +30%" },        desc: { en: "Shoot faster.",             vi: "Bắn nhanh hơn." } },
  multi:  { icon: "multi",  name: { en: "+1 Bullet",         vi: "Thêm 1 đạn" },          desc: { en: "Extra shot per volley.",    vi: "Thêm đạn mỗi loạt." } },
  speed:  { icon: "speed",  name: { en: "Move +20%",         vi: "Di chuyển +20%" },       desc: { en: "Glide faster.",             vi: "Lướt nhanh hơn." } },
  hp:     { icon: "hp",     name: { en: "+25 HP",            vi: "Thêm 25 máu" },         desc: { en: "Heal and raise max HP.",    vi: "Hồi và tăng máu tối đa." } },
  magnet: { icon: "magnet", name: { en: "Magnet +50%",       vi: "Hút xa +50%" },          desc: { en: "Pull gems from farther.",   vi: "Hút đá từ xa hơn." } },
  pierce: { icon: "pierce", name: { en: "Pierce +1",         vi: "Xuyên +1" },             desc: { en: "Bullets pass through.",     vi: "Đạn xuyên qua quái." } },
  frenzy: { icon: "frenzy", name: { en: "Faster Burst",      vi: "Bùng nổ nhanh hơn" },    desc: { en: "Burst needs 2 fewer gems.", vi: "Bùng nổ cần ít hơn 2 đá." } },
};

// ===== Small utilities =====
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// ===== Canvas =====
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
let W = 0;
let H = 0;
let stars = [];

// ===== Object pools =====
function makePool(max, factory) {
  const items = [];
  for (let i = 0; i < max; i++) items.push(factory());
  const free = [];
  for (let i = max - 1; i >= 0; i--) free.push(i);
  const active = [];
  return {
    items, free, active,
    get() {
      if (!free.length) return null;
      const i = free.pop();
      items[i].active = true;
      active.push(i);
      return items[i];
    },
    release(i) {
      items[i].active = false;
      free.push(i);
      const at = active.indexOf(i);
      if (at >= 0) { active[at] = active[active.length - 1]; active.pop(); }
    },
    clear() { while (active.length) this.release(active[active.length - 1]); },
  };
}
const poolBullets = makePool(CONFIG.pool.bullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: CONFIG.fire.r, damage: 10, pierce: 0, life: 0, hit: [] }));
const poolEnemies = makePool(CONFIG.pool.enemies, () => ({ active: false, type: "grunt", x: 0, y: 0, hp: 1, maxHp: 1, r: 15, speed: 60, damage: 8, score: 10, color: "#fff", shape: "diamond", flashT: 0, kx: 0, ky: 0, wob: 0, boss: false }));

// ===== Game state =====
const BEST_KEY = "neon-vacuum-best";
const TUT_KEY = "neon-vacuum-tutorial";
const S = {
  state: "title", started: false, howto: false,
  score: 0, best: 0, level: 1, xp: 0, xpNeed: 8,
  hp: CONFIG.hp, maxHp: CONFIG.hp,
  ship: { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, iframes: 0, r: CONFIG.shipR },
  elapsed: 0,
  wave: 1, waveT: CONFIG.wave.first, spawnQueue: 0, spawnT: 0.5, bossCount: 0,
  fireT: 0,
  frenzyGems: 0, frenzyNeed: CONFIG.frenzy.gems, frenzyT: 0,
  shake: 0, flash: 0, banner: null,
  upgrade: null, paused: false,
  tutorial: false, tutorialT: 0, tutorialMoved: 0,
  gems: [], sparks: [], floaters: [],
};
const MOD = { damage: 1, fireRate: 0, multi: 0, speed: 1, magnet: 1, pierce: 0 };

// ===== Persistence =====
function loadBest() { try { const v = parseInt(localStorage.getItem(BEST_KEY), 10); return isFinite(v) ? v : 0; } catch (e) { return 0; } }
function saveBest() { try { localStorage.setItem(BEST_KEY, String(S.best)); } catch (e) {} }
function tutorialSeen() { try { return localStorage.getItem(TUT_KEY) === "1"; } catch (e) { return true; } }
function saveTutorialSeen() { try { localStorage.setItem(TUT_KEY, "1"); } catch (e) {} }

// ===== State sync (required by pipeline verifier) =====
function syncGame() {
  window.__game = { state: S.state, score: Math.round(S.score), started: S.started, howto: S.howto };
}

// ===== Audio (synthesized WebAudio; safe to fail silently) =====
const Audio = {
  ctx: null, master: null, muted: false, lastShot: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.bed();
    } catch (e) { this.ctx = null; }
  },
  bed() { // low ambient drone bed
    try {
      const c = this.ctx, g = c.createGain(); g.gain.value = 0.05;
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 320;
      [55, 82.5, 110].forEach((hz, i) => {
        const o = c.createOscillator(); o.type = i === 2 ? "triangle" : "sine"; o.frequency.value = hz;
        const og = c.createGain(); og.gain.value = i === 0 ? 0.5 : 0.3;
        o.connect(og); og.connect(f); o.start();
      });
      f.connect(g); g.connect(this.master);
    } catch (e) {}
  },
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.55; return this.muted; },
  tone(f0, f1, dur, type, gain, when) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime + (when || 0);
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = type || "sine"; o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      g.gain.setValueAtTime(gain || 0.2, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  },
  noise(dur, gain, freq) {
    if (!this.ctx) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 1200;
      const g = c.createGain(); g.gain.value = gain || 0.2;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t);
    } catch (e) {}
  },
  shoot() { const n = performance.now(); if (n - this.lastShot < 90) return; this.lastShot = n; this.tone(720, 300, 0.06, "square", 0.06); },
  hit() { this.noise(0.04, 0.1, 2000); },
  kill() { this.tone(360, 120, 0.14, "sawtooth", 0.14); this.noise(0.08, 0.12, 500); },
  gem() { this.tone(880, 1500, 0.09, "sine", 0.12); },
  levelup() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0, 0.14, "triangle", 0.2, i * 0.08)); },
  pick() { this.tone(700, 1000, 0.08, "triangle", 0.16); },
  frenzy() { this.tone(160, 900, 0.35, "sawtooth", 0.22); this.noise(0.3, 0.2, 800); },
  hurt() { this.tone(200, 70, 0.25, "sawtooth", 0.25); this.noise(0.2, 0.2, 300); },
  bossDown() { [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0, 0.3, "triangle", 0.25, i * 0.1)); },
  start() { this.tone(300, 600, 0.15, "triangle", 0.2); },
  over() { [440, 349, 293, 220].forEach((f, i) => this.tone(f, 0, 0.32, "triangle", 0.25, i * 0.14)); },
};

// ===== Game flow =====
function resetRun() {
  S.score = 0; S.level = 1; S.xp = 0; S.xpNeed = 8;
  S.maxHp = CONFIG.hp; S.hp = CONFIG.hp;
  S.ship.x = W / 2; S.ship.y = H / 2; S.ship.vx = 0; S.ship.vy = 0; S.ship.iframes = 0;
  S.elapsed = 0; S.wave = 1; S.waveT = CONFIG.wave.first; S.spawnQueue = 0; S.spawnT = 0.6;
  S.bossCount = 0;
  S.fireT = 0;
  S.frenzyGems = 0; S.frenzyNeed = CONFIG.frenzy.gems; S.frenzyT = 0;
  S.shake = 0; S.flash = 0; S.banner = null;
  S.upgrade = null; S.paused = false;
  S.gems = []; S.sparks = []; S.floaters = [];
  MOD.damage = 1; MOD.fireRate = 0; MOD.multi = 0; MOD.speed = 1; MOD.magnet = 1; MOD.pierce = 0;
  poolBullets.clear(); poolEnemies.clear();
  startWave(1);
}

function start() {
  Audio.init(); Audio.start();
  S.state = "playing"; S.started = true;
  resetRun();
  if (!tutorialSeen()) {
    S.tutorial = true; S.tutorialT = 8; S.tutorialMoved = 0;
    S.howto = true;
  } else {
    S.tutorial = false;
  }
  try { window.parent.postMessage({ type: "start" }, "*"); } catch (e) {}
  syncGame();
}

function endGame() {
  if (S.state !== "playing") return;
  S.state = "over";
  if (S.score > S.best) { S.best = Math.round(S.score); saveBest(); }
  Audio.over();
  try { window.parent.postMessage({ type: "gameover", score: Math.round(S.score) }, "*"); } catch (e) {}
  syncGame();
}

function showBanner(text) { S.banner = { text, t: 2.2 }; }

// ===== Waves & spawning =====
function enemiesForWave(w) { return Math.min(6 + w * 2, 64); }
function spawnInterval() { return Math.max(0.22, 1.15 - S.wave * 0.05 - Math.min(S.elapsed / 300, 0.4)); }

function startWave(n) {
  S.wave = n;
  S.spawnQueue = enemiesForWave(n);
  S.waveT = n === 1 ? CONFIG.wave.first : CONFIG.wave.interval;
  showBanner(L("Wave " + n, "Sóng " + n));
  if (n % CONFIG.wave.bossEvery === 0) spawnBoss();
}

function edgePos() {
  const side = Math.floor(Math.random() * 4), m = 44;
  if (side === 0) return { x: rand(-m, W + m), y: -m };
  if (side === 1) return { x: W + m, y: rand(-m, H + m) };
  if (side === 2) return { x: rand(-m, W + m), y: H + m };
  return { x: -m, y: rand(-m, H + m) };
}

function pickEnemyType() {
  const w = S.wave, roll = Math.random();
  if (w >= 4 && roll < 0.2) return "tank";
  if (w >= 2 && roll < 0.55) return "runner";
  return "grunt";
}

function spawnEnemy(type, p) {
  const e = poolEnemies.get();
  if (!e) return;
  const base = CONFIG.enemy[type];
  const hpScale = 1 + (S.wave - 1) * 0.12 + S.elapsed / 90;
  const spScale = 1 + Math.min(S.elapsed / 120, 0.6);
  e.type = type;
  e.x = p.x; e.y = p.y;
  e.hp = base.hp * hpScale; e.maxHp = e.hp;
  e.r = base.r; e.speed = base.speed * spScale;
  e.damage = base.damage; e.score = base.score;
  e.color = base.color; e.shape = base.shape;
  e.flashT = 0; e.kx = 0; e.ky = 0;
  e.wob = rand(0, TAU);
  e.boss = type === "boss";
  if (e.boss) S.bossCount++;
}

function spawnBoss() {
  const p = { x: W / 2, y: -60 };
  spawnEnemy("boss", p);
  showBanner(L("⚠ BOSS INCOMING", "⚠ BOSS XUẤT HIỆN"));
  Audio.hurt();
}

// ===== Gems / particles / floaters =====
function spawnGems(x, y, n) {
  for (let i = 0; i < n; i++) {
    if (S.gems.length >= CONFIG.pool.gems) break;
    const a = rand(0, TAU), sp = rand(30, 140);
    S.gems.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 5, life: 14, sucked: false });
  }
}
function sparkle(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    if (S.sparks.length > 400) break;
    const a = rand(0, TAU), sp = rand(40, 220);
    S.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.6), max: 0.6, r: rand(1.5, 3.5), color });
  }
}
function explode(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    if (S.sparks.length > 500) break;
    const a = rand(0, TAU), sp = rand(60, 320);
    S.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.3, 0.8), max: 0.8, r: rand(2, 5), color });
  }
}
function addFloater(x, y, text, color) {
  if (S.floaters.length > 60) S.floaters.shift();
  S.floaters.push({ x: x + rand(-8, 8), y, vy: -60, life: 0.7, max: 0.7, text: String(text), color });
}

// ===== Combat =====
function nearestEnemy() {
  let best = null, bd = Infinity;
  for (const i of poolEnemies.active) {
    const e = poolEnemies.items[i];
    const dx = e.x - S.ship.x, dy = e.y - S.ship.y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function fire() {
  const e = nearestEnemy();
  if (!e) return;
  const n = 1 + MOD.multi;
  const base = Math.atan2(e.y - S.ship.y, e.x - S.ship.x);
  for (let i = 0; i < n; i++) {
    const b = poolBullets.get();
    if (!b) break;
    b.hit.length = 0;
    const off = (i - (n - 1) / 2) * CONFIG.fire.spread;
    const a = base + off;
    b.x = S.ship.x; b.y = S.ship.y;
    b.vx = Math.cos(a) * CONFIG.fire.speed;
    b.vy = Math.sin(a) * CONFIG.fire.speed;
    b.damage = CONFIG.fire.damage * MOD.damage;
    b.pierce = MOD.pierce;
    b.life = 2.4;
  }
  Audio.shoot();
}

function hitEnemy(e, b) {
  e.hp -= b.damage;
  e.flashT = 0.08;
  const a = Math.atan2(b.vy, b.vx);
  e.kx += Math.cos(a) * 90;
  e.ky += Math.sin(a) * 90;
  addFloater(e.x, e.y - e.r, Math.round(b.damage), "#ffffff");
  S.shake = Math.min(0.35, S.shake + 0.05);
  Audio.hit();
}

function killEnemy(e) {
  S.score += e.score;
  spawnGems(e.x, e.y, e.boss ? 10 : 1);
  explode(e.x, e.y, e.color, e.boss ? 42 : 9);
  if (e.boss) { S.bossCount = Math.max(0, S.bossCount - 1); S.shake = 1; S.flash = 0.5; showBanner(L("BOSS DOWN!", "HẠ BOSS!")); Audio.bossDown(); }
  else Audio.kill();
}

function collectGem(g) {
  S.score += 5;
  S.xp += 1;
  S.frenzyGems += 1;
  sparkle(g.x, g.y, "#7ef7c0", 4);
  Audio.gem();
  if (S.frenzyGems >= S.frenzyNeed) triggerFrenzy();
  if (S.xp >= S.xpNeed && !S.upgrade) levelUp();
}

function triggerFrenzy() {
  S.frenzyGems = 0;
  S.frenzyT = CONFIG.frenzy.duration;
  S.flash = 0.6; S.shake = Math.min(1, S.shake + 0.6);
  for (const i of poolEnemies.active) {
    const e = poolEnemies.items[i];
    const dx = e.x - S.ship.x, dy = e.y - S.ship.y, d = Math.hypot(dx, dy) || 1;
    e.kx += (dx / d) * CONFIG.frenzy.knock;
    e.ky += (dy / d) * CONFIG.frenzy.knock;
  }
  showBanner(L("MAGNET BURST!", "BÙNG NỔ HÚT!"));
  Audio.frenzy();
}

function levelUp() {
  S.xp -= S.xpNeed;
  S.xpNeed = Math.round(S.xpNeed + 4);
  S.level += 1;
  openUpgrade();
}

function openUpgrade() {
  const keys = Object.keys(UPGRADES);
  for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
  S.upgrade = { choices: keys.slice(0, 3) };
  S.paused = true;
  Audio.levelup();
}

function applyUpgrade(id) {
  switch (id) {
    case "dmg": MOD.damage += 0.35; break;
    case "rate": MOD.fireRate += 0.3; break;
    case "multi": MOD.multi += 1; break;
    case "speed": MOD.speed += 0.2; break;
    case "hp": S.maxHp += 25; S.hp = Math.min(S.maxHp, S.hp + 25); break;
    case "magnet": MOD.magnet += 0.5; break;
    case "pierce": MOD.pierce += 1; break;
    case "frenzy": S.frenzyNeed = Math.max(4, S.frenzyNeed - 2); break;
  }
  S.upgrade = null;
  S.paused = false;
  Audio.pick();
}

function hurt(dmg) {
  if (S.elapsed < CONFIG.grace || S.ship.iframes > 0) return;
  S.hp -= dmg;
  S.ship.iframes = CONFIG.iframes;
  S.flash = 0.4; S.shake = Math.min(1, S.shake + 0.7);
  Audio.hurt();
  if (S.hp <= 0) { S.hp = 0; endGame(); }
}

// ===== Input (floating joystick + keyboard + mouse) =====
const keys = { left: false, right: false, up: false, down: false };
let joy = { id: -1, active: false, cx: 0, cy: 0, x: 0, y: 0 };
let mouseTarget = null;
let lastInputT = 0;

function toCanvas(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function moveVector() {
  let vx = 0, vy = 0;
  if (joy.active) {
    const dx = joy.x - joy.cx, dy = joy.y - joy.cy;
    const len = Math.hypot(dx, dy);
    if (len > 4) { const s = Math.min(len, CONFIG.joyRadius) / CONFIG.joyRadius; vx = (dx / len) * s; vy = (dy / len) * s; }
  }
  if (keys.left) vx -= 1;
  if (keys.right) vx += 1;
  if (keys.up) vy -= 1;
  if (keys.down) vy += 1;
  if ((vx || vy)) { const l = Math.hypot(vx, vy); vx /= l; vy /= l; return { vx, vy }; }
  if (mouseTarget) {
    const dx = mouseTarget.x - S.ship.x, dy = mouseTarget.y - S.ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) return { vx: (dx / d), vy: (dy / d) };
  }
  return { vx: 0, vy: 0 };
}

function onAction(x, y) {
  if (S.state === "title" || S.state === "over") { start(); return; }
  if (S.state !== "playing") return;
  if (S.upgrade) { pickUpgradeAt(x, y); return; }
  if (S.tutorial && hitSkip(x, y)) { S.tutorial = false; saveTutorialSeen(); return; }
  joy.id = 0; joy.active = true; joy.cx = x; joy.cy = y; joy.x = x; joy.y = y;
}

function pickUpgradeAt(x, y) {
  const cards = upgradeRects();
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { applyUpgrade(S.upgrade.choices[i]); return; }
  }
}

function upgradeRects() {
  const cw = Math.min(W * 0.86, 560), ch = 96, gap = 16;
  const x0 = W / 2 - cw / 2;
  const y0 = H * 0.42;
  return [0, 1, 2].map((i) => ({ x: x0, y: y0 + i * (ch + gap), w: cw, h: ch }));
}

function hitSkip(x, y) {
  const bw = 140, bh = 64, bx = W / 2 - bw / 2, by = H - bh - 24;
  return x >= bx && x <= bx + bw && y >= by && y <= by + bh;
}

canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const now = performance.now();
  if (now - lastInputT < 40) return;
  lastInputT = now;
  const p = toCanvas(e);
  if (e.pointerType === "mouse") mouseTarget = p;
  onAction(p.x, p.y);
});
canvas.addEventListener("pointermove", (e) => {
  const p = toCanvas(e);
  if (e.pointerType === "mouse") { mouseTarget = p; if (S.state !== "playing" || S.upgrade) return; }
  if (joy.active) { joy.x = p.x; joy.y = p.y; }
});
window.addEventListener("pointerup", (e) => { joy.active = false; joy.id = -1; });
window.addEventListener("pointercancel", () => { joy.active = false; joy.id = -1; });

window.addEventListener("keydown", (e) => {
  const k = e.key;
  if (k === " " || k === "Enter" || e.code === "Space") {
    e.preventDefault();
    if (S.state === "title" || S.state === "over") start();
    return;
  }
  if (S.state === "playing" && S.upgrade) {
    if (k === "1") applyUpgrade(S.upgrade.choices[0]);
    else if (k === "2") applyUpgrade(S.upgrade.choices[1]);
    else if (k === "3") applyUpgrade(S.upgrade.choices[2]);
    return;
  }
  const down = true;
  if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = down;
  else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = down;
  else if (k === "ArrowUp" || k === "w" || k === "W") keys.up = down;
  else if (k === "ArrowDown" || k === "s" || k === "S") keys.down = down;
  else if (k === "m" || k === "M") Audio.toggleMute();
});
window.addEventListener("keyup", (e) => {
  const k = e.key;
  if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = false;
  else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = false;
  else if (k === "ArrowUp" || k === "w" || k === "W") keys.up = false;
  else if (k === "ArrowDown" || k === "s" || k === "S") keys.down = false;
});
window.addEventListener("blur", () => { keys.left = keys.right = keys.up = keys.down = false; joy.active = false; });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { try { Audio.ctx && Audio.ctx.suspend(); } catch (e) {} }
  else { try { Audio.ctx && Audio.ctx.resume(); } catch (e) {} }
});

// ===== Update =====
function update(dt) {
  if (S.state !== "playing" || S.paused) return;
  S.elapsed += dt;

  // Tutorial timer.
  if (S.tutorial) {
    S.tutorialT -= dt;
    if (S.tutorialT <= 0 || S.tutorialMoved >= 70) { S.tutorial = false; saveTutorialSeen(); }
  }

  // Ship movement.
  const mv = moveVector();
  const spd = CONFIG.shipSpeed * MOD.speed;
  S.ship.vx = mv.vx * spd;
  S.ship.vy = mv.vy * spd;
  S.ship.x = clamp(S.ship.x + S.ship.vx * dt, S.ship.r, W - S.ship.r);
  S.ship.y = clamp(S.ship.y + S.ship.vy * dt, S.ship.r, H - S.ship.r);
  if (Math.hypot(mv.vx, mv.vy) > 0.1) S.ship.angle = Math.atan2(mv.vy, mv.vx);
  const moved = Math.hypot(S.ship.vx, S.ship.vy) * dt;
  if (S.tutorial) S.tutorialMoved += moved;
  S.ship.iframes -= dt;

  // Auto-fire.
  S.fireT -= dt;
  if (S.fireT <= 0 && !S.tutorial) {
    const base = CONFIG.fire.interval / (1 + MOD.fireRate);
    S.fireT = S.frenzyT > 0 ? base / 2 : base;
    fire();
  }
  S.frenzyT = Math.max(0, S.frenzyT - dt);

  // Waves & spawning.
  if (!S.tutorial) {
    S.waveT -= dt;
    if (S.waveT <= 0) startWave(S.wave + 1);
    if (S.spawnQueue > 0) {
      S.spawnT -= dt;
      if (S.spawnT <= 0) {
        S.spawnQueue--;
        spawnEnemy(pickEnemyType(), edgePos());
        S.spawnT = spawnInterval();
      }
    }
  }

  // Enemies.
  let k = 0;
  while (k < poolEnemies.active.length) {
    const i = poolEnemies.active[k];
    const e = poolEnemies.items[i];
    e.flashT -= dt;
    e.wob += dt * 3;
    // knockback decay then chase.
    const dx = S.ship.x - e.x, dy = S.ship.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.x += e.kx * dt; e.y += e.ky * dt;
    e.kx *= Math.max(0, 1 - 8 * dt); e.ky *= Math.max(0, 1 - 8 * dt);
    e.x += (dx / d) * e.speed * dt;
    e.y += (dy / d) * e.speed * dt;
    // Contact damage.
    if (d < S.ship.r + e.r) hurt(e.damage);
    if (e.hp <= 0) { killEnemy(e); poolEnemies.release(i); }
    else k++;
  }

  // Bullets.
  k = 0;
  while (k < poolBullets.active.length) {
    const bi = poolBullets.active[k];
    const b = poolBullets.items[bi];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20;
    if (!dead) {
      for (let e2 = 0; e2 < poolEnemies.active.length; e2++) {
        const ei = poolEnemies.active[e2];
        if (b.hit.indexOf(ei) >= 0) continue;
        const e = poolEnemies.items[ei];
        const rr = e.r + b.r;
        const ex = e.x - b.x, ey = e.y - b.y;
        if (ex * ex + ey * ey <= rr * rr) {
          b.hit.push(ei);
          hitEnemy(e, b);
          if (b.pierce > 0) b.pierce--;
          else { dead = true; }
          break;
        }
      }
    }
    if (dead) poolBullets.release(bi);
    else k++;
  }

  // Gems.
  const magnetR = CONFIG.magnet * MOD.magnet;
  for (let g = S.gems.length - 1; g >= 0; g--) {
    const gm = S.gems[g];
    gm.life -= dt;
    gm.vx *= Math.max(0, 1 - 2.2 * dt);
    gm.vy *= Math.max(0, 1 - 2.2 * dt);
    const dx = S.ship.x - gm.x, dy = S.ship.y - gm.y;
    const d2 = dx * dx + dy * dy;
    const pullR = S.frenzyT > 0 ? 1e9 : magnetR;
    if (d2 < pullR * pullR) {
      const d = Math.sqrt(d2) || 1;
      gm.vx += (dx / d) * 1400 * dt;
      gm.vy += (dy / d) * 1400 * dt;
    }
    gm.x += gm.vx * dt; gm.y += gm.vy * dt;
    const rr = S.ship.r + gm.r + 6;
    if (d2 < rr * rr) { collectGem(gm); S.gems.splice(g, 1); continue; }
    if (gm.life <= 0) S.gems.splice(g, 1);
  }

  // Sparks.
  for (let p = S.sparks.length - 1; p >= 0; p--) {
    const s = S.sparks[p];
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= (1 - 3 * dt); s.vy *= (1 - 3 * dt);
    if (s.life <= 0) S.sparks.splice(p, 1);
  }
  // Floaters.
  for (let f = S.floaters.length - 1; f >= 0; f--) {
    const fl = S.floaters[f];
    fl.life -= dt; fl.y += fl.vy * dt;
    if (fl.life <= 0) S.floaters.splice(f, 1);
  }

  // Juice decay.
  S.shake = Math.max(0, S.shake - dt * 2.4);
  S.flash = Math.max(0, S.flash - dt * 2.2);
  if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
  syncGame();
}

// ===== Render =====
function label(str, x, y, size, color, align, bold) {
  ctx.font = (bold ? "bold " : "") + size + "px system-ui,sans-serif";
  ctx.textAlign = align || "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color || "#fff";
  ctx.shadowColor = "rgba(0,0,0,0.75)";
  ctx.shadowBlur = 6;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
}

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0a0e1e");
  g.addColorStop(0.6, "#141a36");
  g.addColorStop(1, "#1b1330");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // faint grid
  ctx.strokeStyle = "rgba(120,140,220,0.05)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y <= H; y += 64) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // stars
  ctx.fillStyle = "rgba(220,230,255,0.7)";
  for (const s of stars) {
    s.y += s.sp;
    if (s.y > H) { s.y = -2; s.x = Math.random() * W; }
    ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(s.tw + performance.now() * 0.001));
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
}

function drawShape(x, y, r, shape, color, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.fillStyle = color;
  ctx.beginPath();
  if (shape === "diamond") { ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0); }
  else if (shape === "tri") { ctx.moveTo(0, -r); ctx.lineTo(r, r); ctx.lineTo(-r, r); }
  else if (shape === "square") { ctx.rect(-r, -r, r * 2, r * 2); }
  else if (shape === "hex") { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - Math.PI / 2; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); } }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawEnemies() {
  for (const i of poolEnemies.active) {
    const e = poolEnemies.items[i];
    const col = e.flashT > 0 ? "#ffffff" : e.color;
    drawShape(e.x, e.y, e.r, e.shape, col, e.wob * 0.2);
    // glow ring
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 3, 0, TAU); ctx.stroke();
    if (e.boss && e.hp < e.maxHp) {
      // small hp hint on boss itself
      const w = e.r * 2, p = clamp(e.hp / e.maxHp, 0, 1);
      ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(e.x - w / 2, e.y - e.r - 14, w, 6);
      ctx.fillStyle = "#ff5d6c"; ctx.fillRect(e.x - w / 2, e.y - e.r - 14, w * p, 6);
    }
  }
}

function drawBullets() {
  ctx.fillStyle = "#ffd54a";
  for (const i of poolBullets.active) {
    const b = poolBullets.items[i];
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
  }
}

function drawGems() {
  for (const gm of S.gems) {
    const a = clamp(gm.life / 2, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = "#7ef7c0";
    ctx.save();
    ctx.translate(gm.x, gm.y);
    ctx.rotate(performance.now() * 0.004);
    ctx.beginPath();
    ctx.moveTo(0, -gm.r); ctx.lineTo(gm.r, 0); ctx.lineTo(0, gm.r); ctx.lineTo(-gm.r, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawShip() {
  const sh = S.ship;
  const blink = sh.iframes > 0 && Math.sin(performance.now() * 0.03) > 0;
  ctx.save();
  ctx.translate(sh.x, sh.y);
  ctx.globalAlpha = blink ? 0.35 : 1;
  // engine flame
  const moving = Math.hypot(sh.vx, sh.vy) > 20;
  if (moving) {
    ctx.rotate(sh.angle);
    const fg = ctx.createLinearGradient(-sh.r - 12, 0, -sh.r - 4, 0);
    fg.addColorStop(0, "rgba(255,180,80,0)");
    fg.addColorStop(1, "rgba(255,180,80,0.9)");
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(-sh.r - 2, -5); ctx.lineTo(-sh.r - 16, 0); ctx.lineTo(-sh.r - 2, 5); ctx.closePath(); ctx.fill();
    ctx.rotate(-sh.angle);
  }
  // glow
  ctx.shadowColor = "#57e6ff"; ctx.shadowBlur = 18;
  ctx.rotate(sh.angle);
  ctx.fillStyle = "#57e6ff";
  ctx.beginPath(); ctx.moveTo(sh.r + 4, 0); ctx.lineTo(-sh.r, -sh.r); ctx.lineTo(-sh.r * 0.4, 0); ctx.lineTo(-sh.r, sh.r); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
  ctx.rotate(-sh.angle);
  ctx.restore();

  // Frenzy ring.
  if (S.state === "playing") {
    const rr = sh.r + 12;
    const prog = S.frenzyT > 0 ? 1 : S.frenzyGems / S.frenzyNeed;
    ctx.strokeStyle = "rgba(126,247,192,0.25)";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(sh.x, sh.y, rr, 0, TAU); ctx.stroke();
    if (prog > 0) {
      ctx.strokeStyle = S.frenzyT > 0 ? "#ffd54a" : "#7ef7c0";
      ctx.beginPath(); ctx.arc(sh.x, sh.y, rr, -Math.PI / 2, -Math.PI / 2 + prog * TAU); ctx.stroke();
    }
    if (S.frenzyT > 0) {
      const pulse = 1 + Math.sin(performance.now() * 0.02) * 0.1;
      ctx.strokeStyle = "rgba(255,213,74,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sh.x, sh.y, rr * pulse, 0, TAU); ctx.stroke();
    }
  }
}

function drawSparks() {
  for (const s of S.sparks) {
    const a = clamp(s.life / s.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters() {
  ctx.textAlign = "center";
  ctx.font = "bold 15px system-ui,sans-serif";
  for (const f of S.floaters) {
    ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function bar(x, y, w, h, pct, fg, bg) {
  ctx.fillStyle = bg || "rgba(0,0,0,0.45)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fg;
  ctx.fillRect(x, y, w * clamp(pct, 0, 1), h);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

function drawHUD() {
  if (S.state === "title") return;
  // HP bar (top-left).
  const hw = Math.min(240, W * 0.42);
  label(L("HP", "MÁU"), 16, 26, 15, "#ff8f9a", "left", true);
  bar(54, 14, hw, 18, S.hp / S.maxHp, "#ff5d6c");
  // XP bar.
  label("Lv " + S.level, 16, 54, 15, "#ffd54a", "left", true);
  bar(54, 42, hw, 12, S.xp / S.xpNeed, "#7ef7c0", "rgba(0,0,0,0.45)");

  // Wave (top-center).
  label(L("Wave " + S.wave, "Sóng " + S.wave), W / 2, 34, 26, "#ffffff", "center", true);

  // Score + best (top-right).
  label(L("Score", "Điểm") + " " + Math.round(S.score), W - 16, 30, 20, "#ffd54a", "right", true);
  label(L("Best", "Kỷ lục") + " " + S.best, W - 16, 54, 14, "rgba(255,255,255,0.7)", "right");

  // Boss health bar (top, full width).
  if (S.bossCount > 0) {
    let boss = null;
    for (const i of poolEnemies.active) { const e = poolEnemies.items[i]; if (e.boss) { boss = e; break; } }
    if (boss) {
      label("👾 " + L("BOSS", "TRÙM"), W / 2, 64, 16, "#e05bff", "center", true);
      const bw = W * 0.6, bx = W / 2 - bw / 2;
      bar(bx, 74, bw, 12, boss.hp / boss.maxHp, "#e05bff");
    }
  }

  // Grace shield hint (first 20s cannot die).
  if (S.elapsed < CONFIG.grace) {
    const remain = Math.ceil(CONFIG.grace - S.elapsed);
    label(L("Shield: " + remain + "s", "Khiên: " + remain + "s"), W / 2, H - 24, 14, "rgba(126,247,192,0.85)", "center");
  }
  label(L("M: mute", "M: tắt tiếng"), 16, H - 16, 13, "rgba(255,255,255,0.5)", "left");
}

function drawJoystick() {
  if (!joy.active || S.state !== "playing") return;
  ctx.strokeStyle = "rgba(255,255,255,0.3)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(joy.cx, joy.cy, CONFIG.joyRadius, 0, TAU); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath(); ctx.arc(joy.x, joy.y, 22, 0, TAU); ctx.fill();
}

function drawBanner() {
  if (!S.banner) return;
  const a = clamp(S.banner.t, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  const bw = W * 0.76, bh = 74, bx = W / 2 - bw / 2, by = H * 0.2;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = "#ffd54a";
  ctx.font = "bold 32px system-ui,sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(S.banner.text, W / 2, by + bh / 2 + 11);
  ctx.restore();
}

function drawHand(x, y, t) {
  const pulse = 1 + Math.sin(t * 6) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  // palm
  ctx.beginPath(); ctx.arc(0, 4, 16, 0, TAU); ctx.fill();
  // finger pointing up
  ctx.fillRect(-5, -30, 10, 34);
  ctx.beginPath(); ctx.arc(0, -30, 5, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawTutorial() {
  if (!S.tutorial || S.state !== "playing") return;
  ctx.fillStyle = "rgba(4,6,14,0.5)";
  ctx.fillRect(0, 0, W, H);
  // pulsing ring around the ship (exact place to touch = anywhere, ship is the anchor).
  const t = performance.now() / 1000;
  ctx.strokeStyle = "rgba(126,247,192,0.6)";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(S.ship.x, S.ship.y, 34 + Math.sin(t * 4) * 4, 0, TAU); ctx.stroke();
  drawHand(S.ship.x + 70, S.ship.y - 10, t);
  // arrow hint
  ctx.fillStyle = "#7ef7c0";
  ctx.beginPath();
  ctx.moveTo(S.ship.x + 40, S.ship.y - 40); ctx.lineTo(S.ship.x + 70, S.ship.y - 40); ctx.lineTo(S.ship.x + 70, S.ship.y - 60);
  ctx.lineTo(S.ship.x + 95, S.ship.y - 40); ctx.lineTo(S.ship.x + 70, S.ship.y - 20); ctx.closePath(); ctx.fill();

  const tsize = Math.max(26, H * 0.05);
  label(L("Drag to move", "Kéo để di chuyển"), W / 2, H * 0.28, tsize, "#ffffff", "center", true);
  label(L("Your drone fires on its own", "Drone của bạn tự bắn"), W / 2, H * 0.28 + tsize + 10, Math.max(16, H * 0.03), "#bfe3ff", "center");
  // Skip button (>= 64px).
  const bw = 140, bh = 64, bx = W / 2 - bw / 2, by = H - bh - 24;
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.strokeRect(bx, by, bw, bh);
  label(L("Skip", "Bỏ qua"), W / 2, by + bh / 2 + 7, 20, "#ffffff", "center", true);
}

// ===== Upgrade overlay =====
function drawIcon(icon, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (icon === "dmg") { ctx.moveTo(-r * 0.55, r * 0.2); ctx.lineTo(0, -r * 0.55); ctx.lineTo(r * 0.55, r * 0.2); }
  else if (icon === "rate") { ctx.moveTo(r * 0.2, -r * 0.6); ctx.lineTo(-r * 0.3, r * 0.05); ctx.lineTo(r * 0.05, r * 0.05); ctx.lineTo(-r * 0.2, r * 0.6); ctx.closePath(); ctx.stroke(); ctx.restore(); return; }
  else if (icon === "multi") { for (let i = 0; i < 3; i++) { ctx.moveTo(-r * 0.5 + i * r * 0.5, 0); ctx.arc(-r * 0.5 + i * r * 0.5, 0, r * 0.16, 0, TAU); } }
  else if (icon === "speed") { ctx.moveTo(-r * 0.2, -r * 0.55); ctx.lineTo(r * 0.25, 0); ctx.lineTo(-r * 0.2, r * 0.55); ctx.moveTo(r * 0.2, -r * 0.55); ctx.lineTo(r * 0.65, 0); ctx.lineTo(r * 0.2, r * 0.55); }
  else if (icon === "hp") { ctx.moveTo(0, -r * 0.6); ctx.lineTo(0, r * 0.6); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(r * 0.6, 0); }
  else if (icon === "magnet") { ctx.arc(0, 0, r * 0.55, Math.PI, 0); ctx.moveTo(-r * 0.55, 0); ctx.lineTo(-r * 0.55, -r * 0.15); ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.55, -r * 0.15); }
  else if (icon === "pierce") { ctx.moveTo(-r * 0.7, 0); ctx.lineTo(r * 0.5, 0); ctx.moveTo(r * 0.2, -r * 0.3); ctx.lineTo(r * 0.55, 0); ctx.lineTo(r * 0.2, r * 0.3); ctx.arc(r * 0.2, 0, r * 0.5, 0, TAU); }
  else if (icon === "frenzy") { ctx.arc(0, 0, r * 0.6, 0, TAU * 1.5); }
  ctx.stroke();
  ctx.restore();
}

function drawUpgrade() {
  if (!S.upgrade) return;
  ctx.fillStyle = "rgba(4,6,14,0.72)";
  ctx.fillRect(0, 0, W, H);
  label(L("LEVEL UP!", "LÊN CẤP!"), W / 2, H * 0.16, 40, "#ffd54a", "center", true);
  label(L("Choose one upgrade", "Chọn một nâng cấp"), W / 2, H * 0.16 + 34, 20, "#ffffff", "center");
  const cards = upgradeRects();
  for (let i = 0; i < 3; i++) {
    const c = cards[i];
    const u = UPGRADES[S.upgrade.choices[i]];
    const hover = mouseTarget && mouseTarget.x >= c.x && mouseTarget.x <= c.x + c.w && mouseTarget.y >= c.y && mouseTarget.y <= c.y + c.h;
    ctx.fillStyle = hover ? "rgba(60,80,140,0.9)" : "rgba(30,40,80,0.9)";
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = hover ? "#7ef7c0" : "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    drawIcon(u.icon, c.x + 40, c.y + c.h / 2, 28);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 20px system-ui,sans-serif";
    ctx.fillText((i + 1) + ". " + u.name[vi ? "vi" : "en"], c.x + 78, c.y + 40);
    ctx.fillStyle = "#bfe3ff";
    ctx.font = "15px system-ui,sans-serif";
    ctx.fillText(u.desc[vi ? "vi" : "en"], c.x + 78, c.y + 66);
  }
}

// ===== Screens =====
function drawTitle() {
  drawBackground();
  ctx.fillStyle = "rgba(4,6,14,0.45)";
  ctx.fillRect(0, 0, W, H);
  const t = performance.now() / 1000;
  // decorative ship
  ctx.save();
  ctx.translate(W / 2, H * 0.3);
  ctx.rotate(Math.sin(t * 0.6) * 0.3);
  ctx.shadowColor = "#57e6ff"; ctx.shadowBlur = 26;
  ctx.fillStyle = "#57e6ff";
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(-24, -24); ctx.lineTo(-10, 0); ctx.lineTo(-24, 24); ctx.closePath(); ctx.fill();
  ctx.restore();
  label("NEON VACUUM", W / 2, H * 0.52, Math.min(64, W * 0.09), "#ffffff", "center", true);
  label(L("Move. It shoots. Survive the swarm.", "Di chuyển. Nó tự bắn. Sống sót trước bầy quái."), W / 2, H * 0.52 + 40, 20, "#bfe3ff", "center");
  label(L("Click / tap / Space to start", "Bấm / chạm / Space để bắt đầu"), W / 2, H * 0.66, 22, "#ffd54a", "center", true);
  label(L("Collect gems · level up · trigger the Magnet Burst", "Nhặt đá · lên cấp · kích hoạt Bùng Nổ Hút"), W / 2, H * 0.72, 16, "rgba(255,255,255,0.75)", "center");
  if (S.best > 0) label(L("Best", "Kỷ lục") + " " + S.best, W / 2, H * 0.8, 18, "#7ef7c0", "center");
}

function drawOver() {
  const t = S.wave, tip = CONFIG.tips[t % CONFIG.tips.length];
  ctx.fillStyle = "rgba(4,6,14,0.7)";
  ctx.fillRect(0, 0, W, H);
  label(L("OVERRUN!", "BỊ ÁP ĐẢO!"), W / 2, H * 0.22, 52, "#ff7a6b", "center", true);
  label(L("Overrun at Wave " + t, "Bị áp đảo ở sóng " + t), W / 2, H * 0.22 + 44, 22, "#ffffff", "center");
  label("💡 " + tip[vi ? "vi" : "en"], W / 2, H * 0.22 + 76, 17, "#ffd54a", "center");
  label(L("Score", "Điểm") + " " + Math.round(S.score), W / 2, H * 0.42, 30, "#ffffff", "center", true);
  const record = Math.round(S.score) >= S.best && S.score > 0;
  label(record ? L("NEW RECORD!", "KỶ LỤC MỚI!") : L("Best", "Kỷ lục") + " " + S.best, W / 2, H * 0.42 + 40, 20, record ? "#ffd54a" : "rgba(255,255,255,0.8)", "center");
  label(L("Click / tap / Space to play again", "Bấm / chạm / Space để chơi lại"), W / 2, H * 0.6, 20, "#7ef7c0", "center", true);
}

function render() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() * 2 - 1) * S.shake * 11, (Math.random() * 2 - 1) * S.shake * 11);
  drawBackground();
  drawGems();
  drawEnemies();
  drawBullets();
  if (S.state === "playing" || S.state === "over") drawShip();
  drawSparks();
  drawFloaters();
  drawJoystick();
  drawHUD();
  drawBanner();
  if (S.flash > 0) {
    ctx.fillStyle = "rgba(255,255,255," + (S.flash * 0.5).toFixed(3) + ")";
    ctx.fillRect(-20, -20, W + 40, H + 40);
  }
  ctx.restore();
  if (S.state === "title") drawTitle();
  else {
    drawTutorial();
    drawUpgrade();
    if (S.state === "over") drawOver();
  }
}

// ===== Main loop =====
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  if (document.hidden) return;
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
  stars = [];
  for (let i = 0; i < 120; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 1.6, sp: 6 + Math.random() * 22, tw: Math.random() * TAU });
}

S.best = loadBest();
resize();
window.addEventListener("resize", resize);
syncGame();
requestAnimationFrame(loop);
