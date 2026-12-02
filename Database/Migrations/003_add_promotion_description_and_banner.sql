-- ============================================================================
-- Migration: 003_add_promotion_description_and_banner.sql
-- Purpose  : Add optional Description and BannerUrl columns to dbo.Promotion
--            so Admin can provide rich descriptions and banner images for
--            Customer promotion discovery & detail pages.
-- ============================================================================

IF COL_LENGTH(N'dbo.Promotion', N'Description') IS NULL
BEGIN
    ALTER TABLE dbo.Promotion ADD Description NVARCHAR(2000) NULL;
END;

IF COL_LENGTH(N'dbo.Promotion', N'BannerUrl') IS NULL
BEGIN
    ALTER TABLE dbo.Promotion ADD BannerUrl NVARCHAR(500) NULL;
END;
