# Rooftop Deadeye

**Pitch:** Bạn là xạ thủ bắn tỉa trên nóc nhà lúc hoàng hôn — quét quảng trường bên
dưới, tìm đúng **robot đỏ cầm cặp** giữa đám robot dân thường, ngắm qua ống ngắm,
nín thở rồi bắn. Bắn nhầm dân thường là thua.

## Core loop

1. Ngắm (kéo / chuột / WASD), tìm mục tiêu = robot ĐỎ cầm cặp + lõi phát sáng.
2. Giữ ngắm (chuột phải / nút 🔭) để zoom FOV 60→12, khung ống ngắm tròn + vạch mil.
3. Tay rung nhẹ (sway); giữ Nín thở (💨 / Shift) 3 giây để ổn định.
4. Bắn (chạm / click / Space): đạn bay theo thời gian, gió (mũi tên + km/h) và đạn
   rơi ở các màn sau; hiển thị khoảng cách mục tiêu (mét).
5. Trúng mục tiêu → tia lửa điện + văng mảnh + đổ ragdoll; phát cuối có slow-motion
   bám theo đạn (chạm để bỏ qua).
6. Hạ hết mục tiêu → qua màn, xếp hạng sao (chính xác, headshot, hoàn hảo).

## Điều khiển

- **Ngắm:** kéo 1 ngón / di chuột / WASD / phím mũi tên (độ nhạy giảm khi zoom).
- **Bắn:** chạm / click / Space. **Zoom:** giữ chuột phải hoặc nút 🔭. **Nín thở:**
  giữ Shift hoặc nút 💨 (3 giây để ổn định). Bắt đầu & chơi lại: chạm/Space/Enter. M tắt tiếng.

## Điều kiện thua / thắng

- **Thua:** bắn nhầm robot dân thường, hoặc hết đạn khi vẫn còn mục tiêu.
- **Thắng (endless):** qua càng nhiều màn càng tốt — mỗi màn 1–3 mục tiêu, đạn giới
  hạn; đua kỷ lục điểm.

## Độ khó tăng dần

- **Màn 1 = hướng dẫn:** 1 mục tiêu đứng yên, gần (200 m), không gió, không đạn rơi,
  không dân thường, không thể thua (20 giây đầu an toàn).
- Màn 2: mục tiêu di chuyển chậm + dân thường, đạn rơi bật, đạn giới hạn.
- Màn 3+: gió (mũi tên + km/h), dân thường cầm cặp "mồi nhử", nhiều mục tiêu hơn,
  gió mạnh dần.

## Hook giữ chân

- **Kỷ lục** điểm lưu `localStorage`; **xếp hạng sao** mỗi màn (chính xác + headshot).
- **Headshot:** bắn trúng "lõi" phát sáng = 250 điểm + hạ gục ngay.
- **Slow-motion** phát cuối mỗi màn tạo khoảnh khắc "đã mắt".

## Lý do theo trend

- Ngày 2026-12-03 `pipeline/trends.json` chọn `genre_today.key = "sniper"`
  (Bắn tỉa). Chọn subtype "Bắn tỉa thành phố: tìm mục tiêu robot theo mô tả giữa
  đám đông dân thường". Tuân thủ đủ 7 rules: mục tiêu robot (không máu/người thật),
  ống ngắm zoom + sway + nín thở, đạn bay + gió/đạn rơi + khoảng cách mét, slow-motion
  phát cuối, mobile nút 🔭🎯💨, đạn giới hạn + sao + headshot, màn 1 hướng dẫn.
- Nguồn: itch.io top-sellers/free html5 tuần này (dữ liệu trong `trends.json`).

Chỉ lấy cảm hứng **cơ chế** bắn tỉa; toàn bộ hình ảnh tự dựng bằng Three.js low-poly
+ WebAudio tổng hợp, không dùng tài nguyên ngoài.
