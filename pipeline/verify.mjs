// Usage:
//   node pipeline/verify.mjs <slug> [<slug>...]   -> kiểm tra, exit 1 nếu lỗi
//   node pipeline/verify.mjs --pending --mark      -> kiểm tra game chưa verified, ghi meta.json
import { chromium, devices } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GAMES = path.join(ROOT, "games");
const DOCS = path.join(ROOT, "docs");
const SKIP = new Set(["DESIGN.md", "TREND.md", "meta.json", "README.md"]);
const MAX_BYTES = 3 * 1024 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".wasm": "application/wasm", ".ogg": "audio/ogg", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".pck": "application/octet-stream",
};

const args = process.argv.slice(2);
const mark = args.includes("--mark");
let slugs = args.filter((a) => !a.startsWith("--"));

function readMeta(slug) {
  const p = path.join(GAMES, slug, "meta.json");
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
}
function writeMeta(slug, meta) {
  fs.writeFileSync(path.join(GAMES, slug, "meta.json"), JSON.stringify(meta, null, 2));
}
function isHtml5(slug) {
  const d = path.join(GAMES, slug);
  return fs.existsSync(path.join(d, "index.html")) && !fs.existsSync(path.join(d, "project.godot"));
}
function dirSize(d) {
  let n = 0;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return n;
}
function sync(slug) {
  const src = path.join(GAMES, slug);
  const dst = path.join(DOCS, "games", slug);
  fs.rmSync(dst, { recursive: true, force: true });
  fs.cpSync(src, dst, {
    recursive: true,
    filter: (s) => !SKIP.has(path.basename(s)) && !s.endsWith(".import"),
  });
}

if (args.includes("--pending")) {
  slugs = fs.existsSync(GAMES)
    ? fs.readdirSync(GAMES).filter((s) => {
        const m = readMeta(s);
        return m && isHtml5(s) && !m.verified && !m.broken;
      })
    : [];
}
if (!slugs.length) {
  console.log("verify: không có game cần kiểm tra");
  process.exit(0);
}

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let p = path.join(DOCS, u);
  if (!p.startsWith(DOCS)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
  if (!fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(slug) {
  const errors = [];
  if (!isHtml5(slug)) return { ok: false, errors: ["thiếu index.html (game HTML5)"] };
  sync(slug);
  const size = dirSize(path.join(DOCS, "games", slug));
  if (size > MAX_BYTES) errors.push(`dung lượng ${(size / 1048576).toFixed(1)} MB > 3 MB`);

  // Desktop
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) errors.push(`HTTP ${r.status()}: ${r.url().replace(base, "")}`); });
  page.on("requestfailed", (r) => { if (!r.url().endsWith("favicon.ico")) errors.push(`request failed: ${r.url()}`); });
  page.on("request", (r) => { if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) errors.push(`request ngoài: ${r.url()}`); });

  let usesThree = false;
  page.on("request", (r) => { if (r.url().includes("/vendor/three.module")) usesThree = true; });
  await page.goto(`${base}/games/${slug}/index.html?autotest=1`, { waitUntil: "load", timeout: 30000 });
  await sleep(1500);
  const s1 = await page.evaluate(() => (window.__game ? { ...window.__game } : null));
  if (!s1) errors.push("thiếu window.__game");
  const webgl = await page.evaluate(() => [...document.querySelectorAll("canvas")].some((c) => { try { return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } }));
  if (!usesThree || !webgl) errors.push("không phải game 3D: phải import ../../vendor/three.module.min.js và render bằng WebGL");

  await page.mouse.click(640, 400);
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await sleep(800);
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyA", "KeyD", "KeyW", "KeyS"];
  for (let i = 0; i < 40; i++) {
    if (i % 3 === 0) await page.mouse.click(200 + Math.random() * 880, 150 + Math.random() * 450);
    else await page.keyboard.press(keys[i % keys.length]);
    await sleep(150);
  }
  const s2 = await page.evaluate(() => (window.__game ? { ...window.__game } : null));
  if (s1 && s2 && s2.state === "title" && !(s2.score > 0) && !s2.started) {
    errors.push("game không rời màn hình title sau khi click/bấm phím");
  }

  // Dễ hiểu: có tutorial, không thua khi đứng yên 12 giây đầu
  const meta = readMeta(slug) || {};
  for (const k of ["howto_en", "howto_vi"]) {
    if (!Array.isArray(meta[k]) || meta[k].length < 2) errors.push(`meta.json thiếu ${k} (3 dòng hướng dẫn)`);
  }
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.goto(`${base}/games/${slug}/index.html?autotest=1`, { waitUntil: "load" });
  await sleep(1000);
  await page.mouse.click(640, 400);
  await sleep(600);
  await page.mouse.click(640, 400);
  await sleep(12000);
  const idle = await page.evaluate(() => (window.__game ? { ...window.__game } : null));
  if (idle && !idle.howto) errors.push("không có tutorial (window.__game.howto chưa = true)");
  if (idle && idle.state === "over") errors.push("thua trong 12 giây đầu dù chỉ chạm 2 lần — đầu game phải không thể thua");

  // Ảnh bìa: reload, vào gameplay rồi chụp
  await page.goto(`${base}/games/${slug}/index.html?autotest=1`, { waitUntil: "load" });
  await sleep(1200);
  await page.mouse.click(640, 400);
  await page.keyboard.press("Space");
  await sleep(2500);
  const shot = await page.screenshot({ type: "png" });
  if (shot.length < 9000) errors.push("màn hình gần như trống (ảnh chụp quá nhỏ)");
  fs.writeFileSync(path.join(GAMES, slug, "cover.png"), shot);
  fs.writeFileSync(path.join(DOCS, "games", slug, "cover.png"), shot);
  await ctx.close();

  // Mobile (cảm ứng)
  const mctx = await browser.newContext({ ...devices["iPhone 13"] });
  const mpage = await mctx.newPage();
  mpage.on("pageerror", (e) => errors.push(`mobile pageerror: ${e.message}`));
  await mpage.goto(`${base}/games/${slug}/index.html?autotest=1`, { waitUntil: "load" });
  await sleep(1000);
  for (let i = 0; i < 8; i++) { await mpage.touchscreen.tap(100 + i * 25, 400 + (i % 3) * 60); await sleep(150); }
  const ms = await mpage.evaluate(() => (window.__game ? { ...window.__game } : null));
  if (ms && ms.state === "title" && !ms.started && !(ms.score > 0)) errors.push("mobile: chạm không bắt đầu được game");
  await mctx.close();

  return { ok: errors.length === 0, errors: [...new Set(errors)].slice(0, 15), size };
}

let failed = 0;
for (const slug of slugs) {
  let r;
  try { r = await run(slug); } catch (e) { r = { ok: false, errors: [`crash: ${e.message}`] }; }
  console.log(`${r.ok ? "PASS" : "FAIL"} ${slug}${r.size ? ` (${(r.size / 1024).toFixed(0)} KB)` : ""}`);
  for (const e of r.errors) console.log(`  - ${e}`);
  if (!r.ok) failed++;
  if (mark) {
    const m = readMeta(slug) || {};
    if (r.ok) { m.verified = true; delete m.broken; delete m.errors; }
    else { m.broken = true; m.errors = r.errors; fs.rmSync(path.join(DOCS, "games", slug), { recursive: true, force: true }); }
    writeMeta(slug, m);
  }
}
await browser.close();
server.close();
process.exit(failed && !mark ? 1 : 0);
