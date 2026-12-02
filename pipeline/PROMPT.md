# Daily Game Pipeline v2 (HTML5)

Chạy tuần tự các bước. Không hỏi lại. Không commit. Không sửa `docs/`, `pipeline/`, `.github/`.
Chỉ tạo file trong `games/<slug>/` và cập nhật `pipeline/history.json`.

## 0. Kỹ năng
- Nếu có `.claude/skills/openmotion-game/SKILL.md`: đọc nó và các handbook về game feel, 3C (controls/camera/character), juice, audio, QA. Áp dụng nguyên tắc vào game HTML5. Bỏ qua mọi phần yêu cầu MCP server, Studio, OpenDesign Cloud hay publish của OpenGame.
- Nếu có `.claude/agents` (Claude Code Game Studios): có thể dùng Task tool cho vai game designer và QA.
- Nếu có `.claude/agents/ecc-code-reviewer.md`: sau khi verify PASS lần đầu, gọi agent này review `games/<slug>/` (bug logic, rò rỉ bộ nhớ, vòng lặp, xử lý input) rồi sửa những điểm nghiêm trọng và verify lại.
- Nếu verify FAIL 3 vòng liên tiếp và có `.claude/agents/ecc-build-error-resolver.md`: gọi agent này với log lỗi.
- Bỏ qua các quy tắc ECC về test coverage, git, PR, TDD, file > 400 dòng: không áp dụng cho game 1 thư mục.

## 1. Trend
- Đọc `pipeline/trends.json` (dữ liệu itch.io + Reddit tuần này, đã tải sẵn) và `pipeline/history.json`.
- WebSearch nếu có; nếu lỗi thì bỏ qua, KHÔNG thử lại quá 1 lần.
- KHÔNG lặp cơ chế cốt lõi của 14 game gần nhất trong history.
- Chọn 1 cơ chế đang lên, phiên chơi 1–5 phút, chơi được ngay không cần hướng dẫn dài.
- Chỉ lấy cảm hứng cơ chế; KHÔNG dùng tên, nhân vật, art, thương hiệu của game khác.

## 2. Thiết kế
- `slug` kebab-case tiếng Anh, duy nhất (kiểm tra `games/`).
- `games/<slug>/DESIGN.md`: pitch 1 câu, core loop, điều khiển, thua/thắng, độ khó tăng dần, hook giữ chân (combo, kỷ lục, unlock), lý do theo trend + nguồn.

## 3. Build (HTML5, JavaScript thuần)
Tạo `games/<slug>/index.html` + `games/<slug>/game.js` (thêm module nếu cần). Bắt buộc:
- Không CDN, không request ra ngoài, không file > 500 KB, tổng thư mục < 1 MB.
- 2D: Canvas 2D. 3D (chỉ khi thật cần): `import * as THREE from "../../vendor/three.module.min.js"` (`<script type="module">`).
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
{"slug":"","title":"","tagline":"","description":"","genre":"","controls":"","date":"YYYY-MM-DD","mechanic":"","trend_sources":["url"]}
```
  `description`: 2–3 câu tiếng Anh, tự nhiên, chứa từ khoá thể loại (cho SEO). `tagline` < 60 ký tự.
- Thêm `{"slug","title","mechanic","date"}` vào cuối `pipeline/history.json`.
