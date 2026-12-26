# Thiết kế: Nhập về gộp (Consolidated Inbound) cho phiếu gia công

- **Ngày:** 2026-12-26
- **Module:** outsourcing (phiếu gia công)
- **Phạm vi loại phiếu:** chỉ `PLATING` (Xi mạ - Sơn). Loại `PACKAGING` không có nhập về.
- **Trạng thái:** đã duyệt thiết kế, chờ review spec trước khi lập kế hoạch triển khai.

## 1. Vấn đề

Nhập về (phiếu về) hiện khóa chặt vào **từng phiếu đi**:

- `outsourcing_returns.ticket_item_id` trỏ tới **1 dòng hàng của đúng 1 phiếu đi**; không có cơ chế gộp.
- Tab "Phiếu về" bắt **search đúng mã phiếu**, mỗi lần chỉ mở **1 phiếu**.
- Phiếu Đóng gói (`DG-...`) là thực thể đứng riêng, không liên kết phiếu về / phiếu đi.

Hệ quả: khi nhiều lô của cùng một đơn về chung một ngày, kho phải tìm từng mã phiếu, nhập về riêng lẻ, rồi tạo nhiều phiếu đóng gói → **dư thao tác + mất thời gian tìm kiếm**.

### Ví dụ minh họa

- Đơn **ĐH-100**, mã hàng **SP-A**, cần **1000** cái, cùng gửi **NCC1** đi xi mạ.
- 01/12: xuất `PRO-NCC1-01122026-001` — **600** cái.
- 02/12: xuất `PRO-NCC1-02122026-001` — **400** cái.
- 05/12: cả 2 lô cùng về (600 + 400 = 1000).

**Hiện tại:** mở "Phiếu về" → gõ mã phiếu 1 → nhập 600 → gõ mã phiếu 2 → nhập 400 → tạo/đóng gói 2 lần.

**Mong muốn:** 1 màn, lọc theo NCC1 (hoặc theo đơn ĐH-100) → thấy sẵn 2 dòng còn tồn (600 + 400) → điền = còn lại cả 2 → Lưu nhập về (1 lần) → In 1 phiếu nhập về gộp → Tạo 1 phiếu đóng gói 1000.

## 2. Mục tiêu / Ngoài phạm vi

**Mục tiêu**

1. Nhập về nhiều lô (nhiều phiếu đi) trong **một màn, một lần lưu**.
2. Lọc linh hoạt: NCC, khoảng ngày xuất, đơn hàng, mã hàng, text search.
3. In **một phiếu nhập về gộp** cho các lô vừa nhận.
4. Tạo **một phiếu đóng gói** từ SL đã về (điền sẵn, kho xác nhận).

**Ngoài phạm vi (YAGNI)**

- Không đổi database schema; không thêm loại phiếu `INBOUND` mới (đó là Hướng B, đã loại).
- Không tự tạo phiếu đóng gói ngầm — chỉ điền sẵn để kho xác nhận.
- Không áp dụng cho loại `PACKAGING`.

## 3. Nguyên tắc dữ liệu

- **Không đổi schema.** Mỗi dòng nhập về vẫn insert vào `outsourcing_returns` với `ticket_item_id` trỏ đúng dòng hàng gốc của phiếu đi → **giữ nguyên truy vết** từng lô về thuộc phiếu đi nào.
- Việc "gộp" chỉ là **gộp ở tầng thao tác/giao diện**, không gộp ở tầng lưu trữ.
- "Còn lại" (remaining) tính theo phần chính: `remaining = quantity_out - SUM(outsourcing_returns.quantity_returned)` cho mỗi `ticket_item`.
- Phụ kiện / hàng lỗi (`accessory_quantity_returned`) nhập tự do, không ràng buộc theo remaining (nhất quán với thay đổi "thả ga" đã làm trước đó).

## 4. Backend

### 4.1 Endpoint danh sách tồn (mới)

`GET /outsourcing/pending-returns`

Tham số (tất cả optional, kết hợp AND):

| Param | Ý nghĩa |
|-------|---------|
| `supplier_id` | lọc theo nhà cung cấp |
| `date_from`, `date_to` | lọc theo `dispatch_date` của phiếu đi |
| `order_id` | lọc theo đơn hàng |
| `product_id` | lọc theo mã hàng |
| `search` | text: mã phiếu / tên đơn / tên mã hàng |

Điều kiện: `type = 'PLATING'`, `deleted_at IS NULL`, và `remaining > 0`.

Mỗi dòng trả về:

```
{
  ticket_item_id, ticket_id, ticket_code, dispatch_date,
  supplier_id, supplier_name,
  order_id, order_code, order_name,
  product_id, product_name, processing_type,
  quantity_out, total_returned, remaining
}
```

SQL: JOIN `outsourcing_tickets` + `outsourcing_ticket_items`, LEFT JOIN tổng hợp `outsourcing_returns` (SUM theo `ticket_item_id`), lọc `remaining > 0`. Sắp xếp theo đơn hàng + mã hàng + ngày xuất để dễ gộp mắt thường.

### 4.2 Endpoint lưu hàng loạt (mới)

`POST /outsourcing/returns/batch`

Payload:

```json
{
  "returned_at": "2026-12-05",
  "lines": [
    {
      "ticket_item_id": 123,
      "quantity_returned": 600,
      "accessory_quantity_returned": 0,
      "gross_weight": null,
      "pallet_weight": null,
      "net_weight": null,
      "missing_weight": null,
      "notes": null
    }
  ]
}
```

Xử lý trong **một transaction**:

1. Validate: `lines` không rỗng; mỗi dòng có `ticket_item_id` hợp lệ và có ít nhất một trong `quantity_returned` / `accessory_quantity_returned` > 0.
2. Insert từng dòng vào `outsourcing_returns` (tái dùng logic của `addReturnEntry`).
3. Cập nhật lại `status` cho từng `ticket` bị ảnh hưởng (PENDING / PARTIAL / COMPLETED) theo quy tắc hiện có.
4. Nếu bất kỳ dòng nào lỗi → rollback toàn bộ, trả lỗi rõ ràng (dòng nào, lý do).

Trả về: danh sách dòng đã tạo + tóm tắt theo đơn + mã hàng (phục vụ in phiếu gộp và điền sẵn đóng gói).

### 4.3 Routes

Thêm vào `outsourcing.routes.js`, cùng nhóm quyền hiện có:

- `GET /pending-returns` → `getPendingReturns` (quyền: `outsourcing:read`)
- `POST /returns/batch` → `addReturnBatch` (quyền: `outsourcing:create`)

> Lưu ý thứ tự khai báo: đặt `/pending-returns` và `/returns/batch` **trước** route động `/:ticket_code` để không bị nuốt route.

## 5. Frontend

### 5.1 Tab "Phiếu về" → bảng worklist

- **Thanh lọc** phía trên: NCC (dropdown) · khoảng ngày (from/to) · đơn hàng · mã hàng · ô search. Nút "Lọc" / tự lọc khi đổi giá trị.
- **Bảng** gộp nhiều phiếu, mỗi dòng là một `ticket_item` còn tồn:

  | Phiếu đi | Ngày | NCC | Đơn | Mã hàng | Loại GC | Đã xuất | Đã về | Còn lại | SL về | PK/lỗi | KG… |

- **Tiện ích:**
  - Nút "Điền = còn lại" cho từng dòng.
  - Nút "Chọn tất cả còn lại" (điền toàn bộ dòng đang hiển thị = còn lại).
  - Ô "Ngày về" chung, mặc định hôm nay.
- **Một nút "Lưu nhập về"** → gọi `POST /outsourcing/returns/batch`.
- Ô search gộp luôn chức năng "tìm theo mã phiếu" cũ (không cần màn search riêng).

### 5.2 Sau khi lưu

- Thông báo thành công + tóm tắt (số dòng, tổng SL về).
- Nút **"In phiếu nhập về gộp"**: 1 phiếu liệt kê các dòng vừa nhận, mỗi dòng ghi rõ **mã PRO nguồn**, nhóm theo đơn + mã hàng, có tổng.
- Nút **"Tạo phiếu đóng gói"**: mở form Đóng gói hiện có, **điền sẵn** các dòng = SL đã về gộp theo (đơn + mã hàng). Kho bổ sung quy cách / số kiện / KL rồi lưu → **1 phiếu `DG`**.

## 6. Xử lý lỗi

- Batch lưu theo transaction; lỗi một dòng → rollback tất cả, hiển thị dòng lỗi + lý do.
- `pending-returns` trả mảng rỗng khi không có dòng tồn (UI hiện trạng thái "Không có lô nào chờ về").
- Validate tham số ngày (`date_from <= date_to`) ở cả FE và BE.
- Nhập SL về > còn lại: **không chặn cứng** (nhất quán "thả ga"), chỉ cảnh báo mềm (tô đỏ + ghi "vượt còn lại").

## 7. Kiểm thử

- **Unit (BE):** build WHERE của `pending-returns` theo từng tổ hợp filter; tính `remaining`; batch insert + recalc status; rollback khi một dòng lỗi.
- **Integration (BE):** 2 phiếu đi cùng đơn/mã hàng → `pending-returns` trả 2 dòng → batch nhập về → cả 2 dòng ghi nhận đúng `ticket_item_id`, status mỗi phiếu cập nhật đúng.
- **FE:** lọc, điền = còn lại, lưu batch gọi đúng payload; nút tạo đóng gói điền sẵn đúng SL gộp.
- **E2E (luồng ví dụ ĐH-100):** xuất 2 phiếu → lọc theo đơn → điền = còn lại → lưu 1 lần → in 1 phiếu gộp → tạo 1 phiếu đóng gói 1000.

## 8. Rủi ro & giảm thiểu

| Rủi ro | Giảm thiểu |
|--------|-----------|
| Route `/pending-returns` bị `/:ticket_code` nuốt | Khai báo route tĩnh trước route động |
| Batch ghi một phần rồi lỗi | Transaction, rollback toàn bộ |
| Hiệu năng `pending-returns` khi dữ liệu lớn | Lọc bắt buộc theo ít nhất 1 tiêu chí hoặc phân trang; index sẵn có trên FK |
| Nhầm lẫn giữa màn cũ và mới | Thay thế hẳn màn search-1-mã bằng worklist; giữ search trong thanh lọc |

## 9. Không làm (được cân nhắc & loại)

- **Hướng B** (loại phiếu `INBOUND` gộp, có mã riêng): phải đổi schema + migration, rủi ro cao hơn, chưa cần.
- **Hướng C** (chỉ gộp ở khâu đóng gói): không chữa được nỗi đau tìm kiếm + nhập về rời rạc.
- Tự sinh phiếu đóng gói ngầm: dễ tạo phiếu thiếu dữ liệu quy cách.

## 10. Cập nhật UX vòng 2 (2026-12-26)

Phản hồi sau khi dùng thực tế tab "Nhập về gộp": thanh lưu lệch hàng, field phụ bị giấu khó dùng, thanh lưu không thấy chi tiết sắp lưu. Chỉ sửa UI/behavior trong component `InboundWorklist` (`OutsourcingPage.jsx` ~1778–2078). **Không đổi backend, không đổi data model** — field vẫn ghi vào `drafts[ticket_item_id]`.

### 10.1 Bảng worklist (gọn)
Cột: Phiếu đi · Ngày · NCC · Đơn · Mã hàng · Loại · Đã xuất · Đã về · Còn lại · SL về (input) · PK/lỗi (input) · nút ✎ Chi tiết. Bỏ hàng bung inline + state `expanded`. Dòng có draft → nền indigo nhạt. Nút ✎ có chấm báo nếu dòng đã có KG/ghi chú.

### 10.2 Drawer chi tiết (Sheet side=right)
State mới `detailId` (ticket_item_id đang mở; null = đóng). Header: mã phiếu · mã hàng, phụ đề đơn + NCC, chip "Còn lại: N". Grid căn thẳng: SL về (+ "= còn lại"), PK/lỗi, Gross, Pallet, Net (readonly tự tính), KG thiếu/thừa, Ghi chú (Textarea). Cảnh báo đỏ nếu SL về > còn lại. Ghi thẳng vào `drafts`; đóng = "Xong". Không prev/next (YAGNI).

### 10.3 Thanh công cụ (trên bảng)
1 hàng, mọi control `h-10`, `items-center`: Ngày về · "Điền tất cả = còn lại" · "Bỏ nhập" (chỉ khi có draft) · phải: "X dòng còn tồn". Hết lệch baseline.

### 10.4 Thanh lưu dính đáy (sticky, chỉ hiện khi selectedLines ≥ 1)
Review list từng dòng `mã phiếu · mã hàng · về N · pk M [✕]` (✕ xóa draft dòng đó, cuộn nếu nhiều). Dòng tổng `N dòng · M phiếu · Σ về · Σ PK/lỗi · Σ KG`. Nút "Lưu nhập về" + echo Ngày về. Ẩn khi chưa nhập. Banner sau lưu giữ nguyên.

### 10.5 Ngoài phạm vi (parked)
Lỗi thẻ tổng "Còn lại/Tiến độ" ở màn tra cứu theo mã phiếu (netting chéo mã hàng, `OutsourcingPage.jsx:1235,1556`) — xử lý riêng sau.
