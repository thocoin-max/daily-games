# Daily Game Pipeline v2 (HTML5)

Chạy tuần tự các bước. Không hỏi lại. Không commit. Không sửa `docs/`, `pipeline/`, `.github/`.
Chỉ tạo file trong `games/<slug>/` và cập nhật `pipeline/history.json`.

## 0. Kỹ năng
- Nếu có `.claude/skills/openmotion-game/SKILL.md`: đọc nó và các handbook về game feel, 3C (controls/camera/character), juice, audio, QA. Áp dụng nguyên tắc vào game HTML5. Bỏ qua mọi phần yêu cầu MCP server, Studio, OpenDesign Cloud hay publish của OpenGame.
- Nếu có `.claude/agents` (Claude Code Game Studios): có thể dùng Task tool cho vai game designer và QA.
- Nếu có `.claude/agents/ecc-code-reviewer.md`: sau khi verify PASS lần đầu, gọi agent này review `games/<slug>/` (bug logic, rò rỉ bộ nhớ, vòng lặp, xử lý input) rồi sửa những điểm nghiêm trọng và verify lại.
- Nếu verify FAIL 3 vòng liên tiếp và có `.claude/agents/ecc-build-error-resolver.md`: gọi agent này với log lỗi.
- Bỏ qua các quy tắc ECC về test coverage, git, PR, TDD, file > 400 dòng: không áp dụng cho game 1 thư mục.

## 1. Thể loại + Trend
- Đọc `pipeline/trends.json` → `genre_today`.
  - Nếu `key` là `shooter` / `racing` / `rpg`: game BẮT BUỘC thuộc thể loại đó. Chọn 1 mục trong `subtype_options` (ưu tiên mục hợp với trend tuần này), tuân thủ MỌI dòng trong `rules`. Được thêm 1 twist sáng tạo.
  - Nếu `key` là `trend`: tự chọn theo dữ liệu trend như dưới.
  - Phạm vi phải làm xong trong 1 lần: 1 màn chơi lõi thật hay > nhiều tính năng dở dang.
- Đọc dữ liệu itch.io + Reddit trong `trends.json` và `pipeline/history.json`.
- WebSearch nếu có; nếu lỗi thì bỏ qua, KHÔNG thử lại quá 1 lần.
- KHÔNG lặp cơ chế cốt lõi của 14 game gần nhất trong history.
- Chọn 1 cơ chế đang lên, phiên chơi 1–5 phút, chơi được ngay không cần hướng dẫn dài.
- Chỉ lấy cảm hứng cơ chế; KHÔNG dùng tên, nhân vật, art, thương hiệu của game khác.

## 2. Thiết kế
- `slug` kebab-case tiếng Anh, duy nhất (kiểm tra `games/`).
- `games/<slug>/DESIGN.md`: pitch 1 câu, core loop, điều khiển, thua/thắng, độ khó tăng dần, hook giữ chân (combo, kỷ lục, unlock), lý do theo trend + nguồn.

## 2b. DỄ HIỂU LÀ ƯU TIÊN SỐ 1 (người chơi phải hiểu trong 5 giây, không đọc chữ)
- Chỉ 1 thao tác cốt lõi (chạm/giữ/kéo/vuốt). Tối đa 2 luật lúc bắt đầu; luật mới chỉ xuất hiện sau 30 giây, từng cái một, mỗi cái có gợi ý riêng.
- Tutorial tương tác 10–20 giây đầu: bàn tay/mũi tên nhấp nháy chỉ ĐÚNG chỗ cần chạm, chữ to (≥ 5% chiều cao màn hình), game chờ người chơi làm đúng 1 lần rồi mới chạy thật. Lưu `localStorage` để lần sau bỏ qua (nút "Skip").
- 20 giây đầu KHÔNG THỂ THUA (độ khó gần 0), rồi tăng dần.
- Mục tiêu luôn hiện trên màn hình bằng hình (thanh tiến trình, mũi tên, icon), không chỉ bằng chữ.
- Khi thua: hiện 1 dòng lý do + 1 mẹo cụ thể ("Né cành cây màu nâu!").
- Song ngữ: `const vi = (navigator.language||"").startsWith("vi")`; mọi chữ trong game có bản tiếng Việt và tiếng Anh.
- Chữ to, tương phản cao, nút/vùng chạm ≥ 64px.
- Đặt `window.__game.howto = true` khi tutorial đã hiển thị.

## 3. Build (HTML5, JavaScript thuần)
Tạo `games/<slug>/index.html` + `games/<slug>/game.js` (thêm module nếu cần). Bắt buộc:
- Không CDN, không request ra ngoài, không file > 500 KB, tổng thư mục < 1 MB.
- MỌI GAME ĐỀU LÀ 3D bằng Three.js: `import * as THREE from "../../vendor/three.module.min.js"` trong `<script type="module">`. Không dùng Canvas 2D cho gameplay (chỉ được dùng HTML/CSS hoặc canvas 2D cho HUD/minimap).
  - Kiểu nào trong `subtype_options` mô tả 2D thì làm phiên bản 3D: camera nghiêng 3/4, top-down 3D, hoặc góc nhìn sau lưng/thứ nhất.
  - Phong cách low-poly flat-shaded: hình khối Three.js (Box/Cylinder/Cone/Icosahedron/Torus), `MeshStandardMaterial` hoặc `MeshLambertMaterial` với `flatShading: true`, bảng màu 5–6 màu hài hoà, sương mù (`scene.fog`) che xa, gradient trời.
  - Ánh sáng: 1 `HemisphereLight` + 1 `DirectionalLight`; bóng đổ chỉ cho nhân vật chính (shadow map 1024) hoặc bóng giả bằng đĩa tối dưới vật thể.
  - Hiệu năng cho điện thoại: `renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))`, `antialias` chỉ khi pixelRatio < 2, dùng `InstancedMesh` cho vật thể lặp (cây, toà nhà, đạn, quái), tái dùng geometry/material, < 150 draw call, giữ 60 FPS.
  - Hiệu ứng: particle bằng `Points` hoặc InstancedMesh nhỏ, camera shake, tween camera, hit-flash bằng `emissive`.
  - Xử lý `resize` (cập nhật camera.aspect + renderer.setSize) và `webglcontextlost`.
- Art bằng code (hình khối, gradient, particle); âm thanh bằng WebAudio tổng hợp, chỉ khởi tạo sau thao tác đầu tiên.
- Canvas full khung, responsive theo `resize`, nhân `devicePixelRatio` (tối đa 2), không cuộn trang, `touch-action:none`.
- Màn hình: Title → Playing → Game over (hiện điểm, kỷ lục, nút/Space/chạm để chơi lại).
- Điều khiển: bàn phím + chuột + cảm ứng (pointer events). Bắt đầu game bằng click, chạm, Space hoặc Enter.
- Kỷ lục lưu `localStorage` trong try/catch.
- Tạm dừng khi `document.hidden`.
- Juice: screen shake, tween, particle, flash khi ghi điểm/thua; độ khó tăng dần.
- BẮT BUỘC cho hệ thống:
  - Luôn cập nhật `window.__game = { state: "title"|"playing"|"over", score: <number>, started: <bool> }`.
  - Khi bắt đầu: `parent.postMessage({ type: "start" }, "*")`.
  - Khi thua: `parent.postMessage({ type: "gameover", score }, "*")`.
  - Nếu URL có `?autotest=1`: không lỗi khi không có âm thanh; game vẫn chạy bình thường.

## 4. Verify (lặp đến khi PASS, tối đa 12 vòng)
```bash
node pipeline/verify.mjs <slug>
```
Script mở game bằng Chromium thật (desktop + mobile), click/bấm phím, bắt mọi lỗi console, kiểm tra `window.__game`, chụp `cover.png`. Sửa mọi lỗi nó báo. Vẫn FAIL sau 12 vòng → đơn giản hoá game và thử lại.

## 5. Metadata
- `games/<slug>/meta.json`:
```json
{"slug":"","title":"","tagline":"","description":"","genre":"","controls":"","date":"YYYY-MM-DD","mechanic":"","trend_sources":["url"],
 "howto_en":["👆 Tap ...","🎯 Goal: ...","⚠️ Avoid ..."],"howto_vi":["👆 Chạm ...","🎯 Mục tiêu: ...","⚠️ Tránh ..."]}
```
  `howto_en`/`howto_vi`: đúng 3 dòng, mỗi dòng ≤ 50 ký tự, bắt đầu bằng emoji.
  `description`: 2–3 câu tiếng Anh, tự nhiên, chứa từ khoá thể loại (cho SEO). `tagline` < 60 ký tự.
- Thêm `{"slug","title","mechanic","genre","subtype","date"}` vào cuối `pipeline/history.json` (`subtype` = nguyên văn mục đã chọn trong `subtype_options`, `genre` = `genre_today.key`).
- `meta.json` cũng có `"genre"` = tên thể loại tiếng Anh (Shooter / Racing / RPG / ...).
