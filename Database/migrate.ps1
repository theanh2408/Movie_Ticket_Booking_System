<#
.SYNOPSIS
    Vibe Cinema SQL Server Migration Runner (Database-First).

.DESCRIPTION
    Applies ordered, transactional SQL migration scripts from Database/Migrations
    and tracks applied versions with SHA-256 checksums in dbo.SchemaMigrations.
    Supports both fresh database provisioning (-CreateDatabase) and existing
    databases (-BaselineExisting or idempotent verification).

.EXAMPLE
    .\Database\migrate.ps1 -Status
    .\Database\migrate.ps1 -Server "localhost\SQLEXPRESS" -Database "Movie_Ticket_Booking_System"
    .\Database\migrate.ps1 -Server "localhost\SQLEXPRESS" -Database "Movie_Ticket_Booking_System_Dev" -CreateDatabase
    .\Database\migrate.ps1 -DryRun
#>
[CmdletBinding()]
param(
    [string]$Server = "localhost\SQLEXPRESS",
    [string]$Database = "Movie_Ticket_Booking_System",
    [string]$Username = "",
    [string]$Password = "",
    [string]$MigrationsPath = "",
    [switch]$CreateDatabase,
    [switch]$BaselineExisting,
    [switch]$Status,
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($MigrationsPath)) {
    $MigrationsPath = Join-Path $PSScriptRoot "Migrations"
}

# --- Production Guardrail ---
if ($env:ASPNETCORE_ENVIRONMENT -ieq "Production" -or $Database -match "(?i)(^|[_-])prod(uction)?($|[_-])") {
    Write-Error "BLOCKED: Refusing to run migrations against a Production environment or database ('$Database')."
    exit 2
}

if (-not (Test-Path -LiteralPath $MigrationsPath)) {
    Write-Error "Migrations directory not found: $MigrationsPath"
    exit 1
}

function Build-ConnectionString {
    param([string]$TargetServer, [string]$TargetDb, [string]$User, [string]$Pass)
    $builder = New-Object System.Data.SqlClient.SqlConnectionStringBuilder
    $builder["Data Source"] = $TargetServer
    $builder["Initial Catalog"] = $TargetDb
    $builder["TrustServerCertificate"] = $true
    $builder["Connect Timeout"] = 15
    if ([string]::IsNullOrWhiteSpace($User)) {
        $builder["Integrated Security"] = $true
    } else {
        $builder["Integrated Security"] = $false
        $builder["User ID"] = $User
        $builder["Password"] = $Pass
    }
    return $builder.ConnectionString
}

function Get-NormalizedSha256 {
    param([string]$FilePath)
    $raw = [System.IO.File]::ReadAllText($FilePath, [System.Text.Encoding]::UTF8)
    $normalized = $raw.Replace("`r`n", "`n").Replace("`r", "`n")
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($normalized)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash($bytes)
        return ([System.BitConverter]::ToString($hash)).Replace("-", "").ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Split-SqlBatches {
    param([string]$SqlText)
    $normalized = $SqlText.Replace("`r`n", "`n").Replace("`r", "`n")
    $parts = [System.Text.RegularExpressions.Regex]::Split(
        $normalized,
        "(?im)^\s*GO\s*(?:--.*)?$"
    )
    $batches = New-Object System.Collections.Generic.List[string]
    foreach ($p in $parts) {
        if (-not [string]::IsNullOrWhiteSpace($p)) {
            $batches.Add($p.Trim())
        }
    }
    return $batches
}

# 1. Optionally create database if missing
if ($CreateDatabase -and -not $Status -and -not $DryRun) {
    $masterConnStr = Build-ConnectionString -TargetServer $Server -TargetDb "master" -User $Username -Pass $Password
    $masterConn = New-Object System.Data.SqlClient.SqlConnection $masterConnStr
    try {
        $masterConn.Open()
        $checkCmd = $masterConn.CreateCommand()
        $checkCmd.CommandText = "SELECT DB_ID(@dbName)"
        [void]$checkCmd.Parameters.AddWithValue("@dbName", $Database)
        $dbId = $checkCmd.ExecuteScalar()
        if ($dbId -is [System.DBNull] -or $null -eq $dbId) {
            if ($Database -notmatch "^[A-Za-z0-9_]+$") {
                throw "Invalid database name '$Database'. Only letters, digits, and underscores are allowed with -CreateDatabase."
            }
            Write-Host "[CREATE] Creating database [$Database] on $Server ..." -ForegroundColor Cyan
            $createCmd = $masterConn.CreateCommand()
            $createCmd.CommandText = "CREATE DATABASE [$Database];"
            [void]$createCmd.ExecuteNonQuery()
        }
    } finally {
        $masterConn.Dispose()
    }
}

# 2. Load migration files sorted lexicographically (000_, 001_, 002_, ...)
$migrationFiles = @(Get-ChildItem -LiteralPath $MigrationsPath -Filter "*.sql" -File | Sort-Object Name)
if ($migrationFiles.Count -eq 0) {
    Write-Warning "No .sql migration files found in $MigrationsPath."
    exit 0
}

# 3. Connect to target database
$connStr = Build-ConnectionString -TargetServer $Server -TargetDb $Database -User $Username -Pass $Password
$conn = New-Object System.Data.SqlClient.SqlConnection $connStr

try {
    $conn.Open()

    # Ensure required SQL Server SET options (needed for filtered indexes)
    $setCmd = $conn.CreateCommand()
    $setCmd.CommandText = "SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET XACT_ABORT ON;"
    [void]$setCmd.ExecuteNonQuery()

    # Ensure dbo.SchemaMigrations exists (unless -Status/-DryRun on a DB without it yet)
    $hasHistoryCmd = $conn.CreateCommand()
    $hasHistoryCmd.CommandText = "SELECT OBJECT_ID(N'dbo.SchemaMigrations', N'U')"
    $historyObjId = $hasHistoryCmd.ExecuteScalar()
    $historyExists = -not ($historyObjId -is [System.DBNull] -or $null -eq $historyObjId)

    if (-not $historyExists -and -not $Status -and -not $DryRun) {
        Write-Host "[INIT] Creating tracking table dbo.SchemaMigrations ..." -ForegroundColor Cyan
        $initCmd = $conn.CreateCommand()
        $initCmd.CommandText = @"
CREATE TABLE dbo.SchemaMigrations (
    MigrationId  NVARCHAR(150) NOT NULL CONSTRAINT PK_SchemaMigrations PRIMARY KEY,
    Checksum     CHAR(64)      NOT NULL,
    AppliedAtUtc DATETIME2(3)  NOT NULL CONSTRAINT DF_SchemaMigrations_AppliedAtUtc DEFAULT (SYSUTCDATETIME()),
    AppliedBy    NVARCHAR(128) NOT NULL CONSTRAINT DF_SchemaMigrations_AppliedBy DEFAULT (SUSER_SNAME()),
    ExecutionMs  INT           NOT NULL
);
"@
        [void]$initCmd.ExecuteNonQuery()
        $historyExists = $true
    }

    # Read applied migrations
    $applied = @{}
    if ($historyExists) {
        $readCmd = $conn.CreateCommand()
        $readCmd.CommandText = "SELECT MigrationId, Checksum, AppliedAtUtc, ExecutionMs FROM dbo.SchemaMigrations ORDER BY MigrationId;"
        $reader = $readCmd.ExecuteReader()
        try {
            while ($reader.Read()) {
                $id = $reader.GetString(0)
                $applied[$id] = [PSCustomObject]@{
                    MigrationId  = $id
                    Checksum     = $reader.GetString(1).Trim()
                    AppliedAtUtc = $reader.GetDateTime(2)
                    ExecutionMs  = $reader.GetInt32(3)
                }
            }
        } finally {
            $reader.Close()
        }
    }

    # Verify checksums for already-applied migrations & identify pending ones
    $pending = New-Object System.Collections.Generic.List[object]
    $checksumErrors = New-Object System.Collections.Generic.List[string]

    foreach ($file in $migrationFiles) {
        $id = $file.Name
        $checksum = Get-NormalizedSha256 -FilePath $file.FullName
        if ($applied.ContainsKey($id)) {
            $recorded = $applied[$id]
            if ($recorded.Checksum -ne $checksum) {
                $checksumErrors.Add("CHECKSUM MISMATCH for '$id': DB=$($recorded.Checksum), Disk=$checksum")
            }
        } else {
            $pending.Add([PSCustomObject]@{
                MigrationId = $id
                FullName    = $file.FullName
                Checksum    = $checksum
            })
        }
    }

    if ($Status) {
        Write-Host ""
        Write-Host "Database : $Server / $Database" -ForegroundColor Cyan
        Write-Host "Migrations Path : $MigrationsPath"
        Write-Host ""
        foreach ($file in $migrationFiles) {
            $id = $file.Name
            $checksum = Get-NormalizedSha256 -FilePath $file.FullName
            if ($applied.ContainsKey($id)) {
                $rec = $applied[$id]
                $state = if ($rec.Checksum -eq $checksum) { "APPLIED" } else { "DRIFT!" }
                $color = if ($state -eq "APPLIED") { "Green" } else { "Red" }
                Write-Host ("  [{0,-7}] {1}  (at {2:yyyy-MM-dd HH:mm:ss}Z, {3} ms)" -f $state, $id, $rec.AppliedAtUtc, $rec.ExecutionMs) -ForegroundColor $color
            } else {
                Write-Host ("  [{0,-7}] {1}" -f "PENDING", $id) -ForegroundColor Yellow
            }
        }
        Write-Host ""
        if ($checksumErrors.Count -gt 0) {
            foreach ($e in $checksumErrors) { Write-Error $e }
            exit 3
        }
        exit 0
    }

    if ($checksumErrors.Count -gt 0) {
        foreach ($e in $checksumErrors) { Write-Error $e }
        Write-Error "Aborting: One or more previously applied migration files were modified on disk."
        exit 3
    }

    if ($pending.Count -eq 0) {
        Write-Host "[OK] Database '$Database' is up to date ($($applied.Count) migrations applied, 0 pending)." -ForegroundColor Green
        exit 0
    }

    if ($DryRun) {
        Write-Host "[DRY-RUN] Pending migrations for '$Database' ($($pending.Count)):" -ForegroundColor Yellow
        foreach ($m in $pending) {
            Write-Host "  - $($m.MigrationId)" -ForegroundColor Yellow
        }
        exit 0
    }

    # Optional: Stamp 000_baseline_schema.sql on an existing DB without executing it
    if ($BaselineExisting) {
        $baseline = $pending | Where-Object { $_.MigrationId -like "000_*" } | Select-Object -First 1
        if ($null -ne $baseline) {
            $verifyCmd = $conn.CreateCommand()
            $verifyCmd.CommandText = @"
SELECT COUNT(*) FROM sys.tables
WHERE name IN (N'Account', N'Booking', N'Movie', N'Payment', N'Ticket') AND is_ms_shipped = 0;
"@
            $coreCount = [int]$verifyCmd.ExecuteScalar()
            if ($coreCount -lt 5) {
                throw "Cannot use -BaselineExisting: core Vibe Cinema tables were not found ($coreCount/5). Run without -BaselineExisting on a new database."
            }
            $stampCmd = $conn.CreateCommand()
            $stampCmd.CommandText = @"
INSERT INTO dbo.SchemaMigrations (MigrationId, Checksum, ExecutionMs)
VALUES (@id, @checksum, 0);
"@
            [void]$stampCmd.Parameters.AddWithValue("@id", $baseline.MigrationId)
            [void]$stampCmd.Parameters.AddWithValue("@checksum", $baseline.Checksum)
            [void]$stampCmd.ExecuteNonQuery()
            Write-Host "[BASELINE] Stamped $($baseline.MigrationId) on existing database '$Database'." -ForegroundColor Cyan
            [void]$pending.Remove($baseline)
        }
    }

    # Apply each pending migration inside its own transaction
    $appliedNow = 0
    foreach ($m in $pending) {
        Write-Host "[APPLY] $($m.MigrationId) ..." -ForegroundColor Cyan
        $sqlText = [System.IO.File]::ReadAllText($m.FullName, [System.Text.Encoding]::UTF8)
        $batches = Split-SqlBatches -SqlText $sqlText

        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $tx = $conn.BeginTransaction()
        try {
            foreach ($batch in $batches) {
                $cmd = $conn.CreateCommand()
                $cmd.Transaction = $tx
                $cmd.CommandTimeout = 120
                $cmd.CommandText = $batch
                [void]$cmd.ExecuteNonQuery()
            }

            $sw.Stop()
            $recCmd = $conn.CreateCommand()
            $recCmd.Transaction = $tx
            $recCmd.CommandText = @"
INSERT INTO dbo.SchemaMigrations (MigrationId, Checksum, ExecutionMs)
VALUES (@id, @checksum, @ms);
"@
            [void]$recCmd.Parameters.AddWithValue("@id", $m.MigrationId)
            [void]$recCmd.Parameters.AddWithValue("@checksum", $m.Checksum)
            [void]$recCmd.Parameters.AddWithValue("@ms", [int]$sw.ElapsedMilliseconds)
            [void]$recCmd.ExecuteNonQuery()

            $tx.Commit()
            $appliedNow++
            Write-Host "  -> OK ($($sw.ElapsedMilliseconds) ms)" -ForegroundColor Green
        } catch {
            $sw.Stop()
            try {
                if ($null -ne $tx.Connection) {
                    $tx.Rollback()
                }
            } catch {
                # Transaction may already be rolled back by XACT_ABORT
            }
            Write-Error "FAILED migration '$($m.MigrationId)': $($_.Exception.Message)"
            exit 1
        } finally {
            $tx.Dispose()
        }
    }

    Write-Host "[DONE] Applied $appliedNow migration(s) to '$Database'." -ForegroundColor Green
    exit 0
} finally {
    $conn.Dispose()
}
