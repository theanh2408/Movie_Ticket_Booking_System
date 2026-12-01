-- ============================================================================
-- Migration: 002_add_payment_processed_by_user.sql
-- Purpose  : Track staff/user account that processed a Payment transaction
--            (used by Staff quarterly revenue & ticket reporting).
-- ============================================================================

IF COL_LENGTH(N'dbo.Payment', N'ProcessedByUserID') IS NULL
BEGIN
    ALTER TABLE dbo.Payment ADD ProcessedByUserID INT NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = N'FK_Payment_ProcessedByAccount'
      AND parent_object_id = OBJECT_ID(N'dbo.Payment')
)
BEGIN
    ALTER TABLE dbo.Payment
        ADD CONSTRAINT FK_Payment_ProcessedByAccount
        FOREIGN KEY (ProcessedByUserID) REFERENCES dbo.Account (UserID)
        ON DELETE SET NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = N'IX_Payment_ProcessedByUserID'
      AND object_id = OBJECT_ID(N'dbo.Payment')
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Payment_ProcessedByUserID
        ON dbo.Payment (ProcessedByUserID);
END;
