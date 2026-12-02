# Neon Vacuum

**Pitch:** Bạn là một drone neon — chỉ cần di chuyển, drone tự bắn; nhặt đá năng
lượng để lên cấp và kích hoạt **Bùng Nổ Hút** hút sạch cả màn hình trước khi bầy
quái nhấn chìm bạn.

## Core loop

1. Di chuyển để né bầy quái và hứng đá (floating joystick / WASD / chuột).
2. Drone **tự bắn** kẻ địch gần nhất (không cần nút bắn).
3. Giết quái → rơi **đá năng lượng** → nhặt đá = điểm + XP + nạp vòng hút.
4. Đủ XP → **lên cấp** → chọn 1 trong 3 nâng cấp (icon + mô tả song ngữ).
5. Vòng hút đầy → **MAGNET BURST**: hút mọi viên đá trên màn, x2 tốc bắn 3 giây,
   hất văng quái xung quanh.
6. Sống sót qua các đợt; mỗi 5 đợt có **boss** (thanh máu). Chết = hết máu.

## Điều khiển

- **Cảm ứng:** chạm đâu, joystick ảo hiện ngay đó (bán kính 60px); kéo để di chuyển.
- **Bàn phím:** WASD / phím mũi tên di chuyển; Space/Enter bắt đầu & chơi lại; M tắt tiếng.
- **Chuột:** di chuyển theo con trỏ (kéo = joystick). Bấm/chạm/Space/Enter để bắt đầu.
- 1/2/3 (hoặc chạm thẻ) để chọn nâng cấp khi lên cấp.

## Điều kiện thua / thắng

- **Thua:** HP về 0 — "BỊ ÁP ĐẢO!" (hiện 1 dòng lý do + 1 mẹo cụ thể).
- **Thắng:** thể loại survival không có điểm dừng — mục tiêu là sống lâu nhất,
  hạ boss mỗi 5 đợt và lập kỷ lục điểm.

## Độ khó tăng dần

- **20 giây đầu không thể chết** (khiên chắn) — chỉ quái trinh sát chậm, không gây
  sát thương — rồi sát thương mới bật.
- Mỗi đợt nhiều quái hơn, spawn nhanh hơn; từ đợt 2 xuất hiện **runner** (nhanh),
  từ đợt 4 có **tank** (trâu).
- HP & tốc độ quái tăng dần theo thời gian; boss mỗi 5 đợt.

## Hook giữ chân (combo, kỷ lục, unlock)

- **Kỷ lục:** điểm cao nhất lưu `localStorage`.
- **Unlock/progression:** 8 loại nâng cấp xếp chồng (sát thương, tốc bắn, đa đạn,
  xuyên, nam châm, máu, tốc chạy, vòng hút nhanh hơn) — mỗi run build khác nhau.
- **Magnet Burst:** vòng hút đầy tạo khoảnh khắc "sướng" hút sạch đá + x2 tốc bắn.

## Lý do theo trend

- Tuần này (2026-12-02) itch.io **featured** có *Vampire Survivors*, *Shogun
  Showdown* (Shooter), *Birds With Guns* — trào lưu **bullet-heaven / auto-shooter**
  đang lên. Cơ chế "chỉ di chuyển, tự bắn, nhặt XP, chọn nâng cấp" chơi được ngay
  trong 5 giây, đúng trend.
- Nguồn: `pipeline/trends.json` (dữ liệu itch.io featured/top-sellers tuần này).

Chỉ lấy cảm hứng **cơ chế** bullet-heaven; toàn bộ hình ảnh, tên và nhân vật tự vẽ
bằng Canvas 2D + WebAudio tổng hợp, không dùng tài nguyên ngoài.
