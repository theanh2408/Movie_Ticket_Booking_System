-- ============================================================================
-- Migration: 000_baseline_schema.sql
-- Purpose  : Baseline schema for Vibe Cinema (22 core tables, PKs, UQs, CKs,
--            FKs, and Indexes) exported from live Movie_Ticket_Booking_System.
-- Notes    : Idempotent (safe on both fresh DB and existing DB).
--            Incremental columns (Booking.CreatedByUserID,
--            Payment.ProcessedByUserID) live in 001_ and 002_.
-- ============================================================================

-- 1. Account
IF OBJECT_ID(N'dbo.Account', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Account (
        UserID       INT           IDENTITY(1,1) NOT NULL,
        FullName     NVARCHAR(100) NULL,
        Phone        NVARCHAR(20)  NULL,
        Email        NVARCHAR(255) NULL,
        DOB          DATE          NULL,
        Gender       NVARCHAR(20)  NULL,
        PasswordHash NVARCHAR(255) NULL,
        Role         NVARCHAR(50)  NULL,
        Status       NVARCHAR(50)  NULL CONSTRAINT DF_Account_Status DEFAULT (N'Active'),
        CONSTRAINT PK_Account PRIMARY KEY CLUSTERED (UserID),
        CONSTRAINT CK_Account_Status CHECK ([Status] = N'Locked' OR [Status] = N'Inactive' OR [Status] = N'Active')
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_Account_Phone' AND object_id = OBJECT_ID(N'dbo.Account'))
    CREATE UNIQUE NONCLUSTERED INDEX UQ_Account_Phone ON dbo.Account (Phone) WHERE ([Phone] IS NOT NULL);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Account_Email' AND object_id = OBJECT_ID(N'dbo.Account'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_Account_Email ON dbo.Account (Email) WHERE ([Email] IS NOT NULL);

-- 2. Cinema
IF OBJECT_ID(N'dbo.Cinema', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Cinema (
        CinemaID   INT           IDENTITY(1,1) NOT NULL,
        CinemaName NVARCHAR(150) NULL,
        Address    NVARCHAR(255) NULL,
        Status     NVARCHAR(50)  NULL,
        CONSTRAINT PK_Cinema PRIMARY KEY CLUSTERED (CinemaID)
    );
END;

-- 3. Customer
IF OBJECT_ID(N'dbo.Customer', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Customer (
        CustomerID INT IDENTITY(1,1) NOT NULL,
        UserID     INT NOT NULL,
        CONSTRAINT PK_Customer PRIMARY KEY CLUSTERED (CustomerID),
        CONSTRAINT UQ_Customer_User UNIQUE (UserID),
        CONSTRAINT FK_Customer_Account FOREIGN KEY (UserID) REFERENCES dbo.Account (UserID)
    );
END;

-- 4. Manager
IF OBJECT_ID(N'dbo.Manager', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Manager (
        ManagerID INT IDENTITY(1,1) NOT NULL,
        UserID    INT NOT NULL,
        CinemaID  INT NULL,
        CONSTRAINT PK_Manager PRIMARY KEY CLUSTERED (ManagerID),
        CONSTRAINT UQ_Manager_User UNIQUE (UserID),
        CONSTRAINT FK_Manager_Account FOREIGN KEY (UserID) REFERENCES dbo.Account (UserID),
        CONSTRAINT FK_Manager_Cinema FOREIGN KEY (CinemaID) REFERENCES dbo.Cinema (CinemaID)
    );
END;

-- 5. Staff
IF OBJECT_ID(N'dbo.Staff', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Staff (
        StaffID  INT IDENTITY(1,1) NOT NULL,
        UserID   INT NOT NULL,
        CinemaID INT NULL,
        CONSTRAINT PK_Staff PRIMARY KEY CLUSTERED (StaffID),
        CONSTRAINT UQ_Staff_User UNIQUE (UserID),
        CONSTRAINT FK_Staff_Account FOREIGN KEY (UserID) REFERENCES dbo.Account (UserID),
        CONSTRAINT FK_Staff_Cinema FOREIGN KEY (CinemaID) REFERENCES dbo.Cinema (CinemaID)
    );
END;

-- 6. Genre
IF OBJECT_ID(N'dbo.Genre', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Genre (
        Genre_ID  INT           IDENTITY(1,1) NOT NULL,
        GenreName NVARCHAR(100) NULL,
        CONSTRAINT PK_Genre PRIMARY KEY CLUSTERED (Genre_ID)
    );
END;

-- 7. Movie
IF OBJECT_ID(N'dbo.Movie', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Movie (
        MovieID     INT           IDENTITY(1,1) NOT NULL,
        Title       NVARCHAR(255) NULL,
        Description NVARCHAR(MAX) NULL,
        Duration    INT           NULL,
        PosterURL   NVARCHAR(500) NULL,
        TrailerURL  NVARCHAR(500) NULL,
        AgeRating   NVARCHAR(20)  NULL,
        ReleaseDate DATE          NULL,
        Status      NVARCHAR(50)  NULL,
        CONSTRAINT PK_Movie PRIMARY KEY CLUSTERED (MovieID)
    );
END;

-- 8. Movie_Genre
IF OBJECT_ID(N'dbo.Movie_Genre', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Movie_Genre (
        MovieID  INT NOT NULL,
        Genre_ID INT NOT NULL,
        CONSTRAINT PK_Movie_Genre PRIMARY KEY CLUSTERED (MovieID, Genre_ID),
        CONSTRAINT FK_MovieGenre_Movie FOREIGN KEY (MovieID) REFERENCES dbo.Movie (MovieID),
        CONSTRAINT FK_MovieGenre_Genre FOREIGN KEY (Genre_ID) REFERENCES dbo.Genre (Genre_ID)
    );
END;

-- 9. Room
IF OBJECT_ID(N'dbo.Room', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Room (
        RoomID   INT           IDENTITY(1,1) NOT NULL,
        RoomName NVARCHAR(100) NULL,
        Status   NVARCHAR(50)  NULL,
        CinemaID INT           NULL,
        CONSTRAINT PK_Room PRIMARY KEY CLUSTERED (RoomID),
        CONSTRAINT FK_Room_Cinema FOREIGN KEY (CinemaID) REFERENCES dbo.Cinema (CinemaID)
    );
END;

-- 10. Seat
IF OBJECT_ID(N'dbo.Seat', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Seat (
        SeatID   INT          IDENTITY(1,1) NOT NULL,
        [Row]    NVARCHAR(20) NULL,
        [Column] NVARCHAR(20) NULL,
        RoomID   INT          NULL,
        CONSTRAINT PK_Seat PRIMARY KEY CLUSTERED (SeatID),
        CONSTRAINT FK_Seat_Room FOREIGN KEY (RoomID) REFERENCES dbo.Room (RoomID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Seat_Room_Position' AND object_id = OBJECT_ID(N'dbo.Seat'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_Seat_Room_Position ON dbo.Seat (RoomID, [Row], [Column]);

-- 11. Showtime
IF OBJECT_ID(N'dbo.Showtime', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Showtime (
        ShowtimeID INT            IDENTITY(1,1) NOT NULL,
        Start_hour TIME(7)        NULL,
        [Date]     DATE           NULL,
        BasePrice  DECIMAL(18, 2) NULL,
        Status     NVARCHAR(50)   NULL,
        MovieID    INT            NULL,
        RoomID     INT            NULL,
        CONSTRAINT PK_Showtime PRIMARY KEY CLUSTERED (ShowtimeID),
        CONSTRAINT FK_Showtime_Movie FOREIGN KEY (MovieID) REFERENCES dbo.Movie (MovieID),
        CONSTRAINT FK_Showtime_Room FOREIGN KEY (RoomID) REFERENCES dbo.Room (RoomID)
    );
END;

-- 12. Showtime_Seat
IF OBJECT_ID(N'dbo.Showtime_Seat', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Showtime_Seat (
        Showtime_SeatID INT            IDENTITY(1,1) NOT NULL,
        Status          NVARCHAR(50)   NULL,
        Price           DECIMAL(18, 2) NULL,
        ShowtimeID      INT            NULL,
        SeatID          INT            NULL,
        CONSTRAINT PK_Showtime_Seat PRIMARY KEY CLUSTERED (Showtime_SeatID),
        CONSTRAINT CK_ShowtimeSeat_Status CHECK ([Status] IS NULL OR ([Status] = N'Disabled' OR [Status] = N'Booked' OR [Status] = N'Held' OR [Status] = N'Available')),
        CONSTRAINT FK_ShowtimeSeat_Showtime FOREIGN KEY (ShowtimeID) REFERENCES dbo.Showtime (ShowtimeID),
        CONSTRAINT FK_ShowtimeSeat_Seat FOREIGN KEY (SeatID) REFERENCES dbo.Seat (SeatID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_ShowtimeSeat' AND object_id = OBJECT_ID(N'dbo.Showtime_Seat'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_ShowtimeSeat ON dbo.Showtime_Seat (ShowtimeID, SeatID);

-- 13. Booking
IF OBJECT_ID(N'dbo.Booking', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Booking (
        BookingID      INT            IDENTITY(1,1) NOT NULL,
        CustomerID     INT            NULL,
        CreatedDate    DATETIME       NULL,
        ExpiredAt      DATETIME       NULL,
        TotalAmount    DECIMAL(18, 2) NULL,
        Status         VARCHAR(50)    NULL,
        SubTotal       DECIMAL(18, 2) NULL,
        DiscountAmount DECIMAL(18, 2) NULL,
        CONSTRAINT PK_Booking PRIMARY KEY CLUSTERED (BookingID),
        CONSTRAINT CK_Booking_Status CHECK ([Status] IS NULL OR ([Status] = 'Expired' OR [Status] = 'Cancelled' OR [Status] = 'Confirmed' OR [Status] = 'Pending')),
        CONSTRAINT FK_Booking_Customer FOREIGN KEY (CustomerID) REFERENCES dbo.Customer (CustomerID)
    );
END;

-- 14. BookingQR
IF OBJECT_ID(N'dbo.BookingQR', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.BookingQR (
        QRID      BIGINT       IDENTITY(1,1) NOT NULL,
        BookingID INT          NOT NULL,
        Token     VARCHAR(128) NOT NULL,
        Status    VARCHAR(20)  NOT NULL CONSTRAINT DF_BookingQR_Status DEFAULT ('Active'),
        CONSTRAINT PK_BookingQR PRIMARY KEY CLUSTERED (QRID),
        CONSTRAINT UQ_BookingQR_Token UNIQUE (Token),
        CONSTRAINT CK_BookingQR_Status CHECK ([Status] = 'Revoked' OR [Status] = 'Active'),
        CONSTRAINT FK_BookingQR_Booking FOREIGN KEY (BookingID) REFERENCES dbo.Booking (BookingID)
    );
END;

-- 15. Ticket
IF OBJECT_ID(N'dbo.Ticket', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Ticket (
        TicketID        INT            IDENTITY(1,1) NOT NULL,
        Price           DECIMAL(18, 2) NULL,
        Status          NVARCHAR(50)   NULL,
        Showtime_SeatID INT            NULL,
        Booking_ID      INT            NULL,
        Barcode         VARCHAR(128)   NULL,
        CONSTRAINT PK_Ticket PRIMARY KEY CLUSTERED (TicketID),
        CONSTRAINT CK_Ticket_Status CHECK ([Status] IS NULL OR ([Status] = N'Expired' OR [Status] = N'Cancelled' OR [Status] = N'Used' OR [Status] = N'Unused')),
        CONSTRAINT FK_Ticket_Booking FOREIGN KEY (Booking_ID) REFERENCES dbo.Booking (BookingID),
        CONSTRAINT FK_Ticket_ShowtimeSeat FOREIGN KEY (Showtime_SeatID) REFERENCES dbo.Showtime_Seat (Showtime_SeatID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_Ticket_ShowtimeSeat' AND object_id = OBJECT_ID(N'dbo.Ticket'))
    CREATE UNIQUE NONCLUSTERED INDEX UQ_Ticket_ShowtimeSeat ON dbo.Ticket (Showtime_SeatID) WHERE ([Showtime_SeatID] IS NOT NULL AND [Status] <> N'Cancelled');

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Ticket_Barcode' AND object_id = OBJECT_ID(N'dbo.Ticket'))
    CREATE UNIQUE NONCLUSTERED INDEX UX_Ticket_Barcode ON dbo.Ticket (Barcode) WHERE ([Barcode] IS NOT NULL);

-- 16. Invoice
IF OBJECT_ID(N'dbo.Invoice', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Invoice (
        InvoiceID  INT            IDENTITY(1,1) NOT NULL,
        CreateDate DATETIME       NULL,
        Status     NVARCHAR(50)   NULL,
        TotalPrice DECIMAL(18, 2) NULL,
        BookingID  INT            NULL,
        CONSTRAINT PK_Invoice PRIMARY KEY CLUSTERED (InvoiceID),
        CONSTRAINT UQ_Invoice_Booking UNIQUE (BookingID),
        CONSTRAINT CK_Invoice_Status CHECK ([Status] IS NULL OR ([Status] = N'Cancelled' OR [Status] = N'Issued')),
        CONSTRAINT FK_Invoice_Booking FOREIGN KEY (BookingID) REFERENCES dbo.Booking (BookingID)
    );
END;

-- 17. Invoice_Detail
IF OBJECT_ID(N'dbo.Invoice_Detail', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Invoice_Detail (
        DetailID  INT IDENTITY(1,1) NOT NULL,
        InvoiceID INT NOT NULL,
        TicketID  INT NOT NULL,
        CONSTRAINT PK_Invoice_Detail PRIMARY KEY CLUSTERED (DetailID),
        CONSTRAINT FK_InvoiceDetail_Invoice FOREIGN KEY (InvoiceID) REFERENCES dbo.Invoice (InvoiceID),
        CONSTRAINT FK_InvoiceDetail_Ticket FOREIGN KEY (TicketID) REFERENCES dbo.Ticket (TicketID)
    );
END;

-- 18. Payment
IF OBJECT_ID(N'dbo.Payment', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Payment (
        PaymentID     INT            IDENTITY(1,1) NOT NULL,
        TransactionNo NVARCHAR(100)  NULL,
        Amount        DECIMAL(18, 2) NULL,
        PaymentMethod NVARCHAR(50)   NULL,
        PaymentStatus NVARCHAR(50)   NULL,
        PaymentDate   DATETIME       NULL,
        BookingID     INT            NULL,
        CONSTRAINT PK_Payment PRIMARY KEY CLUSTERED (PaymentID),
        CONSTRAINT CK_Payment_PaymentStatus CHECK ([PaymentStatus] IS NULL OR ([PaymentStatus] = N'Refunded' OR [PaymentStatus] = N'Cancelled' OR [PaymentStatus] = N'Failed' OR [PaymentStatus] = N'Success' OR [PaymentStatus] = N'Pending')),
        CONSTRAINT FK_Payment_Booking FOREIGN KEY (BookingID) REFERENCES dbo.Booking (BookingID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_Payment_Booking' AND object_id = OBJECT_ID(N'dbo.Payment'))
    CREATE UNIQUE NONCLUSTERED INDEX UQ_Payment_Booking ON dbo.Payment (BookingID) WHERE ([BookingID] IS NOT NULL);

-- 19. Promotion
IF OBJECT_ID(N'dbo.Promotion', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Promotion (
        PromotionID INT           IDENTITY(1,1) NOT NULL,
        Name        NVARCHAR(200) NOT NULL,
        StartDate   DATE          NOT NULL,
        EndDate     DATE          NOT NULL,
        IsActive    BIT           NOT NULL CONSTRAINT DF_Promotion_IsActive DEFAULT ((1)),
        IsStackable BIT           NOT NULL CONSTRAINT DF_Promotion_IsStackable DEFAULT ((0)),
        CONSTRAINT PK_Promotion PRIMARY KEY CLUSTERED (PromotionID),
        CONSTRAINT CK_Promotion_Date CHECK ([EndDate] >= [StartDate])
    );
END;

-- 20. PromotionRule
IF OBJECT_ID(N'dbo.PromotionRule', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PromotionRule (
        RuleID         INT            IDENTITY(1,1) NOT NULL,
        PromotionID    INT            NOT NULL,
        DiscountType   VARCHAR(20)    NOT NULL,
        DiscountValue  DECIMAL(18, 2) NOT NULL,
        MaxDiscount    DECIMAL(18, 2) NULL,
        MinTickets     INT            NULL,
        MinOrderAmount DECIMAL(18, 2) NULL,
        [DayOfWeek]    TINYINT        NULL,
        StartTime      TIME(7)        NULL,
        EndTime        TIME(7)        NULL,
        CONSTRAINT PK_PromotionRule PRIMARY KEY CLUSTERED (RuleID),
        CONSTRAINT CK_PromotionRule_Dow CHECK ([DayOfWeek] IS NULL OR ([DayOfWeek] >= 1 AND [DayOfWeek] <= 7)),
        CONSTRAINT CK_PromotionRule_Time CHECK (([StartTime] IS NULL AND [EndTime] IS NULL) OR ([StartTime] IS NOT NULL AND [EndTime] IS NOT NULL AND [EndTime] > [StartTime])),
        CONSTRAINT CK_PromotionRule_Type CHECK ([DiscountType] = 'FIXED_PRICE' OR [DiscountType] = 'FIXED' OR [DiscountType] = 'PERCENT'),
        CONSTRAINT CK_PromotionRule_Value CHECK ([DiscountValue] > 0),
        CONSTRAINT FK_PromotionRule_Promotion FOREIGN KEY (PromotionID) REFERENCES dbo.Promotion (PromotionID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_PromotionRule_Promotion' AND object_id = OBJECT_ID(N'dbo.PromotionRule'))
    CREATE NONCLUSTERED INDEX IX_PromotionRule_Promotion ON dbo.PromotionRule (PromotionID);

-- 21. Voucher
IF OBJECT_ID(N'dbo.Voucher', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Voucher (
        VoucherID          INT          IDENTITY(1,1) NOT NULL,
        Code               VARCHAR(30)  NOT NULL,
        PromotionID        INT          NOT NULL,
        MaxUses            INT          NOT NULL,
        UsedCount          INT          NOT NULL CONSTRAINT DF_Voucher_UsedCount DEFAULT ((0)),
        ExpiresAt          DATETIME2(7) NOT NULL,
        IsActive           BIT          NOT NULL CONSTRAINT DF_Voucher_IsActive DEFAULT ((1)),
        MaxUsesPerCustomer INT          NULL,
        CONSTRAINT PK_Voucher PRIMARY KEY CLUSTERED (VoucherID),
        CONSTRAINT UQ_Voucher_Code UNIQUE (Code),
        CONSTRAINT CK_Voucher_MaxUses CHECK ([MaxUses] > 0),
        CONSTRAINT CK_Voucher_MaxUsesPerCustomer CHECK ([MaxUsesPerCustomer] IS NULL OR [MaxUsesPerCustomer] > 0),
        CONSTRAINT CK_Voucher_Used CHECK ([UsedCount] >= 0 AND [UsedCount] <= [MaxUses]),
        CONSTRAINT FK_Voucher_Promotion FOREIGN KEY (PromotionID) REFERENCES dbo.Promotion (PromotionID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Voucher_Promotion' AND object_id = OBJECT_ID(N'dbo.Voucher'))
    CREATE NONCLUSTERED INDEX IX_Voucher_Promotion ON dbo.Voucher (PromotionID);

-- 22. VoucherUsage
IF OBJECT_ID(N'dbo.VoucherUsage', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.VoucherUsage (
        UsageID        INT            IDENTITY(1,1) NOT NULL,
        VoucherID      INT            NOT NULL,
        CustomerID     INT            NULL,
        BookingID      INT            NOT NULL,
        DiscountAmount DECIMAL(18, 2) NOT NULL,
        UsedAt         DATETIME2(7)   NOT NULL CONSTRAINT DF_VoucherUsage_UsedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_VoucherUsage PRIMARY KEY CLUSTERED (UsageID),
        CONSTRAINT UQ_VoucherUsage_VoucherBooking UNIQUE (VoucherID, BookingID),
        CONSTRAINT CK_VoucherUsage_Amount CHECK ([DiscountAmount] >= 0),
        CONSTRAINT FK_VoucherUsage_Voucher FOREIGN KEY (VoucherID) REFERENCES dbo.Voucher (VoucherID),
        CONSTRAINT FK_VoucherUsage_Customer FOREIGN KEY (CustomerID) REFERENCES dbo.Customer (CustomerID),
        CONSTRAINT FK_VoucherUsage_Booking FOREIGN KEY (BookingID) REFERENCES dbo.Booking (BookingID)
    );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_VoucherUsage_Booking' AND object_id = OBJECT_ID(N'dbo.VoucherUsage'))
    CREATE NONCLUSTERED INDEX IX_VoucherUsage_Booking ON dbo.VoucherUsage (BookingID);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_VoucherUsage_Customer' AND object_id = OBJECT_ID(N'dbo.VoucherUsage'))
    CREATE NONCLUSTERED INDEX IX_VoucherUsage_Customer ON dbo.VoucherUsage (CustomerID, UsedAt);
