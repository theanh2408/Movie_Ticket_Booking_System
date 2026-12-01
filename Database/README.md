# Vibe Cinema – Database Migration Guide (SQL Server / Database-First)

Thư mục `Database/` quản lý toàn bộ vòng đời và lịch sử thay đổi schema của SQL Server cho hệ thống **Vibe Cinema** theo mô hình **Database-first + SQL Migration Scripts** (tương thích đồng thời với **EF Core 10** và **ADO.NET**).

---

## 1. Cấu trúc thư mục

```text
Database/
├── README.md                                  # Tài liệu hướng dẫn sử dụng & quy ước
├── migrate.ps1                                # Công cụ chạy migration (PowerShell, transactional)
└── Migrations/
    ├── 000_baseline_schema.sql                # Schema nền gồm 22 bảng, PK, UQ, CK, FK, Index
    ├── 001_add_booking_created_by_user.sql    # Bổ sung Booking.CreatedByUserID + FK + Index
    └── 002_add_payment_processed_by_user.sql  # Bổ sung Payment.ProcessedByUserID + FK + Index
```

## 2. Cơ chế hoạt động & Bảng lịch sử `dbo.SchemaMigrations`

Khi chạy `migrate.ps1`, công cụ sẽ tự tạo bảng `dbo.SchemaMigrations` (nếu chưa có) để lưu:
- `MigrationId` (`NVARCHAR(150)`, PK): Tên file migration (ví dụ `001_add_booking_created_by_user.sql`).
- `Checksum` (`CHAR(64)`): Mã băm SHA-256 của nội dung file (chuẩn hóa xuống dòng LF).
- `AppliedAtUtc` (`DATETIME2(3)`): Thời điểm áp dụng (UTC).
- `AppliedBy` (`NVARCHAR(128)`): Tài khoản SQL thực thi.
- `ExecutionMs` (`INT`): Thời gian chạy (ms).

**Các cơ chế bảo vệ tích hợp:**
1. **Transactional Rollback:** Mỗi file migration chạy trong một `SqlTransaction` riêng kèm `SET XACT_ABORT ON`. Nếu bất kỳ câu lệnh nào lỗi, toàn bộ file được rollback nguyên tử và **không** ghi vào `dbo.SchemaMigrations`.
2. **Idempotent / Không chạy lại:** Migration đã có trong `dbo.SchemaMigrations` sẽ được bỏ qua ở những lần chạy sau.
3. **Phát hiện sửa file đã chạy (Checksum Drift):** Nếu file migration đã áp dụng bị sửa nội dung trên đĩa, `migrate.ps1` sẽ dừng ngay với lỗi `CHECKSUM MISMATCH`.
4. **Chặn Production:** Từ chối chạy nếu `ASPNETCORE_ENVIRONMENT=Production` hoặc tên database chứa `prod` / `production`.

---

## 3. Hướng dẫn sử dụng

### A. Kiểm tra trạng thái Migration (chỉ đọc, không sửa DB)
```powershell
powershell -ExecutionPolicy Bypass -File .\Database\migrate.ps1 -Status
```

### B. Xem trước các Migration sẽ chạy (Dry-run)
```powershell
powershell -ExecutionPolicy Bypass -File .\Database\migrate.ps1 -DryRun
```

### C. Khởi tạo Database hoàn toàn mới (Dev / Test mới)
```powershell
powershell -ExecutionPolicy Bypass -File .\Database\migrate.ps1 `
  -Server "localhost\SQLEXPRESS" `
  -Database "Movie_Ticket_Booking_System" `
  -CreateDatabase
```

### D. Đồng bộ lần đầu trên Database đã tồn tại (có sẵn dữ liệu)
```powershell
powershell -ExecutionPolicy Bypass -File .\Database\migrate.ps1 `
  -Server "localhost\SQLEXPRESS" `
  -Database "Movie_Ticket_Booking_System" `
  -BaselineExisting
```
> `-BaselineExisting` sẽ xác minh 5 bảng lõi (`Account`, `Booking`, `Movie`, `Payment`, `Ticket`) đang tồn tại, đánh dấu `000_baseline_schema.sql` đã áp dụng (không chạy lại), sau đó áp dụng các migration tiếp theo (`001_...`, `002_...`).

### E. Đồng bộ hàng ngày khi `git pull` có Migration mới
```powershell
powershell -ExecutionPolicy Bypass -File .\Database\migrate.ps1
```
*(Nếu dùng SQL Auth thay vì Windows Auth, truyền thêm `-Username "sa" -Password "..."`. Nếu SQL Server là default instance, truyền `-Server "localhost"`.)*

---

## 4. Quy ước khi tạo Migration mới

1. **Đặt tên tăng dần 3 chữ số:** `NNN_mo_ta_ngan_gon.sql` (ví dụ `003_add_index_booking_created_date.sql`).
2. **Không bao giờ sửa file đã merge / đã áp dụng:** Muốn điều chỉnh, luôn tạo file migration mới (`004_...`).
3. **Viết idempotent khi có thể:** Dùng `IF COL_LENGTH(...) IS NULL`, `IF OBJECT_ID(...) IS NULL`, `IF NOT EXISTS (SELECT 1 FROM sys.indexes ...)`.
4. **An toàn dữ liệu:** Không `DROP TABLE` / `DROP COLUMN` trực tiếp khi chưa có kế hoạch sao lưu và phê duyệt rõ ràng.
5. **Cập nhật kèm EF Core / ADO.NET:** Sau khi thêm cột/bảng mới, cập nhật tương ứng trong `Backend/Models/` và `Backend/Data/ApplicationDbContext.cs` rồi kiểm tra `dotnet build`.
6. **Chạy thử trước khi mở PR:** Test trên DB test mới (`-CreateDatabase`) và chạy lại lần 2 để xác nhận idempotent.
