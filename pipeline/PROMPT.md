# Daily Game Pipeline

Chạy tuần tự 5 bước. Không hỏi lại. Không commit, không sửa `docs/` (workflow tự làm).
Nếu thư mục `.claude/agents` tồn tại (Claude Code Game Studios), dùng Task tool gọi các agent phù hợp (creative director, game designer, gameplay programmer, QA) cho từng bước.

## 1. Trend
- Đọc `pipeline/history.json` để biết các game/cơ chế đã làm; KHÔNG lặp cơ chế cốt lõi trong 14 game gần nhất.
- WebSearch tối thiểu 6 truy vấn, ví dụ:
  - itch.io new and popular HTML5 games this week
  - CrazyGames trending games / Poki new games
  - viral mobile game mechanic TikTok this week
  - reddit r/WebGames top this week
  - Steam Next Fest / trending indie hypercasual mechanic
- Chọn 1 cơ chế đang lên, làm được trong 1 phiên. Chỉ lấy cảm hứng cơ chế; KHÔNG dùng tên, nhân vật, art, thương hiệu của game khác.

## 2. Ý tưởng
- `slug` = kebab-case tiếng Anh, duy nhất (kiểm tra `games/`).
- Ghi `games/<slug>/DESIGN.md`: pitch 1 câu, core loop, điều khiển, điều kiện thua/thắng, độ khó tăng dần, lý do theo trend + link nguồn.
- Phạm vi: phiên chơi 2–5 phút, 1 cơ chế chính + 1 twist.

## 3. Build (Godot 4.7, GDScript)
Tạo project tại `games/<slug>/` với `project.godot`. Bắt buộc:
- Không asset ngoài: vẽ bằng `Polygon2D`/`_draw()`/shader, màu palette thống nhất; particle bằng `CPUParticles2D`; âm thanh bằng `AudioStreamGenerator` hoặc bỏ qua.
- Viewport 1280x720, `stretch/mode="canvas_items"`, `stretch/aspect="expand"`.
- Renderer: `rendering/renderer/rendering_method="gl_compatibility"`.
- Màn hình: Title → Gameplay → Game Over (Restart). Có điểm, high score lưu `user://save.cfg`.
- Điều khiển chuột/bàn phím VÀ cảm ứng (`InputEventScreenTouch`/`ScreenDrag`).
- Juice: screen shake, tween, particle khi ghi điểm/chết.
- Copy `pipeline/export_presets.cfg` vào `games/<slug>/export_presets.cfg`.

## 4. Verify (lặp đến khi sạch)
```bash
cd games/<slug>
godot --headless --import 2>&1 | tee /tmp/import.log
godot --headless --quit-after 900 2>&1 | tee /tmp/run.log
grep -E "SCRIPT ERROR|Parse Error|ERROR:" /tmp/import.log /tmp/run.log && echo FAIL || echo PASS
mkdir -p /tmp/exp && godot --headless --export-release "Web" /tmp/exp/index.html && ls /tmp/exp/index.wasm
```
Sửa mọi lỗi. Tối đa 15 vòng; nếu vẫn lỗi → đơn giản hoá game rồi thử lại.
Thêm chế độ tự test: nếu có tham số `--autotest` (OS.get_cmdline_user_args) thì bot tự chơi 20 giây rồi `get_tree().quit()`; chạy `godot --headless -- --autotest` và đảm bảo không lỗi.

## 5. Metadata
- `games/<slug>/meta.json`:
```json
{"slug":"","title":"","tagline":"","description":"","genre":"","controls":"","date":"YYYY-MM-DD","trend_sources":["url"]}
```
- `games/<slug>/cover.svg`: 640x360, minh hoạ gameplay bằng hình khối, có tên game.
- Thêm `{"slug","title","mechanic","date"}` vào cuối `pipeline/history.json`.
