/* ============================================================================
   VIBE CINEMA - SAFE IDEMPOTENT SAMPLE SEED DATA SCRIPT (2026)
   Database: Movie_Ticket_Booking_System (SQL Server)
   - Khong DROP / TRUNCATE / DELETE du lieu hien co.
   - Boc trong TRANSACTION, an toan khi chay lai nhieu lan (Idempotent).
   - Mat khau chung cho cac tai khoan mau moi: Vibe@123 (PBKDF2-SHA256 100k)
   ============================================================================ */

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @SeedPwdHash NVARCHAR(510) = N'msWTOruS0c1L4u3jNlmp7w==.AHUWxsBjml0u0luJN+kuGXSaHCMxpv9AJ1NGV0MjvVI=';

    /* ========================================================================
       1. CINEMA (+1 rap moi: Vibe Cinema Thu Duc)
       ======================================================================== */
    IF NOT EXISTS (SELECT 1 FROM dbo.Cinema WHERE CinemaName = N'Vibe Cinema Thủ Đức')
    BEGIN
        INSERT INTO dbo.Cinema (CinemaName, Address, Status)
        VALUES (
            N'Vibe Cinema Thủ Đức',
            N'216 Võ Văn Ngân, Phường Bình Thọ, Thành phố Thủ Đức, TP. Hồ Chí Minh',
            N'Opened'
        );
    END

    DECLARE @CinBT INT = (SELECT TOP 1 CinemaID FROM dbo.Cinema WHERE CinemaName = N'Vibe Cinema Bình Tân' ORDER BY CinemaID);
    DECLARE @CinHV INT = (SELECT TOP 1 CinemaID FROM dbo.Cinema WHERE CinemaName = N'Vibe Cinema Hùng Vương Plaza' ORDER BY CinemaID);
    DECLARE @CinTD INT = (SELECT TOP 1 CinemaID FROM dbo.Cinema WHERE CinemaName = N'Vibe Cinema Thủ Đức' ORDER BY CinemaID);

    /* ========================================================================
       2. ROOM (+4 phong moi, trong do co 1 phong Maintenance)
       ======================================================================== */
    IF @CinBT IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Room WHERE CinemaID = @CinBT AND RoomName = N'Phòng chiếu 3')
        INSERT INTO dbo.Room (RoomName, Status, CinemaID) VALUES (N'Phòng chiếu 3', N'Active', @CinBT);

    IF @CinHV IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Room WHERE CinemaID = @CinHV AND RoomName = N'Phòng chiếu 3')
        INSERT INTO dbo.Room (RoomName, Status, CinemaID) VALUES (N'Phòng chiếu 3', N'Maintenance', @CinHV);

    IF @CinTD IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Room WHERE CinemaID = @CinTD AND RoomName = N'Phòng chiếu 1')
        INSERT INTO dbo.Room (RoomName, Status, CinemaID) VALUES (N'Phòng chiếu 1', N'Active', @CinTD);

    IF @CinTD IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Room WHERE CinemaID = @CinTD AND RoomName = N'Phòng chiếu 2')
        INSERT INTO dbo.Room (RoomName, Status, CinemaID) VALUES (N'Phòng chiếu 2', N'Active', @CinTD);

    DECLARE @RoomBT1 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinBT AND RoomName = N'Phòng chiếu 1');
    DECLARE @RoomBT2 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinBT AND RoomName = N'Phòng chiếu 2');
    DECLARE @RoomBT3 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinBT AND RoomName = N'Phòng chiếu 3');
    DECLARE @RoomHV1 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinHV AND RoomName = N'Phòng chiếu 1');
    DECLARE @RoomHV2 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinHV AND RoomName = N'Phòng chiếu 2');
    DECLARE @RoomTD1 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinTD AND RoomName = N'Phòng chiếu 1');
    DECLARE @RoomTD2 INT = (SELECT TOP 1 RoomID FROM dbo.Room WHERE CinemaID = @CinTD AND RoomName = N'Phòng chiếu 2');

    /* ========================================================================
       3. SEAT (+160 ghe cho 4 phong moi: 5 hang A-E x 8 cot 1-8 = 40 ghe/phong)
       ======================================================================== */
    ;WITH RowsCTE AS (
        SELECT N'A' AS R UNION ALL SELECT N'B' UNION ALL SELECT N'C' UNION ALL SELECT N'D' UNION ALL SELECT N'E'
    ),
    ColsCTE AS (
        SELECT N'1' AS C UNION ALL SELECT N'2' UNION ALL SELECT N'3' UNION ALL SELECT N'4'
        UNION ALL SELECT N'5' UNION ALL SELECT N'6' UNION ALL SELECT N'7' UNION ALL SELECT N'8'
    )
    INSERT INTO dbo.Seat ([Row], [Column], RoomID)
    SELECT r.R, c.C, rm.RoomID
    FROM dbo.Room rm
    CROSS JOIN RowsCTE r
    CROSS JOIN ColsCTE c
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.Seat s
        WHERE s.RoomID = rm.RoomID AND s.[Row] = r.R AND s.[Column] = c.C
    );

    /* ========================================================================
       4. ACCOUNT (+12 tai khoan), MANAGER (+2), STAFF (+3), CUSTOMER (+7)
       ======================================================================== */
    DECLARE @SeedAccounts TABLE (
        FullName NVARCHAR(200),
        Phone NVARCHAR(40),
        Email NVARCHAR(510),
        DOB DATE,
        Gender NVARCHAR(40),
        [Role] NVARCHAR(100),
        [Status] NVARCHAR(100),
        CinemaID INT NULL
    );

    INSERT INTO @SeedAccounts (FullName, Phone, Email, DOB, Gender, [Role], [Status], CinemaID)
    VALUES
        -- 2 Managers
        (N'Phạm Minh Quân',   N'0901000011', N'manager.hv@demo.vn', '1990-04-15', N'Male',   N'Manager',  N'Active', @CinHV),
        (N'Nguyễn Hoàng Nam', N'0901000012', N'manager.td@demo.vn', '1989-09-22', N'Male',   N'Manager',  N'Active', @CinTD),
        -- 3 Staff
        (N'Trần Thu Thảo',    N'0902000021', N'staff.bt2@demo.vn',  '1998-06-11', N'Female', N'Staff',    N'Active', @CinBT),
        (N'Võ Quốc Bảo',      N'0902000022', N'staff.hv@demo.vn',   '1999-02-19', N'Male',   N'Staff',    N'Active', @CinHV),
        (N'Đặng Mỹ Linh',     N'0902000023', N'staff.td@demo.vn',   '2000-11-03', N'Female', N'Staff',    N'Active', @CinTD),
        -- 7 Customers (6 Active + 1 Locked)
        (N'Nguyễn Hoàng An',  N'0912000101', N'an.nguyen@demo.vn',  '1997-03-14', N'Male',   N'Customer', N'Active', NULL),
        (N'Trần Ngọc Bích',   N'0912000102', N'bich.tran@demo.vn',  '1999-08-25', N'Female', N'Customer', N'Active', NULL),
        (N'Lê Mạnh Cường',    N'0912000103', N'cuong.le@demo.vn',   '1995-12-01', N'Male',   N'Customer', N'Active', NULL),
        (N'Phạm Thùy Dung',   N'0912000104', N'dung.pham@demo.vn',  '2001-05-18', N'Female', N'Customer', N'Active', NULL),
        (N'Võ Gia Huy',       N'0912000105', N'huy.vo@demo.vn',     '1996-07-09', N'Male',   N'Customer', N'Active', NULL),
        (N'Đỗ Khánh Linh',    N'0912000106', N'linh.do@demo.vn',    '2002-10-28', N'Female', N'Customer', N'Active', NULL),
        (N'Bùi Đăng Khoa',    N'0912000107', N'khoa.bui@demo.vn',   '1998-01-30', N'Male',   N'Customer', N'Locked', NULL);

    INSERT INTO dbo.Account (FullName, Phone, Email, DOB, Gender, PasswordHash, [Role], [Status])
    SELECT sa.FullName, sa.Phone, sa.Email, sa.DOB, sa.Gender, @SeedPwdHash, sa.[Role], sa.[Status]
    FROM @SeedAccounts sa
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Account a WHERE a.Email = sa.Email OR a.Phone = sa.Phone);

    -- Link Manager profiles
    INSERT INTO dbo.Manager (UserID, CinemaID)
    SELECT a.UserID, sa.CinemaID
    FROM @SeedAccounts sa
    JOIN dbo.Account a ON a.Email = sa.Email
    WHERE sa.[Role] = N'Manager'
      AND NOT EXISTS (SELECT 1 FROM dbo.Manager m WHERE m.UserID = a.UserID);

    -- Link Staff profiles
    INSERT INTO dbo.Staff (UserID, CinemaID)
    SELECT a.UserID, sa.CinemaID
    FROM @SeedAccounts sa
    JOIN dbo.Account a ON a.Email = sa.Email
    WHERE sa.[Role] = N'Staff'
      AND NOT EXISTS (SELECT 1 FROM dbo.Staff s WHERE s.UserID = a.UserID);

    -- Link Customer profiles
    INSERT INTO dbo.Customer (UserID)
    SELECT a.UserID
    FROM @SeedAccounts sa
    JOIN dbo.Account a ON a.Email = sa.Email
    WHERE sa.[Role] = N'Customer'
      AND NOT EXISTS (SELECT 1 FROM dbo.Customer c WHERE c.UserID = a.UserID);

    -- Resolve IDs for seeding bookings
    DECLARE @StaffBT1 INT = (SELECT TOP 1 UserID FROM dbo.Account WHERE Email = N'staff@demo.vn');
    DECLARE @StaffBT2 INT = (SELECT TOP 1 UserID FROM dbo.Account WHERE Email = N'staff.bt2@demo.vn');
    DECLARE @StaffHV  INT = (SELECT TOP 1 UserID FROM dbo.Account WHERE Email = N'staff.hv@demo.vn');
    DECLARE @StaffTD  INT = (SELECT TOP 1 UserID FROM dbo.Account WHERE Email = N'staff.td@demo.vn');

    DECLARE @Cust1 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'an.nguyen@demo.vn');
    DECLARE @Cust2 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'bich.tran@demo.vn');
    DECLARE @Cust3 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'cuong.le@demo.vn');
    DECLARE @Cust4 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'dung.pham@demo.vn');
    DECLARE @Cust5 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'huy.vo@demo.vn');
    DECLARE @Cust6 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'linh.do@demo.vn');
    DECLARE @CustOld1 INT = (SELECT TOP 1 c.CustomerID FROM dbo.Customer c JOIN dbo.Account a ON c.UserID = a.UserID WHERE a.Email = N'khachhang@demo.vn');

    /* ========================================================================
       5. PROMOTION (+4), PROMOTION RULE (+4), VOUCHER (+5)
       ======================================================================== */
    IF NOT EXISTS (SELECT 1 FROM dbo.Promotion WHERE Name = N'Giảm 50K cho đơn từ 200K')
        INSERT INTO dbo.Promotion (Name, StartDate, EndDate, IsActive, IsStackable, Description)
        VALUES (N'Giảm 50K cho đơn từ 200K', '2026-01-01', '2026-12-31', 1, 0, N'Áp dụng cho hóa đơn đặt vé từ 200.000đ trở lên.');

    IF NOT EXISTS (SELECT 1 FROM dbo.Promotion WHERE Name = N'Ưu đãi giảm 15% đặt vé nhóm')
        INSERT INTO dbo.Promotion (Name, StartDate, EndDate, IsActive, IsStackable, Description)
        VALUES (N'Ưu đãi giảm 15% đặt vé nhóm', '2026-01-01', '2026-12-31', 1, 0, N'Giảm 15% (tối đa 60.000đ) khi đặt từ 2 vé trở lên.');

    IF NOT EXISTS (SELECT 1 FROM dbo.Promotion WHERE Name = N'Đồng giá 69K ưu đãi thành viên')
        INSERT INTO dbo.Promotion (Name, StartDate, EndDate, IsActive, IsStackable, Description)
        VALUES (N'Đồng giá 69K ưu đãi thành viên', '2026-01-01', '2026-12-31', 1, 0, N'Đồng giá vé 69.000đ cho mọi suất chiếu trong chương trình.');

    IF NOT EXISTS (SELECT 1 FROM dbo.Promotion WHERE Name = N'Ưu đãi cộng dồn thành viên 10K')
        INSERT INTO dbo.Promotion (Name, StartDate, EndDate, IsActive, IsStackable, Description)
        VALUES (N'Ưu đãi cộng dồn thành viên 10K', '2026-01-01', '2026-12-31', 1, 1, N'Giảm thêm 10.000đ, cho phép áp dụng cộng dồn với voucher cộng dồn khác.');

    DECLARE @Promo50K  INT = (SELECT TOP 1 PromotionID FROM dbo.Promotion WHERE Name = N'Giảm 50K cho đơn từ 200K');
    DECLARE @Promo15P  INT = (SELECT TOP 1 PromotionID FROM dbo.Promotion WHERE Name = N'Ưu đãi giảm 15% đặt vé nhóm');
    DECLARE @Promo69K  INT = (SELECT TOP 1 PromotionID FROM dbo.Promotion WHERE Name = N'Đồng giá 69K ưu đãi thành viên');
    DECLARE @PromoStk  INT = (SELECT TOP 1 PromotionID FROM dbo.Promotion WHERE Name = N'Ưu đãi cộng dồn thành viên 10K');

    -- Promotion Rules
    IF NOT EXISTS (SELECT 1 FROM dbo.PromotionRule WHERE PromotionID = @Promo50K)
        INSERT INTO dbo.PromotionRule (PromotionID, DiscountType, DiscountValue, MaxDiscount, MinTickets, MinOrderAmount, DayOfWeek, StartTime, EndTime)
        VALUES (@Promo50K, 'FIXED', 50000, 50000, 2, 200000, NULL, NULL, NULL);

    IF NOT EXISTS (SELECT 1 FROM dbo.PromotionRule WHERE PromotionID = @Promo15P)
        INSERT INTO dbo.PromotionRule (PromotionID, DiscountType, DiscountValue, MaxDiscount, MinTickets, MinOrderAmount, DayOfWeek, StartTime, EndTime)
        VALUES (@Promo15P, 'PERCENT', 15, 60000, 2, 150000, NULL, NULL, NULL);

    IF NOT EXISTS (SELECT 1 FROM dbo.PromotionRule WHERE PromotionID = @Promo69K)
        INSERT INTO dbo.PromotionRule (PromotionID, DiscountType, DiscountValue, MaxDiscount, MinTickets, MinOrderAmount, DayOfWeek, StartTime, EndTime)
        VALUES (@Promo69K, 'FIXED_PRICE', 69000, NULL, 1, NULL, NULL, NULL, NULL);

    IF NOT EXISTS (SELECT 1 FROM dbo.PromotionRule WHERE PromotionID = @PromoStk)
        INSERT INTO dbo.PromotionRule (PromotionID, DiscountType, DiscountValue, MaxDiscount, MinTickets, MinOrderAmount, DayOfWeek, StartTime, EndTime)
        VALUES (@PromoStk, 'FIXED', 10000, 10000, 1, 90000, NULL, NULL, NULL);

    -- Vouchers (+5)
    IF NOT EXISTS (SELECT 1 FROM dbo.Voucher WHERE Code = 'VIBE50K')
        INSERT INTO dbo.Voucher (Code, PromotionID, MaxUses, UsedCount, ExpiresAt, IsActive, MaxUsesPerCustomer)
        VALUES ('VIBE50K', @Promo50K, 300, 0, '2026-12-31 23:59:59', 1, 3);

    IF NOT EXISTS (SELECT 1 FROM dbo.Voucher WHERE Code = 'GIAM15')
        INSERT INTO dbo.Voucher (Code, PromotionID, MaxUses, UsedCount, ExpiresAt, IsActive, MaxUsesPerCustomer)
        VALUES ('GIAM15', @Promo15P, 500, 0, '2026-12-31 23:59:59', 1, 5);

    IF NOT EXISTS (SELECT 1 FROM dbo.Voucher WHERE Code = 'DONGIA69K')
        INSERT INTO dbo.Voucher (Code, PromotionID, MaxUses, UsedCount, ExpiresAt, IsActive, MaxUsesPerCustomer)
        VALUES ('DONGIA69K', @Promo69K, 200, 0, '2026-12-31 23:59:59', 1, 2);

    IF NOT EXISTS (SELECT 1 FROM dbo.Voucher WHERE Code = 'STACK10K')
        INSERT INTO dbo.Voucher (Code, PromotionID, MaxUses, UsedCount, ExpiresAt, IsActive, MaxUsesPerCustomer)
        VALUES ('STACK10K', @PromoStk, 1000, 0, '2026-12-31 23:59:59', 1, 10);

    IF NOT EXISTS (SELECT 1 FROM dbo.Voucher WHERE Code = 'NEWMEMBER20K')
        INSERT INTO dbo.Voucher (Code, PromotionID, MaxUses, UsedCount, ExpiresAt, IsActive, MaxUsesPerCustomer)
        VALUES ('NEWMEMBER20K', @PromoStk, 100, 0, '2026-12-31 23:59:59', 1, 1);

    DECLARE @Vch50K INT = (SELECT VoucherID FROM dbo.Voucher WHERE Code = 'VIBE50K');
    DECLARE @Vch15P INT = (SELECT VoucherID FROM dbo.Voucher WHERE Code = 'GIAM15');
    DECLARE @Vch69K INT = (SELECT VoucherID FROM dbo.Voucher WHERE Code = 'DONGIA69K');
    DECLARE @VchStk INT = (SELECT VoucherID FROM dbo.Voucher WHERE Code = 'STACK10K');

    /* ========================================================================
       6. SHOWTIME (+26 suat: 14 Active tuong lai + 12 Inactive qua khu Q1-Q4)
       ======================================================================== */
    DECLARE @SeedShowtimes TABLE (
        Tag VARCHAR(30) PRIMARY KEY,
        MovieID INT,
        RoomID INT,
        ShowDate DATE,
        StartHour TIME,
        BasePrice DECIMAL(18,2),
        [Status] NVARCHAR(100)
    );

    INSERT INTO @SeedShowtimes (Tag, MovieID, RoomID, ShowDate, StartHour, BasePrice, [Status])
    VALUES
        -- 14 Suat tuong lai (Active) tu chieu 07/12/2026 den 10/12/2026 tren ca 3 rap
        ('FUT_BT_01', 14, @RoomBT1, '2026-12-07', '17:00:00', 95000,  N'Active'),
        ('FUT_BT_02', 15, @RoomBT2, '2026-12-07', '19:00:00', 90000,  N'Active'),
        ('FUT_BT_03', 16, @RoomBT3, '2026-12-08', '14:00:00', 85000,  N'Active'),
        ('FUT_BT_04', 17, @RoomBT1, '2026-12-08', '19:30:00', 100000, N'Active'),
        ('FUT_BT_05', 19, @RoomBT2, '2026-12-09', '16:00:00', 85000,  N'Active'),
        ('FUT_HV_01', 14, @RoomHV1, '2026-12-07', '18:30:00', 105000, N'Active'),
        ('FUT_HV_02', 24, @RoomHV2, '2026-12-07', '20:15:00', 95000,  N'Active'),
        ('FUT_HV_03', 18, @RoomHV1, '2026-12-08', '15:30:00', 90000,  N'Active'),
        ('FUT_HV_04', 22, @RoomHV2, '2026-12-09', '19:00:00', 95000,  N'Active'),
        ('FUT_HV_05', 29, @RoomHV1, '2026-12-10', '20:00:00', 100000, N'Active'),
        ('FUT_TD_01', 14, @RoomTD1, '2026-12-07', '18:00:00', 90000,  N'Active'),
        ('FUT_TD_02', 15, @RoomTD2, '2026-12-08', '19:00:00', 85000,  N'Active'),
        ('FUT_TD_03', 28, @RoomTD1, '2026-12-09', '18:30:00', 95000,  N'Active'),
        ('FUT_TD_04', 30, @RoomTD2, '2026-12-10', '19:30:00', 90000,  N'Active'),

        -- Bo sung toi thieu 1 suat Active cho 14 phim NowShowing chua co suat chieu (khong trung gio)
        ('FUT_NS_23', 23, @RoomBT1, '2026-12-08', '10:00:00', 85000,  N'Active'),
        ('FUT_NS_25', 25, @RoomBT2, '2026-12-08', '10:00:00', 90000,  N'Active'),
        ('FUT_NS_26', 26, @RoomBT3, '2026-12-08', '10:00:00', 90000,  N'Active'),
        ('FUT_NS_27', 27, @RoomHV1, '2026-12-08', '10:00:00', 95000,  N'Active'),
        ('FUT_NS_31', 31, @RoomHV2, '2026-12-08', '10:00:00', 95000,  N'Active'),
        ('FUT_NS_32', 32, @RoomTD1, '2026-12-08', '10:00:00', 85000,  N'Active'),
        ('FUT_NS_33', 33, @RoomTD2, '2026-12-08', '10:00:00', 85000,  N'Active'),
        ('FUT_NS_34', 34, @RoomBT1, '2026-12-09', '10:00:00', 85000,  N'Active'),
        ('FUT_NS_35', 35, @RoomBT2, '2026-12-09', '10:00:00', 90000,  N'Active'),
        ('FUT_NS_36', 36, @RoomBT3, '2026-12-09', '10:00:00', 85000,  N'Active'),
        ('FUT_NS_37', 37, @RoomHV1, '2026-12-09', '10:00:00', 95000,  N'Active'),
        ('FUT_NS_38', 38, @RoomHV2, '2026-12-09', '10:00:00', 95000,  N'Active'),
        ('FUT_NS_39', 39, @RoomTD1, '2026-12-09', '10:00:00', 85000,  N'Active'),
        ('FUT_NS_40', 40, @RoomTD2, '2026-12-09', '10:00:00', 90000,  N'Active'),

        -- 12 Suat qua khu (Inactive) rai deu Q1, Q2, Q3, Q4/2026 & 7 ngay gan nhat
        ('PAST_Q1_01', 14, @RoomBT2, '2026-02-14', '19:00:00', 95000,  N'Inactive'),
        ('PAST_Q1_02', 15, @RoomHV1, '2026-03-10', '20:00:00', 100000, N'Inactive'),
        ('PAST_Q2_01', 16, @RoomTD1, '2026-05-02', '18:30:00', 90000,  N'Inactive'),
        ('PAST_Q2_02', 17, @RoomHV2, '2026-06-15', '19:30:00', 105000, N'Inactive'),
        ('PAST_Q3_01', 24, @RoomBT3, '2026-08-18', '19:00:00', 95000,  N'Inactive'),
        ('PAST_Q3_02', 18, @RoomTD2, '2026-09-05', '20:00:00', 90000,  N'Inactive'),
        ('PAST_Q4_01', 14, @RoomHV1, '2026-12-01', '19:00:00', 100000, N'Inactive'),
        ('PAST_Q4_02', 15, @RoomTD1, '2026-12-02', '19:30:00', 90000,  N'Inactive'),
        ('PAST_Q4_03', 17, @RoomBT2, '2026-12-03', '20:00:00', 95000,  N'Inactive'),
        ('PAST_Q4_04', 24, @RoomHV2, '2026-12-04', '19:00:00', 100000, N'Inactive'),
        ('PAST_Q4_05', 16, @RoomTD2, '2026-12-05', '19:30:00', 90000,  N'Inactive'),
        ('PAST_Q4_06', 22, @RoomBT3, '2026-12-06', '18:30:00', 95000,  N'Inactive');

    INSERT INTO dbo.Showtime (MovieID, RoomID, [Date], Start_hour, BasePrice, [Status])
    SELECT s.MovieID, s.RoomID, s.ShowDate, s.StartHour, s.BasePrice, s.[Status]
    FROM @SeedShowtimes s
    WHERE s.RoomID IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM dbo.Showtime st
          WHERE st.RoomID = s.RoomID AND st.[Date] = s.ShowDate AND st.Start_hour = s.StartHour
      );

    -- Sinh day du Showtime_Seat (40 ghe/suat) cho tat ca suat chua co ghe
    INSERT INTO dbo.Showtime_Seat ([Status], Price, ShowtimeID, SeatID)
    SELECT N'Available', st.BasePrice, st.ShowtimeID, seat.SeatID
    FROM dbo.Showtime st
    JOIN dbo.Seat seat ON seat.RoomID = st.RoomID
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.Showtime_Seat ss
        WHERE ss.ShowtimeID = st.ShowtimeID AND ss.SeatID = seat.SeatID
    );

    -- Map Tag -> ShowtimeID thuc te
    DECLARE @StMap TABLE (Tag VARCHAR(30) PRIMARY KEY, ShowtimeID INT, BasePrice DECIMAL(18,2));
    INSERT INTO @StMap (Tag, ShowtimeID, BasePrice)
    SELECT s.Tag, st.ShowtimeID, st.BasePrice
    FROM @SeedShowtimes s
    JOIN dbo.Showtime st ON st.RoomID = s.RoomID AND st.[Date] = s.ShowDate AND st.Start_hour = s.StartHour;

    /* ========================================================================
       7. BOOKING (+24), TICKET, INVOICE, INVOICE_DETAIL, PAYMENT, BOOKINGQR, VOUCHERUSAGE
       Moi don co TxCode duy nhat (Idempotent) va tu dong chon ghe Available khong trung
       ======================================================================== */
    DECLARE @SeedOrders TABLE (
        OrderSeq INT IDENTITY(1,1) PRIMARY KEY,
        TxCode NVARCHAR(200),
        ShowtimeTag VARCHAR(30),
        CustomerID INT NULL,
        CreatedByUserID INT NULL,
        SeatCount INT,
        CreatedAt DATETIME,
        BookingStatus VARCHAR(50),
        TicketStatus NVARCHAR(100),
        PaymentMethod NVARCHAR(100) NULL,
        PaymentStatus NVARCHAR(100) NULL,
        InvoiceStatus NVARCHAR(100) NULL,
        QrStatus VARCHAR(20) NULL,
        VoucherID INT NULL,
        DiscountAmount DECIMAL(18,2)
    );

    INSERT INTO @SeedOrders (
        TxCode, ShowtimeTag, CustomerID, CreatedByUserID, SeatCount, CreatedAt,
        BookingStatus, TicketStatus, PaymentMethod, PaymentStatus, InvoiceStatus, QrStatus, VoucherID, DiscountAmount
    )
    VALUES
        -- 12 Don qua khu Q1-Q4/2026 (Confirmed + Used -> phuc vu Bao cao Quy, Xu huong ngay, TOP 10 Phim)
        (N'SEED-VNP-20260214-01',  'PAST_Q1_01', @Cust1,   NULL,      3, '2026-02-14 10:15:00', 'Confirmed', N'Used',      N'VNPay',  N'Success',  N'Issued',    'Active',  @Vch50K, 50000),
        (N'POS-SEED-20260214-02',  'PAST_Q1_01', @Cust2,   @StaffBT1, 2, '2026-02-14 11:20:00', 'Confirmed', N'Used',      N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20260310-03',  'PAST_Q1_02', @Cust3,   @StaffHV,  3, '2026-03-10 12:00:00', 'Confirmed', N'Used',      N'QR Pay', N'Success',  N'Issued',    'Active',  @Vch15P, 45000),
        (N'SEED-MOMO-20260502-04', 'PAST_Q2_01', @Cust4,   NULL,      2, '2026-05-02 09:40:00', 'Confirmed', N'Used',      N'MoMo',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20260615-05',  'PAST_Q2_02', @Cust5,   @StaffHV,  3, '2026-06-15 11:05:00', 'Confirmed', N'Used',      N'Cash',   N'Success',  N'Issued',    'Active',  @Vch50K, 50000),
        (N'SEED-VNP-20260818-06',  'PAST_Q3_01', @Cust6,   NULL,      2, '2026-08-18 10:30:00', 'Confirmed', N'Used',      N'VNPay',  N'Success',  N'Issued',    'Active',  @VchStk, 10000),
        (N'POS-SEED-20260905-07',  'PAST_Q3_02', NULL,     @StaffTD,  2, '2026-09-05 11:45:00', 'Confirmed', N'Used',      N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'SEED-VNP-20261201-08',  'PAST_Q4_01', @Cust1,   NULL,      3, '2026-12-01 10:10:00', 'Confirmed', N'Used',      N'VNPay',  N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20261202-09',  'PAST_Q4_02', @Cust2,   @StaffTD,  2, '2026-12-02 11:15:00', 'Confirmed', N'Used',      N'POS',    N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'SEED-MOMO-20261203-10', 'PAST_Q4_03', @Cust3,   NULL,      3, '2026-12-03 12:30:00', 'Confirmed', N'Used',      N'MoMo',   N'Success',  N'Issued',    'Active',  @Vch15P, 42750),
        (N'POS-SEED-20261204-11',  'PAST_Q4_04', @Cust4,   @StaffHV,  2, '2026-12-04 11:00:00', 'Confirmed', N'Used',      N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'SEED-VNP-20261205-12',  'PAST_Q4_05', @Cust5,   NULL,      2, '2026-12-05 10:45:00', 'Confirmed', N'Used',      N'VNPay',  N'Success',  N'Issued',    'Active',  @Vch69K, 42000),

        -- 8 Don suat tuong lai (Confirmed + Unused -> test check-in QR, xem ve, POS lich su Staff & khach vang lai)
        (N'POS-SEED-20261206-13',  'PAST_Q4_06', @Cust6,   @StaffBT2, 2, '2026-12-06 10:20:00', 'Confirmed', N'Used',      N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20261207-14',  'FUT_BT_01',  NULL,     @StaffBT1, 2, '2026-12-07 01:10:00', 'Confirmed', N'Unused',    N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20261207-15',  'FUT_BT_02',  @Cust1,   @StaffBT2, 3, '2026-12-07 01:25:00', 'Confirmed', N'Unused',    N'QR Pay', N'Success',  N'Issued',    'Active',  @Vch50K, 50000),
        (N'SEED-VNP-20261207-16',  'FUT_HV_01',  @Cust2,   NULL,      2, '2026-12-07 01:40:00', 'Confirmed', N'Unused',    N'VNPay',  N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20261207-17',  'FUT_HV_02',  NULL,     @StaffHV,  2, '2026-12-07 01:55:00', 'Confirmed', N'Unused',    N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20261207-18',  'FUT_TD_01',  @Cust3,   @StaffTD,  2, '2026-12-07 02:05:00', 'Confirmed', N'Unused',    N'POS',    N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'SEED-MOMO-20261207-19', 'FUT_TD_02',  @Cust4,   NULL,      2, '2026-12-07 02:15:00', 'Confirmed', N'Unused',    N'MoMo',   N'Success',  N'Issued',    'Active',  NULL,    0),
        (N'POS-SEED-20261207-20',  'FUT_BT_04',  NULL,     @StaffBT1, 2, '2026-12-07 02:20:00', 'Confirmed', N'Unused',    N'Cash',   N'Success',  N'Issued',    'Active',  NULL,    0),

        -- 2 Don da huy (Cancelled + Invoice Cancelled + Payment Refunded + QR Revoked + ghe Available)
        (N'SEED-VNP-20261206-21',  'FUT_HV_03',  @Cust5,   NULL,      2, '2026-12-06 08:00:00', 'Cancelled', N'Cancelled', N'VNPay',  N'Refunded', N'Cancelled', 'Revoked', NULL,    0),
        (N'SEED-MOMO-20261206-22', 'FUT_TD_03',  @CustOld1,NULL,      2, '2026-12-06 09:00:00', 'Cancelled', N'Cancelled', N'MoMo',   N'Refunded', N'Cancelled', 'Revoked', NULL,    0),

        -- 2 Don het han giu ghe (Expired, khong co Invoice/Payment/QR, ghe Available)
        (N'SEED-EXP-20261206-23',  'FUT_BT_03',  @Cust6,   NULL,      2, '2026-12-06 07:00:00', 'Expired',   N'Expired',   NULL,      NULL,        NULL,         NULL,      NULL,    0),
        (N'SEED-EXP-20261206-24',  'FUT_HV_04',  @Cust1,   NULL,      2, '2026-12-06 07:30:00', 'Expired',   N'Expired',   NULL,      NULL,        NULL,         NULL,      NULL,    0);

    DECLARE @Seq INT = 1, @MaxSeq INT = (SELECT MAX(OrderSeq) FROM @SeedOrders);

    WHILE @Seq <= @MaxSeq
    BEGIN
        DECLARE
            @TxCode NVARCHAR(200),
            @Tag VARCHAR(30),
            @CustId INT,
            @CreatedBy INT,
            @SeatCnt INT,
            @CreatedAt DATETIME,
            @BStatus VARCHAR(50),
            @TStatus NVARCHAR(100),
            @PMethod NVARCHAR(100),
            @PStatus NVARCHAR(100),
            @IStatus NVARCHAR(100),
            @QStatus VARCHAR(20),
            @VchId INT,
            @DiscAmt DECIMAL(18,2);

        SELECT
            @TxCode = TxCode, @Tag = ShowtimeTag, @CustId = CustomerID, @CreatedBy = CreatedByUserID,
            @SeatCnt = SeatCount, @CreatedAt = CreatedAt, @BStatus = BookingStatus, @TStatus = TicketStatus,
            @PMethod = PaymentMethod, @PStatus = PaymentStatus, @IStatus = InvoiceStatus, @QStatus = QrStatus,
            @VchId = VoucherID, @DiscAmt = DiscountAmount
        FROM @SeedOrders WHERE OrderSeq = @Seq;

        -- Idempotency check: skip neu don da ton tai (kiem tra qua Payment.TransactionNo hoac Ticket.Barcode)
        IF NOT EXISTS (SELECT 1 FROM dbo.Payment WHERE TransactionNo = @TxCode)
           AND NOT EXISTS (SELECT 1 FROM dbo.Ticket WHERE Barcode LIKE 'SEED-BC-' + CAST(@Seq AS VARCHAR(10)) + '-%')
        BEGIN
            DECLARE @StId INT = (SELECT ShowtimeID FROM @StMap WHERE Tag = @Tag);
            DECLARE @BaseP DECIMAL(18,2) = (SELECT BasePrice FROM @StMap WHERE Tag = @Tag);

            IF @StId IS NOT NULL
            BEGIN
                -- Chon @SeatCnt ghe Available chua co ticket active
                DECLARE @PickedSeats TABLE (RowNum INT IDENTITY(1,1), ShowtimeSeatID INT, Price DECIMAL(18,2));
                DELETE FROM @PickedSeats;

                INSERT INTO @PickedSeats (ShowtimeSeatID, Price)
                SELECT TOP (@SeatCnt) ss.Showtime_SeatID, ISNULL(ss.Price, @BaseP)
                FROM dbo.Showtime_Seat ss
                WHERE ss.ShowtimeID = @StId
                  AND ss.[Status] = N'Available'
                  AND NOT EXISTS (
                      SELECT 1 FROM dbo.Ticket t
                      WHERE t.Showtime_SeatID = ss.Showtime_SeatID AND t.[Status] <> N'Cancelled'
                  )
                ORDER BY ss.Showtime_SeatID;

                IF (SELECT COUNT(*) FROM @PickedSeats) = @SeatCnt
                BEGIN
                    DECLARE @SubTotal DECIMAL(18,2) = (SELECT SUM(Price) FROM @PickedSeats);
                    DECLARE @Total DECIMAL(18,2) = CASE WHEN @SubTotal > @DiscAmt THEN @SubTotal - @DiscAmt ELSE 0 END;

                    -- Insert Booking
                    INSERT INTO dbo.Booking (CustomerID, CreatedDate, ExpiredAt, TotalAmount, [Status], SubTotal, DiscountAmount, CreatedByUserID)
                    VALUES (
                        @CustId,
                        @CreatedAt,
                        CASE WHEN @BStatus = 'Expired' THEN DATEADD(MINUTE, 10, @CreatedAt) ELSE NULL END,
                        @Total,
                        @BStatus,
                        @SubTotal,
                        @DiscAmt,
                        @CreatedBy
                    );
                    DECLARE @NewBookingId INT = SCOPE_IDENTITY();

                    -- Insert Tickets
                    DECLARE @NewTickets TABLE (TicketID INT);
                    DELETE FROM @NewTickets;

                    INSERT INTO dbo.Ticket (Price, [Status], Showtime_SeatID, Booking_ID, Barcode)
                    OUTPUT INSERTED.TicketID INTO @NewTickets (TicketID)
                    SELECT
                        ps.Price,
                        @TStatus,
                        ps.ShowtimeSeatID,
                        @NewBookingId,
                        'SEED-BC-' + CAST(@Seq AS VARCHAR(10)) + '-' + CAST(ROW_NUMBER() OVER (ORDER BY ps.ShowtimeSeatID) AS VARCHAR(5))
                    FROM @PickedSeats ps;

                    -- Cap nhat trang thai Showtime_Seat (chi Booked khi Confirmed)
                    IF @BStatus = 'Confirmed'
                    BEGIN
                        UPDATE ss
                        SET ss.[Status] = N'Booked'
                        FROM dbo.Showtime_Seat ss
                        JOIN @PickedSeats ps ON ss.Showtime_SeatID = ps.ShowtimeSeatID;
                    END

                    -- Insert Invoice & Invoice_Detail (cho Confirmed va Cancelled)
                    IF @IStatus IS NOT NULL
                    BEGIN
                        INSERT INTO dbo.Invoice (CreateDate, [Status], TotalPrice, BookingID)
                        VALUES (@CreatedAt, @IStatus, @Total, @NewBookingId);
                        DECLARE @NewInvoiceId INT = SCOPE_IDENTITY();

                        INSERT INTO dbo.Invoice_Detail (InvoiceID, TicketID)
                        SELECT @NewInvoiceId, TicketID FROM @NewTickets;
                    END

                    -- Insert Payment
                    IF @PStatus IS NOT NULL
                    BEGIN
                        INSERT INTO dbo.Payment (TransactionNo, Amount, PaymentMethod, PaymentStatus, PaymentDate, BookingID, ProcessedByUserID)
                        VALUES (@TxCode, @Total, @PMethod, @PStatus, @CreatedAt, @NewBookingId, @CreatedBy);
                    END

                    -- Insert BookingQR
                    IF @QStatus IS NOT NULL
                    BEGIN
                        INSERT INTO dbo.BookingQR (BookingID, Token, [Status])
                        VALUES (@NewBookingId, 'SEED-QR-' + CAST(@NewBookingId AS VARCHAR(12)) + '-' + CAST(@Seq AS VARCHAR(6)), @QStatus);
                    END

                    -- Insert VoucherUsage (chi khi Confirmed va co VoucherID)
                    IF @BStatus = 'Confirmed' AND @VchId IS NOT NULL AND @DiscAmt > 0
                    BEGIN
                        INSERT INTO dbo.VoucherUsage (VoucherID, CustomerID, BookingID, DiscountAmount, UsedAt)
                        VALUES (@VchId, @CustId, @NewBookingId, @DiscAmt, @CreatedAt);
                    END
                END
            END
        END

        SET @Seq = @Seq + 1;
    END

    -- Dong bo lai Voucher.UsedCount tu VoucherUsage
    UPDATE v
    SET v.UsedCount = (SELECT COUNT(*) FROM dbo.VoucherUsage vu WHERE vu.VoucherID = v.VoucherID)
    FROM dbo.Voucher v;

    /* ========================================================================
       8. DAM BAO MOI PHIM DANG CHIEU (NowShowing) DEU CO IT NHAT 1 SUAT ACTIVE O MOI RAP
       ======================================================================== */
    DECLARE @MissingPairs TABLE (
        PairId INT IDENTITY(1,1) PRIMARY KEY,
        CinemaID INT,
        MovieID INT,
        Duration INT
    );

    INSERT INTO @MissingPairs (CinemaID, MovieID, Duration)
    SELECT c.CinemaID, m.MovieID, ISNULL(NULLIF(m.Duration, 0), 120)
    FROM dbo.Cinema c
    CROSS JOIN dbo.Movie m
    WHERE c.[Status] = N'Opened'
      AND m.[Status] IN (N'NowShowing', N'NOW_SHOWING')
      AND NOT EXISTS (
          SELECT 1
          FROM dbo.Showtime st
          JOIN dbo.Room r ON st.RoomID = r.RoomID
          WHERE st.MovieID = m.MovieID
            AND r.CinemaID = c.CinemaID
            AND st.[Status] = N'Active'
      )
    ORDER BY c.CinemaID, m.MovieID;

    DECLARE @CandidateDates TABLE (D DATE PRIMARY KEY);
    INSERT INTO @CandidateDates (D)
    VALUES ('2026-12-08'), ('2026-12-09'), ('2026-12-10'), ('2026-12-11'), ('2026-12-12'), ('2026-12-13'), ('2026-12-14');

    DECLARE @CandidateTimes TABLE (T TIME PRIMARY KEY);
    INSERT INTO @CandidateTimes (T)
    VALUES ('09:00:00'), ('13:00:00'), ('17:00:00'), ('20:45:00');

    DECLARE @PIdx INT = 1, @PMax INT = ISNULL((SELECT MAX(PairId) FROM @MissingPairs), 0);
    WHILE @PIdx <= @PMax
    BEGIN
        DECLARE @MCinId INT, @MMovId INT, @MDur INT;
        SELECT @MCinId = CinemaID, @MMovId = MovieID, @MDur = Duration
        FROM @MissingPairs WHERE PairId = @PIdx;

        DECLARE @PickRoomId INT = NULL, @PickDate DATE = NULL, @PickTime TIME = NULL;

        SELECT TOP 1
            @PickRoomId = r.RoomID,
            @PickDate = d.D,
            @PickTime = t.T
        FROM @CandidateDates d
        CROSS JOIN @CandidateTimes t
        JOIN dbo.Room r ON r.CinemaID = @MCinId AND r.[Status] = N'Active'
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.Showtime st
            JOIN dbo.Movie em ON em.MovieID = st.MovieID
            WHERE st.RoomID = r.RoomID
              AND st.[Date] = d.D
              AND st.[Status] <> N'Cancelled'
              AND DATEADD(MINUTE, DATEDIFF(MINUTE, '00:00:00', t.T), CAST(d.D AS DATETIME))
                  < DATEADD(MINUTE, ISNULL(NULLIF(em.Duration, 0), 120) + 15, DATEADD(MINUTE, DATEDIFF(MINUTE, '00:00:00', st.Start_hour), CAST(st.[Date] AS DATETIME)))
              AND DATEADD(MINUTE, @MDur + 15, DATEADD(MINUTE, DATEDIFF(MINUTE, '00:00:00', t.T), CAST(d.D AS DATETIME)))
                  > DATEADD(MINUTE, DATEDIFF(MINUTE, '00:00:00', st.Start_hour), CAST(st.[Date] AS DATETIME))
        )
        ORDER BY d.D, t.T, r.RoomID;

        IF @PickRoomId IS NOT NULL
        BEGIN
            INSERT INTO dbo.Showtime (MovieID, RoomID, [Date], Start_hour, BasePrice, [Status])
            VALUES (@MMovId, @PickRoomId, @PickDate, @PickTime, 90000, N'Active');
        END

        SET @PIdx = @PIdx + 1;
    END

    -- Sinh du Showtime_Seat cho cac suat chieu moi them
    INSERT INTO dbo.Showtime_Seat ([Status], Price, ShowtimeID, SeatID)
    SELECT N'Available', st.BasePrice, st.ShowtimeID, seat.SeatID
    FROM dbo.Showtime st
    JOIN dbo.Seat seat ON seat.RoomID = st.RoomID
    WHERE NOT EXISTS (
        SELECT 1 FROM dbo.Showtime_Seat ss
        WHERE ss.ShowtimeID = st.ShowtimeID AND ss.SeatID = seat.SeatID
    );

    COMMIT TRANSACTION;
    PRINT N'Seed data completed successfully!';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
