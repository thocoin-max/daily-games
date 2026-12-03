import * as THREE from "../../vendor/three.module.min.js";

/* Rooftop Deadeye — low-poly 3D city sniper.
 * You're a sniper on a rooftop. Below, a plaza of civilian robots wanders and
 * your target (the RED robot carrying a briefcase) hides among them. Scope in,
 * hold your breath to stop the sway, and take the shot — but never hit a
 * civilian. Later rounds add wind and bullet drop. Pure Three.js + WebAudio,
 * zero external requests.
 */

// ===== i18n (every string has a Vietnamese + English version) =====
const vi = (navigator.language || "").startsWith("vi");
const L = (en, vn) => (vi ? vn : en);
const AUTOTEST = new URLSearchParams(location.search).has("autotest");

// ===== window.__game hook (kept in sync at all times) =====
const __game = { state: "title", score: 0, started: false, howto: false };
window.__game = __game;

// ===== helpers =====
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const lerp = (a, b, t) => a + (b - a) * t;

// ===== config (data-driven gameplay) =====
const CFG = {
  rooftop: new THREE.Vector3(0, 6.6, 9.6),
  baseYaw: 0,
  basePitch: -0.42,
  yawRange: 0.52,        // rad clamp around base
  pitchRange: 0.34,
  fovNormal: 60,
  fovZoom: 12,
  sens: 0.0032,          // rad per px of aim drag
  swayAmp: 0.0042,       // idle hand sway (rad)
  breathTime: 3.0,       // seconds to steady
  bulletSpeed: 70,       // units / s
  gravity: 18,           // units / s^2 (bullet drop)
  metersPerUnit: 20,     // display scale
  coreRadius: 0.24,
  bodyRadius: 0.62,
  METERS_PER_UNIT: 20,
};

const PALETTE = {
  skyTop: 0x2b3a67,
  skyBottom: 0xf2b47e,
  fog: 0x3a4a72,
  ground: 0x8a93a6,
  plaza: 0x9aa3b2,
  ledge: 0x3b4356,
  buildings: [0x4a5568, 0x6b5b95, 0x355a6b, 0x7a6a4f, 0x51627a, 0x5d4a6e],
  civilians: [0x5b7a99, 0x7a8fa6, 0x4f6d7a, 0x8a93a6, 0x6e7f96],
  target: 0xe0524d,
  dark: 0x2d2d34,
  core: 0xffb347,
  accent: 0xffd166,
};

const STR = {
  tagline: [L("One shot. Find the red robot.", "Một phát. Tìm đúng robot đỏ.")],
  startHint: [L("Tap / Space to start", "Chạm / Space để bắt đầu")],
  controlsHint: [L("Aim: drag / mouse / WASD · Shoot: tap · Zoom: hold right-click · Steady: hold Shift",
    "Ngắm: kéo / chuột / WASD · Bắn: chạm · Zoom: giữ chuột phải · Nín thở: giữ Shift")],
  best: [L("BEST", "KỶ LỤC")],
  score: [L("SCORE", "ĐIỂM")],
  round: [L("ROUND", "VÒNG")],
  ammo: [L("AMMO", "ĐẠN")],
  wind: [L("WIND", "GIÓ")],
  target: [L("TARGET", "MỤC TIÊU")],
  tutorTxt: [L("Shoot the red robot!", "Hãy bắn robot màu đỏ!")],
  tutorSub: [L("Tap / click to fire", "Chạm / bấm để bắn")],
  skip: [L("Skip", "Bỏ qua")],
  clear: [L("ROUND CLEAR", "HOÀN THÀNH VÒNG")],
  failed: [L("MISSION FAILED", "NHIỆM VỤ THẤT BẠI")],
  replay: [L("Tap / Space to replay", "Chạm / Space để chơi lại")],
  reasonCivilian: [L("You shot a civilian robot!", "Bạn bắn nhầm robot dân thường!")],
  tipCivilian: [L("Only shoot the RED robot with a briefcase.", "Chỉ bắn robot ĐỎ có cầm cặp.")],
  reasonAmmo: [L("Out of ammo!", "Hết đạn rồi!")],
  tipAmmo: [L("Aim for the glowing core — it's an instant kill.", "Ngắm vào lõi phát sáng — hạ gục ngay lập tức.")],
};

// ===== renderer / scene / camera =====
const canvas = document.getElementById("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(PALETTE.fog, 16, 52);

const camera = new THREE.PerspectiveCamera(CFG.fovNormal, 1, 0.1, 260);
camera.position.copy(CFG.rooftop);

// ===== lights =====
scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x6b5b4f, 0.95));
const sun = new THREE.DirectionalLight(0xffe3c2, 1.35);
sun.position.set(8, 14, 6);
scene.add(sun);

// ===== sky dome (gradient) =====
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    top: { value: new THREE.Color(PALETTE.skyTop) },
    bottom: { value: new THREE.Color(PALETTE.skyBottom) },
  },
  vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader: "uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y, -0.05, 1.0); float t = pow(max(h,0.0), 0.7); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }",
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(140, 20, 14), skyMat);
scene.add(sky);

// ===== shared materials / geometries =====
const mat = (c, rough) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: rough ?? 0.9, metalness: 0.04 });
const groundMat = mat(PALETTE.plaza, 1.0);
const ledgeMat = mat(PALETTE.ledge, 1.0);
const darkMat = mat(PALETTE.dark, 0.8);
const targetMat = mat(PALETTE.target, 0.7);
const caseMat = mat(0x241f1c, 0.8);
const coreMat = new THREE.MeshStandardMaterial({ color: PALETTE.core, emissive: 0xff8c1a, emissiveIntensity: 1.6, flatShading: true, roughness: 0.4 });
const civMats = PALETTE.civilians.map((c) => mat(c, 0.85));
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false });

const GEO = {
  ground: new THREE.PlaneGeometry(120, 120),
  ledge: new THREE.BoxGeometry(46, 1.3, 2.6),
  building: new THREE.BoxGeometry(1, 1, 1),
  fountainBase: new THREE.CylinderGeometry(1.6, 1.9, 0.7, 8),
  fountainWater: new THREE.CylinderGeometry(0.9, 0.9, 0.18, 16),
  treeTop: new THREE.ConeGeometry(0.9, 2.4, 7),
  treeTrunk: new THREE.CylinderGeometry(0.22, 0.28, 1.2, 6),
  leg: new THREE.BoxGeometry(0.74, 0.55, 0.42),
  torso: new THREE.BoxGeometry(0.58, 0.82, 0.44),
  head: new THREE.BoxGeometry(0.44, 0.44, 0.44),
  antenna: new THREE.BoxGeometry(0.07, 0.34, 0.07),
  briefcase: new THREE.BoxGeometry(0.5, 0.36, 0.16),
  core: new THREE.SphereGeometry(0.22, 12, 10),
  shadow: new THREE.CircleGeometry(0.55, 20),
  ring: new THREE.TorusGeometry(0.9, 0.06, 8, 32),
  arrow: new THREE.ConeGeometry(0.5, 1.0, 4),
  bullet: new THREE.BoxGeometry(0.12, 0.12, 1.1),
  debris: new THREE.BoxGeometry(0.14, 0.14, 0.14),
};

// ===== environment =====
const ground = new THREE.Mesh(GEO.ground, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, -8);
scene.add(ground);

const plaza = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), mat(0xaeb6c4, 1.0));
plaza.rotation.x = -Math.PI / 2;
plaza.position.set(0, 0.02, -9);
scene.add(plaza);

const ledge = new THREE.Mesh(GEO.ledge, ledgeMat);
ledge.position.set(0, 4.4, 8.8);
scene.add(ledge);

// perimeter buildings
const buildings = [];
const buildingMat = PALETTE.buildings.map((c) => mat(c, 0.95));
for (let i = 0; i < 14; i++) {
  const b = new THREE.Mesh(GEO.building, pick(buildingMat));
  const h = rand(3.5, 9);
  b.scale.set(rand(2, 4.2), h, rand(2, 4.2));
  const side = i % 2 === 0 ? -1 : 1;
  b.position.set(side * rand(11, 17), h / 2, rand(-22, -14));
  scene.add(b);
  buildings.push(b);
}
for (let i = 0; i < 6; i++) {
  const b = new THREE.Mesh(GEO.building, pick(buildingMat));
  const h = rand(3.5, 8);
  b.scale.set(rand(2, 3.6), h, rand(2, 3.6));
  b.position.set(rand(-10, 10), h / 2, rand(-24, -20));
  scene.add(b);
  buildings.push(b);
}

// fountain + trees
const fountain = new THREE.Mesh(GEO.fountainBase, mat(0x9aa3b2, 1.0));
fountain.position.set(0, 0.35, -9);
scene.add(fountain);
const water = new THREE.Mesh(GEO.fountainWater, new THREE.MeshStandardMaterial({ color: 0x5f88b0, flatShading: true, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.85 }));
water.position.set(0, 0.8, -9);
scene.add(water);

for (const [tx, tz] of [[-8, -7], [8, -7], [-8.5, -16], [8.5, -16], [-3, -18], [3, -18]]) {
  const trunk = new THREE.Mesh(GEO.treeTrunk, mat(0x6b4f3a, 1.0));
  trunk.position.set(tx, 0.6, tz);
  scene.add(trunk);
  const top = new THREE.Mesh(GEO.treeTop, mat(0x3f7d5a, 0.95));
  top.position.set(tx, 2.2, tz);
  scene.add(top);
}

// ===== robots =====
const robots = [];       // all alive robots this round
const markers = [];      // target markers (red arrows above targets)
let targetsAlive = [];   // target robots still alive

function makeRobot(x, z, opts) {
  const g = new THREE.Group();
  const leg = new THREE.Mesh(GEO.leg, darkMat); leg.position.y = 0.28; g.add(leg);
  const body = new THREE.Mesh(GEO.torso, opts.mat); body.position.y = 1.0; g.add(body);
  const head = new THREE.Mesh(GEO.head, opts.mat); head.position.y = 1.62; g.add(head);
  const ant = new THREE.Mesh(GEO.antenna, darkMat); ant.position.y = 2.02; g.add(ant);
  const shadow = new THREE.Mesh(GEO.shadow, shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; g.add(shadow);

  let briefcase = null;
  if (opts.target || opts.decoy) {
    briefcase = new THREE.Mesh(GEO.briefcase, caseMat);
    briefcase.position.set(0.44, 0.95, 0.12);
    g.add(briefcase);
  }
  let core = null;
  if (opts.target) {
    core = new THREE.Mesh(GEO.core, coreMat);
    core.position.set(0, 1.12, 0.5);
    g.add(core);
  }

  g.position.set(x, 0, z);
  scene.add(g);

  const robot = {
    group: g, isTarget: !!opts.target, isCivilian: !opts.target, decoy: !!opts.decoy,
    radius: CFG.bodyRadius, dead: false, speed: opts.target ? 0.7 : 1.15,
    wander: new THREE.Vector3(x, 0, z), bobPhase: rand(0, 6.28), bob: opts.target ? 0 : rand(0.6, 1.2),
    fall: null, // { t, dir }
    base: new THREE.Vector3(x, 0, z),
  };
  if (opts.target) {
    const mk = new THREE.Mesh(GEO.arrow, new THREE.MeshStandardMaterial({ color: PALETTE.target, emissive: 0xff4a40, emissiveIntensity: 0.8, flatShading: true }));
    mk.position.set(x, 3.0, z);
    mk.rotation.x = Math.PI;
    scene.add(mk);
    markers.push({ mesh: mk, robot, phase: rand(0, 6.28) });
    targetsAlive.push(robot);
  }
  robots.push(robot);
  return robot;
}

function coreWorld(r) { return new THREE.Vector3(r.group.position.x, r.group.position.y + 1.12, r.group.position.z + 0.5); }
function bodyWorld(r) { return new THREE.Vector3(r.group.position.x, r.group.position.y + 1.0, r.group.position.z); }

function clearRobots() {
  for (const r of robots) scene.remove(r.group);
  for (const m of markers) scene.remove(m.mesh);
  robots.length = 0;
  markers.length = 0;
  targetsAlive = [];
}

// ===== effects (sparks, debris, bullets) =====
const SPARK_N = 260;
const sparkGeo = new THREE.BufferGeometry();
const sparkPos = new Float32Array(SPARK_N * 3);
const sparkCol = new Float32Array(SPARK_N * 3);
const sparkVel = new Float32Array(SPARK_N * 3);
const sparkLife = new Float32Array(SPARK_N);
for (let i = 0; i < SPARK_N; i++) sparkLife[i] = 0;
sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3));
const sparkMat = new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const sparks = new THREE.Points(sparkGeo, sparkMat);
sparks.frustumCulled = false;
scene.add(sparks);
let sparkCursor = 0;

function emitSparks(pos, color, count) {
  const c = new THREE.Color(color);
  for (let n = 0; n < count; n++) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % SPARK_N;
    sparkPos[i * 3] = pos.x; sparkPos[i * 3 + 1] = pos.y; sparkPos[i * 3 + 2] = pos.z;
    sparkCol[i * 3] = c.r; sparkCol[i * 3 + 1] = c.g; sparkCol[i * 3 + 2] = c.b;
    const th = rand(0, 6.283), ph = rand(-1, 1);
    const sp = rand(2, 7);
    sparkVel[i * 3] = Math.cos(th) * Math.cos(ph) * sp;
    sparkVel[i * 3 + 1] = Math.abs(Math.sin(ph)) * sp * 0.8 + 1.5;
    sparkVel[i * 3 + 2] = Math.sin(th) * Math.cos(ph) * sp;
    sparkLife[i] = rand(0.3, 0.7);
  }
}

const DEBRIS_N = 16;
const debris = [];
for (let i = 0; i < DEBRIS_N; i++) {
  const d = new THREE.Mesh(GEO.debris, pick([targetMat, darkMat, mat(0xffa34d, 0.7), mat(0x5b7a99, 0.8)]));
  d.visible = false;
  scene.add(d);
  debris.push({ mesh: d, vel: new THREE.Vector3(), life: 0 });
}
function emitDebris(pos, count) {
  let spawned = 0;
  for (const d of debris) {
    if (d.life > 0) continue;
    d.mesh.visible = true;
    d.mesh.position.copy(pos);
    d.vel.set(rand(-3, 3), rand(3, 6), rand(-3, 3));
    d.life = rand(0.5, 0.9);
    d.mesh.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    if (++spawned >= count) break;
  }
}

const bulletMesh = new THREE.Mesh(GEO.bullet, new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffd166, emissiveIntensity: 1.4, flatShading: true }));
bulletMesh.visible = false;
scene.add(bulletMesh);

// ===== round / game state =====
let state = "title";
let round = 1;
let score = 0;
let best = 0;
let ammo = Infinity;
let shotsFired = 0;
let shotsHit = 0;
let roundHadCore = false;
let roundTargets = 1;
let windVec = new THREE.Vector3();
let windKmh = 0;
let roundDrop = false;
let roundMoving = false;
let roundDecoy = false;

let bullet = null; // { t, tImpact, dur, origin, dir, g, wind, result, isFinal }
let slowmo = false;
let trauma = 0;
let flash = 0;
let flashRed = false;
let banner = 0; // seconds remaining on round-clear banner
let pendingLose = null; // {reason, at}

let yaw = CFG.baseYaw;
let pitch = CFG.basePitch;
let zoom = false;
let breath = false;
let breathHold = 0;
let swayNow = CFG.swayAmp;

let time = 0;       // world time (scaled)
let last = performance.now();
let runId = 0;      // increments each run, invalidates stale round-transition timers

// ===== audio (WebAudio synth, guarded) =====
let AC = null, master = null, sfxBus = null, musicBus = null, bgmNodes = null, muted = false;

function initAudio() {
  if (AC || AUTOTEST) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
    sfxBus = AC.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    musicBus = AC.createGain(); musicBus.gain.value = 0.16; musicBus.connect(master);
    startBgm();
  } catch (e) { AC = null; }
}
function startBgm() {
  if (!AC || bgmNodes) return;
  try {
    const filt = AC.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 480;
    const o1 = AC.createOscillator(); o1.type = "triangle"; o1.frequency.value = 110;
    const o2 = AC.createOscillator(); o2.type = "triangle"; o2.frequency.value = 164.81;
    const o3 = AC.createOscillator(); o3.type = "sine"; o3.frequency.value = 220;
    const g1 = AC.createGain(); g1.gain.value = 0.5;
    const g2 = AC.createGain(); g2.gain.value = 0.3;
    const g3 = AC.createGain(); g3.gain.value = 0.12;
    const lfo = AC.createOscillator(); lfo.frequency.value = 0.12;
    const lfoGain = AC.createGain(); lfoGain.gain.value = 0.04;
    lfo.connect(lfoGain); lfoGain.connect(g1.gain);
    o1.connect(g1); g1.connect(filt);
    o2.connect(g2); g2.connect(filt);
    o3.connect(g3); g3.connect(filt);
    filt.connect(musicBus);
    o1.start(); o2.start(); o3.start(); lfo.start();
    bgmNodes = { o1, o2, o3, lfo };
  } catch (e) {}
}
function stopBgm() { if (bgmNodes) { try { for (const k in bgmNodes) bgmNodes[k].stop(); } catch (e) {} bgmNodes = null; } }

function tone(freq, dur, type, gain, slideTo, dest) {
  if (!AC) return;
  try {
    const t = AC.currentTime;
    const o = AC.createOscillator(); o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  } catch (e) {}
}
function noise(dur, gain, freq) {
  if (!AC) return;
  try {
    const t = AC.currentTime;
    const len = Math.max(1, Math.floor(AC.sampleRate * dur));
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = AC.createBufferSource(); src.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq || 800; f.Q.value = 1.1;
    const g = AC.createGain(); g.gain.setValueAtTime(gain || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t);
  } catch (e) {}
}
const SFX = {
  shoot: () => { noise(0.16, 0.5, 1400); tone(180, 0.12, "square", 0.12, 60); },
  zoom: () => tone(500, 0.05, "sine", 0.06, 620),
  breath: () => noise(0.5, 0.05, 500),
  hit: () => { noise(0.12, 0.4, 2400); tone(520, 0.16, "sawtooth", 0.16, 120); },
  core: () => { tone(880, 0.12, "square", 0.14, 1760); tone(1320, 0.2, "sine", 0.1, 660); },
  miss: () => tone(120, 0.12, "sine", 0.1, 70),
  civilian: () => { tone(300, 0.5, "sawtooth", 0.2, 90); tone(150, 0.6, "square", 0.12, 60); },
  clear: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, "triangle", 0.16, null), i * 110)); },
  lose: () => { [400, 300, 200, 120].forEach((f, i) => setTimeout(() => tone(f, 0.3, "sawtooth", 0.16, f * 0.8), i * 160)); },
};

// ===== DOM =====
const $ = (id) => document.getElementById(id);
const el = {
  flash: $("flash"), crosshair: $("crosshair"), scope: $("scope"), reticle: $("reticle"), hud: $("hud"),
  scoreChip: $("scoreChip"), bestChip: $("bestChip"), roundChip: $("roundChip"), ammoChip: $("ammoChip"),
  wind: $("wind"), windArrow: $("windArrow"), windVal: $("windVal"), dist: $("dist"), distVal: $("distVal"),
  legend: $("legend"), legendTxt: $("legendTxt"),
  title: $("titleScreen"), tagline: $("tagline"), startHint: $("startHint"), controlsHint: $("controlsHint"), titleBestVal: $("titleBestVal"),
  gameover: $("gameover"), goTitle: $("goTitle"), goReason: $("goReason"), goTip: $("goTip"), goScore: $("goScore"), goBest: $("goBest"), replayHint: $("replayHint"),
  tutor: $("tutor"), tutorTxt: $("tutorTxt"), tutorSub: $("tutorSub"), skipBtn: $("skipBtn"),
  zoomBtn: $("zoomBtn"), breathBtn: $("breathBtn"), fireBtn: $("fireBtn"), muteBtn: $("muteBtn"),
};

function applyStrings() {
  el.tagline.textContent = STR.tagline[0];
  el.startHint.textContent = STR.startHint[0];
  el.controlsHint.textContent = STR.controlsHint[0];
  el.titleBestVal.textContent = best;
  el.legendTxt.textContent = STR.target[0];
  el.tutorTxt.textContent = STR.tutorTxt[0];
  el.tutorSub.textContent = STR.tutorSub[0];
  el.skipBtn.textContent = STR.skip[0];
  el.goTitle.textContent = STR.failed[0];
  el.replayHint.textContent = STR.replay[0];
  el.scoreChip.childNodes[0].nodeValue = STR.score[0] + " ";
  el.bestChip.childNodes[0].nodeValue = STR.best[0] + " ";
  el.roundChip.childNodes[0].nodeValue = STR.round[0] + " ";
  el.ammoChip.childNodes[0].nodeValue = STR.ammo[0] + " ";
}

// ===== round planning =====
function roundPlan(n) {
  if (n <= 1) return { targets: 1, civilians: 0, wind: 0, drop: false, ammo: Infinity, move: false, decoy: false };
  if (n === 2) return { targets: 1, civilians: 5, wind: 0, drop: true, ammo: 3, move: true, decoy: false };
  if (n === 3) return { targets: 2, civilians: 6, wind: 0.55, drop: true, ammo: 4, move: true, decoy: true };
  const targets = n <= 5 ? 2 : 3;
  const civilians = Math.min(5 + n, 9);
  const wind = Math.min(0.55 + (n - 3) * 0.35, 2.1);
  return { targets, civilians, wind, drop: true, ammo: targets + 1, move: true, decoy: n >= 3 };
}

function startRound(n) {
  clearRobots();
  const plan = roundPlan(n);
  round = n;
  roundTargets = plan.targets;
  roundDrop = plan.drop;
  roundMoving = plan.move;
  roundDecoy = plan.decoy;
  ammo = plan.ammo;
  shotsFired = 0; shotsHit = 0; roundHadCore = false;
  windKmh = Math.round(plan.wind * 25);
  const a = rand(-0.9, 0.9) < 0 ? Math.PI * rand(0.8, 1.2) : Math.PI * rand(1.8, 2.2);
  windVec.set(Math.cos(a) * plan.wind, 0, Math.sin(a) * plan.wind);
  if (plan.wind <= 0) windVec.set(0, 0, 0);

  // civilians (never on top of a target spot)
  const spots = [];
  const takeSpot = () => {
    for (let t = 0; t < 40; t++) {
      const x = rand(-8.5, 8.5), z = rand(-15.5, -4.5);
      if (Math.hypot(x, z + 9) < 2.2) continue; // clear the fountain
      if (spots.every((s) => Math.hypot(x - s.x, z - s.z) > 1.4)) { spots.push({ x, z }); return { x, z }; }
    }
    return { x: rand(-8.5, 8.5), z: rand(-15.5, -4.5) };
  };

  // targets first (spread apart)
  for (let i = 0; i < plan.targets; i++) {
    const p = i === 0 && n === 1 ? { x: 0, z: -8.5 } : takeSpot();
    makeRobot(p.x, p.z, { target: true });
  }
  for (let i = 0; i < plan.civilians; i++) {
    const p = takeSpot();
    const decoy = plan.decoy && i === 0;
    makeRobot(p.x, p.z, { civilian: true, decoy, mat: civMats[i % civMats.length] });
  }

  if (n === 1) {
    // tutorial overlay
    __game.howto = true;
    showTutorial();
  }
  updateHud();
}

// ===== tutorial =====
function showTutorial() {
  const seen = (() => { try { return localStorage.getItem("rd.seen") === "1"; } catch (e) { return false; } })();
  el.tutor.classList.remove("hidden");
  el.skipBtn.classList.remove("hidden");
  if (seen) setTimeout(() => hideTutorial(), 1600);
}
function hideTutorial() {
  el.tutor.classList.add("hidden");
  el.skipBtn.classList.add("hidden");
  try { localStorage.setItem("rd.seen", "1"); } catch (e) {}
}
el.skipBtn.addEventListener("click", hideTutorial);

// ===== banner / game over =====
function showBanner(text, stars) {
  banner = 1.7;
  bannerText = text;
  bannerStars = stars;
}
let bannerText = "";
let bannerStars = 0;

// ===== forward vector (with sway) =====
function forward() {
  const ay = yaw + Math.sin(time * 1.3) * swayNow + Math.sin(time * 0.61) * swayNow * 0.5;
  const ap = pitch + Math.cos(time * 1.1) * swayNow * 0.9 + Math.sin(time * 0.47) * swayNow * 0.4;
  const cp = Math.cos(ap), sp = Math.sin(ap);
  const cy = Math.cos(ay), sy = Math.sin(ay);
  return new THREE.Vector3(-sy * cp, sp, -cy * cp).normalize();
}

// ===== shooting =====
function groundTime(O, dir, g) {
  if (g <= 0) return -O.y / (dir.y * CFG.bulletSpeed);
  const A = 0.5 * g, B = -dir.y * CFG.bulletSpeed, C = -O.y;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return 0.6;
  return (-B + Math.sqrt(disc)) / (2 * A);
}
function trajectoryPoint(O, dir, g, w, t) {
  return O.clone().addScaledVector(dir, CFG.bulletSpeed * t)
    .add(new THREE.Vector3(0, -0.5 * g * t * t, 0))
    .addScaledVector(w, t);
}

function computeShot() {
  const O = camera.position.clone();
  const dir = forward();
  const g = roundDrop ? CFG.gravity : 0;
  const w = windVec.clone();
  const tG = groundTime(O, dir, g);
  const steps = 150;
  for (let i = 1; i <= steps; i++) {
    const t = tG * i / steps;
    const p = trajectoryPoint(O, dir, g, w, t);
    for (const r of robots) {
      if (r.dead) continue;
      if (r.isTarget) {
        const c = coreWorld(r);
        if (p.distanceTo(c) <= CFG.coreRadius) return { hit: r, core: true, point: p, t };
      }
      const b = bodyWorld(r);
      if (p.distanceTo(b) <= r.radius) return { hit: r, core: false, point: p, t };
    }
  }
  return { hit: null, core: false, point: trajectoryPoint(O, dir, g, w, tG), t: tG };
}

function fire() {
  if (state !== "playing" || bullet || pendingLose) return;
  if (round <= 1 && !__game.started) return;
  if (ammo !== Infinity && ammo <= 0) return;
  if (ammo !== Infinity) ammo--;
  shotsFired++;
  const O = camera.position.clone();
  const dir = forward();
  const g = roundDrop ? CFG.gravity : 0;
  const w = windVec.clone();
  const result = computeShot();
  const isFinal = result.hit && result.hit.isTarget && targetsAlive.length === 1;
  bullet = {
    t: 0, tImpact: result.t, dur: isFinal ? Math.max(result.t, 1.5) : Math.max(result.t, 0.06),
    origin: O, dir, g, w, result, isFinal,
  };
  bulletMesh.visible = true;
  bulletMesh.position.copy(O);
  bulletMesh.lookAt(O.clone().add(dir));
  SFX.shoot();
  if (isFinal) slowmo = true;
  updateHud();
}

function resolveBullet(b) {
  const r = b.result;
  if (r.hit && r.hit.isCivilian) {
    // hit a civilian -> lose (with feedback)
    killRobot(r.hit, true);
    SFX.civilian();
    flashRed = true; flash = 0.5; trauma = 0.7;
    pendingLose = { reason: "civilian" };
    return;
  }
  if (r.hit && r.hit.isTarget) {
    const core = r.core;
    killRobot(r.hit, false);
    if (core) { SFX.core(); roundHadCore = true; shotsHit++; }
    else { SFX.hit(); shotsHit++; }
    const pts = core ? 250 : 100;
    score += pts;
    flash = core ? 0.35 : 0.22; trauma = core ? 0.5 : 0.35;
    if (targetsAlive.length === 0) {
      // round clear
      SFX.clear();
      const perfect = shotsFired === roundTargets;
      const stars = Math.min(3, 1 + (perfect ? 1 : 0) + (roundHadCore ? 1 : 0));
      score += ammo === Infinity ? 0 : (ammo * 25);
      showBanner(`${STR.clear[0]} ${round}`, stars);
      const next = round + 1, myRun = runId;
      setTimeout(() => { if (state === "playing" && runId === myRun) startRound(next); }, 1800);
    } else if (ammo !== Infinity && ammo <= 0) {
      pendingLose = { reason: "ammo" };
    }
    updateHud();
    return;
  }
  // miss
  emitSparks(r.point, 0xb0b8c4, 6);
  SFX.miss();
  if (ammo !== Infinity && ammo <= 0 && targetsAlive.length > 0) {
    pendingLose = { reason: "ammo" };
  }
}

function killRobot(r, civilian) {
  r.dead = true;
  const pos = coreWorld(r);
  emitSparks(pos, civilian ? 0xffd166 : 0xffb347, 26);
  emitDebris(pos, civilian ? 6 : 9);
  // ragdoll fall
  r.fall = { t: 0, dir: (Math.random() < 0.5 ? 1 : -1) * rand(1.2, 1.6) };
  // remove its marker
  for (let i = 0; i < markers.length; i++) {
    if (markers[i].robot === r) { scene.remove(markers[i].mesh); markers.splice(i, 1); break; }
  }
  if (r.isTarget) {
    const idx = targetsAlive.indexOf(r);
    if (idx >= 0) targetsAlive.splice(idx, 1);
  }
}

// ===== game flow =====
function startGame() {
  if (state === "playing") return;
  initAudio();
  if (AC && AC.state === "suspended") AC.resume().catch(() => {});
  startBgm();
  state = "playing";
  __game.state = "playing";
  __game.started = true;
  runId++;
  lastPX = cursorX; lastPY = cursorY; aimSeen = true;
  score = 0;
  round = 1;
  yaw = CFG.baseYaw; pitch = CFG.basePitch;
  zoom = false; breath = false; breathHold = 0; swayNow = CFG.swayAmp;
  bullet = null; slowmo = false; pendingLose = null; trauma = 0; flash = 0; banner = 0;
  el.title.classList.add("hidden");
  el.gameover.classList.add("hidden");
  startRound(1);
  try { parent.postMessage({ type: "start" }, "*"); } catch (e) {}
  applyHudVisibility();
}

function lose(reason) {
  state = "over";
  __game.state = "over";
  zoom = false; breath = false; slowmo = false;
  if (score > best) { best = score; try { localStorage.setItem("rd.best", String(best)); } catch (e) {} }
  el.goReason.textContent = reason === "civilian" ? STR.reasonCivilian[0] : STR.reasonAmmo[0];
  el.goTip.textContent = reason === "civilian" ? STR.tipCivilian[0] : STR.tipAmmo[0];
  el.goScore.textContent = score;
  el.goBest.textContent = best;
  el.gameover.classList.remove("hidden");
  SFX.lose();
  stopBgm();
  applyHudVisibility();
  try { parent.postMessage({ type: "gameover", score }, "*"); } catch (e) {}
}

// ===== HUD =====
function applyHudVisibility() {
  const playing = state === "playing";
  el.crosshair.style.display = playing ? "block" : "none";
  el.hud.style.display = playing ? "block" : "none";
  if (!playing) { el.scope.classList.remove("on"); el.reticle.classList.remove("on"); }
}
function updateHud() {
  __game.score = score;
  el.scoreChip.querySelector("b").textContent = score;
  el.bestChip.querySelector("b").textContent = best;
  el.roundChip.querySelector("b").textContent = round;
  el.ammoChip.querySelector("b").textContent = ammo === Infinity ? "∞" : String(ammo);
  if (windKmh > 0) {
    el.wind.style.display = "flex";
    el.windVal.textContent = windKmh + " km/h";
    const ang = Math.atan2(windVec.x, windVec.z) * (180 / Math.PI);
    el.windArrow.style.transform = `rotate(${ang}deg)`;
  } else {
    el.wind.style.display = "none";
  }
  // distance to nearest target
  let nearest = 0;
  if (targetsAlive.length) {
    let mn = Infinity;
    for (const r of targetsAlive) {
      const d = camera.position.distanceTo(r.group.position);
      if (d < mn) mn = d;
    }
    nearest = Math.round(mn * CFG.metersPerUnit / 10) * 10;
  }
  el.distVal.textContent = nearest;
}

// ===== banner DOM (uses an inline overlay div) =====
const bannerEl = document.createElement("div");
bannerEl.style.cssText = "position:fixed;left:50%;top:30%;transform:translate(-50%,-50%);z-index:48;text-align:center;pointer-events:none;opacity:0;transition:opacity 0.2s ease;";
bannerEl.innerHTML = '<div style="font-size:clamp(28px,6vw,54px);font-weight:900;color:#fff;text-shadow:0 3px 16px rgba(0,0,0,0.8);"></div><div class="stars" style="color:#ffd166;"></div>';
document.body.appendChild(bannerEl);
const bannerTitleEl = bannerEl.firstChild;
const bannerStarsEl = bannerEl.lastChild;

// ===== input =====
let pointerDown = false;
let downX = 0, downY = 0, lastPX = 0, lastPY = 0, moved = false, downT = 0;
let aimSeen = false;
let cursorX = 0, cursorY = 0;
window.addEventListener("pointermove", (e) => { cursorX = e.clientX; cursorY = e.clientY; });

canvas.addEventListener("pointerdown", (e) => {
  initAudio();
  lastPX = e.clientX; lastPY = e.clientY; aimSeen = true;
  if (state === "title") { startGame(); return; }
  if (state === "over") { return; }
  pointerDown = true; downX = e.clientX; downY = e.clientY;
  moved = false; downT = performance.now();
  if (e.button === 2) { setZoom(true); }
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener("pointermove", (e) => {
  if (state !== "playing") return;
  if (!aimSeen) { lastPX = e.clientX; lastPY = e.clientY; aimSeen = true; return; }
  if (e.pointerType === "mouse" || pointerDown) {
    const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
    if (pointerDown && Math.hypot(e.clientX - downX, e.clientY - downY) > 7) moved = true;
    const s = CFG.sens * (zoom ? 0.28 : 1);
    yaw = clamp(yaw - dx * s, CFG.baseYaw - CFG.yawRange, CFG.baseYaw + CFG.yawRange);
    pitch = clamp(pitch - dy * s, CFG.basePitch - CFG.pitchRange, CFG.basePitch + CFG.pitchRange);
  }
  lastPX = e.clientX; lastPY = e.clientY;
});
canvas.addEventListener("pointerup", (e) => {
  if (state === "over") { restartIfTap(); pointerDown = false; return; }
  if (state === "title") return;
  if (e.button === 2) { setZoom(false); }
  const isTap = !moved && (performance.now() - downT) < 500;
  if (isTap && e.button === 0) {
    if (bullet && bullet.isFinal) { skipSlowmo(); }
    else fire();
  }
  pointerDown = false;
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

function setZoom(on) {
  if (state !== "playing") { zoom = false; return; }
  zoom = on;
  el.scope.classList.toggle("on", on);
  el.reticle.classList.toggle("on", on);
  if (on) SFX.zoom();
}
function setBreath(on) {
  if (state !== "playing") { breath = false; return; }
  breath = on;
  if (on) SFX.breath();
}
function skipSlowmo() {
  if (bullet && bullet.isFinal) { bullet.dur = 0.05; slowmo = false; }
}
function restartIfTap() {
  // tapping the game-over overlay restarts
  startGame();
}

// desktop: any click on the game-over overlay restarts
el.gameover.addEventListener("click", () => { if (state === "over") startGame(); });
el.title.addEventListener("click", () => { if (state === "title") startGame(); });

// keyboard
window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  initAudio();
  const k = e.code;
  if (state === "title" && (k === "Space" || k === "Enter")) { e.preventDefault(); startGame(); return; }
  if (state === "over" && (k === "Space" || k === "Enter")) { e.preventDefault(); startGame(); return; }
  if (state !== "playing") return;
  switch (k) {
    case "Space": e.preventDefault(); if (bullet && bullet.isFinal) skipSlowmo(); else fire(); break;
    case "ShiftLeft": case "ShiftRight": setBreath(true); break;
    case "ArrowLeft": case "KeyA": yaw = clamp(yaw + CFG.sens * 40 * (zoom ? 0.28 : 1), CFG.baseYaw - CFG.yawRange, CFG.baseYaw + CFG.yawRange); break;
    case "ArrowRight": case "KeyD": yaw = clamp(yaw - CFG.sens * 40 * (zoom ? 0.28 : 1), CFG.baseYaw - CFG.yawRange, CFG.baseYaw + CFG.yawRange); break;
    case "ArrowUp": case "KeyW": pitch = clamp(pitch + CFG.sens * 40 * (zoom ? 0.28 : 1), CFG.basePitch - CFG.pitchRange, CFG.basePitch + CFG.pitchRange); break;
    case "ArrowDown": case "KeyS": pitch = clamp(pitch - CFG.sens * 40 * (zoom ? 0.28 : 1), CFG.basePitch - CFG.pitchRange, CFG.basePitch + CFG.pitchRange); break;
    case "KeyM": toggleMute(); break;
  }
});
window.addEventListener("keyup", (e) => {
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") setBreath(false);
});
window.addEventListener("blur", () => { pointerDown = false; breath = false; zoom = false; el.scope.classList.remove("on"); el.reticle.classList.remove("on"); });
canvas.addEventListener("pointercancel", () => { pointerDown = false; breath = false; zoom = false; el.scope.classList.remove("on"); el.reticle.classList.remove("on"); });

// mobile buttons
el.zoomBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); setZoom(true); });
el.zoomBtn.addEventListener("pointerup", () => setZoom(false));
el.zoomBtn.addEventListener("pointerleave", () => setZoom(false));
el.breathBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); setBreath(true); });
el.breathBtn.addEventListener("pointerup", () => setBreath(false));
el.breathBtn.addEventListener("pointerleave", () => setBreath(false));
el.fireBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); if (state === "title") { startGame(); return; } if (state === "over") { startGame(); return; } if (bullet && bullet.isFinal) skipSlowmo(); else fire(); });

function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  el.muteBtn.textContent = muted ? "🔇" : "🔊";
}
el.muteBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleMute(); });

// ===== resize / context =====
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
canvas.addEventListener("webglcontextrestored", () => resize());

// ===== per-frame update =====
function update(dt) {
  const tScale = slowmo ? 0.35 : 1;
  time += dt * tScale;

  // sway + breath
  if (breath && state === "playing") {
    breathHold += dt;
    swayNow = CFG.swayAmp * clamp(1 - breathHold / CFG.breathTime, 0.06, 1);
  } else {
    breathHold = Math.max(0, breathHold - dt * 1.5);
    swayNow = CFG.swayAmp;
  }

  // robots wander
  for (const r of robots) {
    if (r.dead) continue;
    const moving = roundMoving || r.isTarget ? (r.isTarget && !roundMoving ? false : true) : false;
    const canMove = r.isCivilian ? true : roundMoving;
    if (canMove && !r.fall) {
      const dx = r.wander.x - r.group.position.x, dz = r.wander.z - r.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.3) {
        const nx = clamp(r.base.x + rand(-5, 5), -8.5, 8.5), nz = clamp(r.base.z + rand(-4, 4), -15.5, -4.5);
        r.wander.set(nx, 0, nz);
      } else {
        r.group.position.x += (dx / dist) * r.speed * dt * tScale;
        r.group.position.z += (dz / dist) * r.speed * dt * tScale;
      }
    }
    r.bobPhase += dt * 5;
    if (!r.fall) r.group.position.y = Math.sin(r.bobPhase) * 0.04 * (r.bob || 0.2);
  }

  // ragdoll fall
  for (const r of robots) {
    if (r.fall) {
      r.fall.t += dt / 0.55;
      const t = Math.min(1, r.fall.t);
      r.group.rotation.x = r.fall.dir * (t * t);
      r.group.position.y = lerp(0, 0.16, t) - (r.group.rotation.x === 0 ? 0 : 0);
      if (t >= 1) r.fall = null;
    }
  }

  // markers bob + pulse
  for (const m of markers) {
    m.phase += dt * 4;
    m.mesh.position.y = 3.0 + Math.sin(m.phase) * 0.25;
    m.mesh.position.x = m.robot.group.position.x;
    m.mesh.position.z = m.robot.group.position.z;
    const s = 1 + Math.sin(m.phase * 2) * 0.12;
    m.mesh.scale.setScalar(s);
  }

  // bullet
  if (bullet) {
    bullet.t += dt / bullet.dur;
    const b = bullet;
    const tt = Math.min(1, b.t);
    const p = trajectoryPoint(b.origin, b.dir, b.g, b.w, tt * b.tImpact);
    bulletMesh.position.copy(p);
    bulletMesh.lookAt(p.clone().add(b.dir.clone().add(b.w.clone().multiplyScalar(0.02))));
    if (b.t >= 1) {
      bulletMesh.visible = false;
      const res = b.result;
      bullet = null;
      slowmo = false;
      resolveBullet(b);
    }
  }

  // sparks
  for (let i = 0; i < SPARK_N; i++) {
    if (sparkLife[i] <= 0) { sparkPos[i * 3 + 1] = -99; continue; }
    sparkLife[i] -= dt;
    sparkVel[i * 3 + 1] -= 14 * dt;
    sparkPos[i * 3] += sparkVel[i * 3] * dt;
    sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
    sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
    if (sparkLife[i] <= 0) sparkPos[i * 3 + 1] = -99;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;

  // debris
  for (const d of debris) {
    if (d.life <= 0) continue;
    d.life -= dt;
    d.vel.y -= 16 * dt;
    d.mesh.position.addScaledVector(d.vel, dt);
    d.mesh.rotation.x += dt * 6; d.mesh.rotation.z += dt * 5;
    if (d.life <= 0) d.mesh.visible = false;
  }

  // pending lose (defer so feedback plays)
  if (pendingLose) {
    if (!pendingLose.at) pendingLose.at = time + 0.55;
    if (time >= pendingLose.at) { const r = pendingLose.reason; pendingLose = null; lose(r); }
  }

  // banner timer
  if (banner > 0) {
    banner -= dt;
    bannerEl.style.opacity = "1";
    bannerTitleEl.textContent = bannerText;
    bannerStarsEl.textContent = "★".repeat(Math.max(1, bannerStars)) + "☆".repeat(3 - Math.max(1, bannerStars));
    if (banner <= 0) bannerEl.style.opacity = "0";
  }

  // camera shake + fov
  trauma = Math.max(0, trauma - dt * 1.6);
  const sh = trauma * trauma;
  const sx = (Math.random() * 2 - 1) * sh * 0.22;
  const sy = (Math.random() * 2 - 1) * sh * 0.18;
  const sz = (Math.random() * 2 - 1) * sh * 0.14;
  camera.position.set(CFG.rooftop.x + sx, CFG.rooftop.y + sy, CFG.rooftop.z + sz);
  const fwd = forward();
  camera.lookAt(camera.position.clone().add(fwd));
  const targetFov = zoom ? CFG.fovZoom : CFG.fovNormal;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 9);
  camera.updateProjectionMatrix();

  // flash
  flash = Math.max(0, flash - dt * 2.4);
  el.flash.style.opacity = flash;
  el.flash.style.background = flashRed ? "rgba(224,82,77,0.6)" : "rgba(255,255,255,0.9)";
  if (flash <= 0) flashRed = false;
}

function render() {
  renderer.render(scene, camera);
}

function loop(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (state !== "title") update(dt);
  render();
  requestAnimationFrame(loop);
}

// ===== visibility pause =====
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (AC && AC.state === "running") AC.suspend().catch(() => {});
  } else {
    if (AC && AC.state === "suspended") AC.resume().catch(() => {});
  }
});

// ===== init =====
best = (() => { try { return parseInt(localStorage.getItem("rd.best") || "0", 10) || 0; } catch (e) { return 0; } })();
applyStrings();
applyHudVisibility();
el.title.classList.remove("hidden");
resize();
requestAnimationFrame(loop);
