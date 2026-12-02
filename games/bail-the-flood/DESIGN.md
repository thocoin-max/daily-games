# Bail the Flood

**Pitch:** Một cơn bão đang làm ngập thung lũng — bạn chỉ có một chiếc cốc nhỏ, hãy
tát nước ra trước khi mặt nước dâng tràn.

## Core loop

1. Nước dâng liên tục (mưa). Bấm/chạm/phím Space để múc (tát) nước ra ngoài.
2. Mỗi lần múc = giảm mực nước, cộng điểm (số lít đã tát), bắn giọt nước.
3. Mảnh vụn (cành cây, lá) trôi nổi trên mặt nước — múc trúng mảnh vụn thì
   **kẹt** (choáng 0.7s, rung màn hình, mất combo, không tát được nước).
4. Tát liên tiếp nhanh để gầy **combo** (mỗi nhát tát mạnh hơn, tối đa x2).
5. Đủ lít thì **nâng cấp dụng cụ tự động**: Cốc → Xô → Thùng → Máy bơm
   (máy bơm còn tự tát nước thụ động).
6. Tát cạn hồ (0%) là **thắng**; nước tràn (100%) là **thua**.

## Điều khiển

- Chuột / cảm ứng: bấm/chạm vào đâu cũng múc nước tại vị trí đó (né mảnh vụn).
- Bàn phím: Space / Enter để múc; phím mũi tên hoặc WASD để di chuyển con trỏ;
  phím M để tắt/bật tiếng. Bấm, chạm hoặc Space để bắt đầu và chơi lại.

## Điều kiện thua / thắng

- **Thắng:** mực nước chạm 0% — "Lake Drained!".
- **Thua:** mực nước chạm 100% (tràn bờ) — "Flooded!".

## Độ khó tăng dần

- Tốc độ mưa tăng dần theo thời gian (từ ~40 L/s tăng tới ~100 L/s).
- Cứ ~22s có một **cơn mưa rào** (mưa x2.2 trong 5s, trời tối sầm) — cần tát gấp.
- Càng tát sâu, mảnh vụn xuất hiện dày hơn và trôi nhanh hơn.
- Dụng cụ to hơn giúp theo kịp mưa, nhưng nếu đứng yên mưa sẽ thắng.

## Hook giữ chân (combo, kỷ lục, unlock)

- **Combo:** tát liên tiếp không kẹt để nhân tới x2 lượng nước mỗi nhát.
- **Kỷ lục:** lưu số lít tát được nhiều nhất vào `localStorage`.
- **Unlock:** cột mốc nâng cấp Cốc → Xô → Thùng → Máy bơm, mỗi lần lên đời có
  flash + âm thanh "fanfare".

## Lý do theo trend

- Tuần này (2026-12-02) itch.io top-sellers/featured nổi lên cụm game cơ chế
  "công cụ tí hon vs. khối lượng khổng lồ": *Drain the Lake with a Spoon*,
  *Move the Mountain with a Spoon*, *Of The World* ("one teaspoon, move it").
  Vòng lặp "múc từng chút một → thấy tiến trình → nâng cấp" rất cuốn, chơi được
  ngay không cần hướng dẫn.
- Nguồn: `pipeline/trends.json` (dữ liệu itch.io tuần này) ·
  https://kbin.earth/m/freegames@feddit.uk/t/3334746/Itch-Three-vaguely-cleaning-themed-games

Chỉ lấy cảm hứng **cơ chế** tát-nước-tí-hon; toàn bộ hình ảnh, tên và nhân vật
tự vẽ bằng Canvas 2D + WebAudio tổng hợp, không dùng tài nguyên ngoài.
