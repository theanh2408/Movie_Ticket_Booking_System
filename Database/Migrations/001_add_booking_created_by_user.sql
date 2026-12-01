-- ============================================================================
-- Migration: 001_add_booking_created_by_user.sql
-- Purpose  : Track counter/POS account that created a Booking.
-- ============================================================================

IF COL_LENGTH(N'dbo.Booking', N'CreatedByUserID') IS NULL
BEGIN
    ALTER TABLE dbo.Booking ADD CreatedByUserID INT NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = N'FK_Booking_CreatedByAccount'
      AND parent_object_id = OBJECT_ID(N'dbo.Booking')
)
BEGIN
    ALTER TABLE dbo.Booking
        ADD CONSTRAINT FK_Booking_CreatedByAccount
        FOREIGN KEY (CreatedByUserID) REFERENCES dbo.Account (UserID)
        ON DELETE SET NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Booking_CreatedByUserID'
      AND object_id = OBJECT_ID(N'dbo.Booking')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Booking_CreatedByUserID
        ON dbo.Booking (CreatedByUserID);
END;
