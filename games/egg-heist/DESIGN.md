# Egg Heist

**Pitch:** Bạn là một chú cáo trộm trứng — lẻn tới tổ canh gác, chộp trứng rồi
chạy về giỏ trước khi con chim gác (và đèn rọi của nó) tóm được bạn.

## Core loop

1. Từ giỏ (base) ở đáy màn hình, di chuyển lên tổ trứng ở trên.
2. Chạm vào một quả trứng để nhặt (tự động, 1 quả/lần).
3. Mang trứng về giỏ để ghi điểm; mỗi lần giao trứng là +1 level.
4. Né đèn rọi của chim gác: đứng yên trong vùng sáng thì an toàn, **di chuyển
   trong vùng sáng sẽ làm đầy thanh cảnh báo** → chim gác lao xuống truy đuổi.
5. Bị bắt → mất 1 mạng, rơi trứng. Hết 3 mạng → Game Over.

## Điều khiển

- Bàn phím: WASD / phím mũi tên để di chuyển.
- Chuột / cảm ứng: nhấn-giữ (hoặc kéo) để di chuyển về phía con trỏ; nhả tay
  để đứng yên (ẩn nấp).
- SPACE / Enter / nhấn chuột để bắt đầu và chơi lại.

## Điều kiện thua / thắng

- **Thua:** bị chim gác bắt 3 lần (3 mạng).
- **Thắng:** không có màn thắng cố định — đây là arcade ghi điểm; mục tiêu là
  đạt điểm cao nhất (high score lưu vào `user://save.cfg`).

## Độ khó tăng dần (theo level = số trứng đã giao)

- Đèn rọi quét nhanh hơn; thanh cảnh báo đầy nhanh hơn.
- Chim gác truy đuổi nhanh hơn.
- Từ level 5 xuất hiện chim gác thứ hai, level 9 thêm con thứ ba (nhiều vùng
  sáng hơn).
- Trứng hiếm xuất hiện nhiều hơn — nhưng trứng hiếm nặng hơn, làm bạn chậm lại.

## Twist (điểm khác biệt)

**Trứng hiếm = nặng = chậm.** Trứng thường (1đ, nhẹ), trứng vàng (3đ), trứng
cầu vồng (6đ), trứng pha lê (10đ). Trứng càng hiếm càng nặng, giảm tốc chạy —
thoát khỏi truy đuổi với quả trứng pha lê là một canh bạc thực sự. Kết hợp với
cơ chế ẩn nấp "đứng yên trong đèn rọi", game biến hành động trộm-trốn thành
quyết định rủi ro/phần thưởng.

## Lý do theo trend

- "Steal Eggs" đang là game tăng trưởng nhanh nhất trên CrazyGames tuần này
  (+13.9K votes) với vòng lặp "trộm trứng → chạy trốn lính gác → nở pet →
  nâng cấp"; StatKraken cũng ghi nhận "The Egg Stealing Master" (+2.85M lượt
  chơi) và "Steal Eggs" trong top trending.
- Nguồn: https://www.statkraken.com/rankings · https://www.crazygames.com/game/steal-a-eggs

Chỉ lấy cảm hứng **cơ chế** trộm-trốn; toàn bộ hình ảnh, tên và nhân vật đều
tự vẽ bằng Polygon2D/_draw(), không dùng tài nguyên ngoài.
