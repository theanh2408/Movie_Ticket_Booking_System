using System.Net.Http.Headers;
using System.Text.RegularExpressions;
using Backend.Data;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Backend.Tests.Integration;

[CollectionDefinition(IntegrationCollection.Name)]
public sealed class IntegrationCollection : ICollectionFixture<IntegrationTestFixture>
{
    public const string Name = "Integration";
}

public sealed class IntegrationTestFixture : IAsyncLifetime
{
    private const string TestDatabaseName = "Movie_Ticket_Booking_System_IntTest";
    private readonly string _server;

    public string ConnectionString { get; }
    public WebApplicationFactory<Program> Factory { get; private set; } = null!;

    public IntegrationTestFixture()
    {
        _server = Environment.GetEnvironmentVariable("VIBECINEMA_TEST_SERVER") ?? @"localhost\SQLEXPRESS";
        ConnectionString = $"Server={_server};Database={TestDatabaseName};Integrated Security=True;TrustServerCertificate=True;MultipleActiveResultSets=True;";
    }

    public async Task InitializeAsync()
    {
        await RecreateTestDatabaseWithMigrationsAsync();

        Factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Development");
                builder.UseSetting("ConnectionStrings:DefaultConnection", ConnectionString);
                builder.UseSetting("Seed:Enabled", "false");
                builder.UseSetting("Booking:BookingCutoffMinutes", "10");
                builder.UseSetting("Booking:OrphanRuleEnabled", "true");
                builder.UseSetting("Booking:OrphanRuleWaiveWhenAvailableSeatsAtMost", "2");
            });

        // Trigger host build early so any startup issue fails fast
        _ = Factory.Services;
    }

    public async Task DisposeAsync()
    {
        if (Factory != null)
        {
            await Factory.DisposeAsync();
        }

        SqlConnection.ClearAllPools();
        await DropTestDatabaseIfExistsAsync();
    }

    public HttpClient CreateAnonymousClient() => Factory.CreateClient();

    public HttpClient CreateAuthenticatedClient(Account account, int? cinemaId = null)
    {
        using var scope = Factory.Services.CreateScope();
        var tokens = scope.ServiceProvider.GetRequiredService<ITokenService>();
        var (token, _) = tokens.Create(account, cinemaId);

        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public async Task<T> ExecuteDbAsync<T>(Func<ApplicationDbContext, Task<T>> action)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await action(db);
    }

    public async Task ExecuteDbAsync(Func<ApplicationDbContext, Task> action)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await action(db);
    }

    public async Task ResetDatabaseAsync()
    {
        await using var conn = new SqlConnection(ConnectionString);
        await conn.OpenAsync();
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = @"
DELETE FROM dbo.VoucherUsage;
DELETE FROM dbo.Invoice_Detail;
DELETE FROM dbo.Invoice;
DELETE FROM dbo.BookingQR;
DELETE FROM dbo.Payment;
DELETE FROM dbo.Ticket;
DELETE FROM dbo.Booking;
DELETE FROM dbo.Voucher;
DELETE FROM dbo.PromotionRule;
DELETE FROM dbo.Promotion;
DELETE FROM dbo.Showtime_Seat;
DELETE FROM dbo.Showtime;
DELETE FROM dbo.Seat;
DELETE FROM dbo.Room;
DELETE FROM dbo.Movie_Genre;
DELETE FROM dbo.Movie;
DELETE FROM dbo.Genre;
DELETE FROM dbo.Staff;
DELETE FROM dbo.Manager;
DELETE FROM dbo.Customer;
DELETE FROM dbo.Cinema;
DELETE FROM dbo.Account;
";
        await cmd.ExecuteNonQueryAsync();
    }

    private async Task RecreateTestDatabaseWithMigrationsAsync()
    {
        await DropTestDatabaseIfExistsAsync();

        var masterConnStr = $"Server={_server};Database=master;Integrated Security=True;TrustServerCertificate=True;";
        await using (var master = new SqlConnection(masterConnStr))
        {
            await master.OpenAsync();
            await using var createCmd = master.CreateCommand();
            createCmd.CommandText = $"CREATE DATABASE [{TestDatabaseName}];";
            await createCmd.ExecuteNonQueryAsync();
        }

        var migrationsDir = LocateMigrationsDirectory();
        var files = Directory.GetFiles(migrationsDir, "*.sql")
            .OrderBy(Path.GetFileName, StringComparer.Ordinal)
            .ToList();

        if (files.Count == 0)
            throw new InvalidOperationException($"No SQL migration files found in {migrationsDir}");

        await using var conn = new SqlConnection(ConnectionString);
        await conn.OpenAsync();

        await using (var setCmd = conn.CreateCommand())
        {
            setCmd.CommandText = "SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;";
            await setCmd.ExecuteNonQueryAsync();
        }

        foreach (var file in files)
        {
            var sql = await File.ReadAllTextAsync(file);
            var batches = Regex.Split(sql.Replace("\r\n", "\n"), @"^\s*GO\s*(?:--.*)?$", RegexOptions.Multiline | RegexOptions.IgnoreCase);
            foreach (var batch in batches)
            {
                if (string.IsNullOrWhiteSpace(batch)) continue;
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = batch;
                await cmd.ExecuteNonQueryAsync();
            }
        }
    }

    private async Task DropTestDatabaseIfExistsAsync()
    {
        var masterConnStr = $"Server={_server};Database=master;Integrated Security=True;TrustServerCertificate=True;";
        await using var master = new SqlConnection(masterConnStr);
        await master.OpenAsync();
        await using var cmd = master.CreateCommand();
        cmd.CommandText = $@"
IF DB_ID(N'{TestDatabaseName}') IS NOT NULL
BEGIN
    ALTER DATABASE [{TestDatabaseName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    DROP DATABASE [{TestDatabaseName}];
END;";
        await cmd.ExecuteNonQueryAsync();
    }

    private static string LocateMigrationsDirectory()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null)
        {
            var candidate = Path.Combine(dir.FullName, "Database", "Migrations");
            if (Directory.Exists(candidate))
                return candidate;
            dir = dir.Parent;
        }

        throw new DirectoryNotFoundException("Could not locate Database/Migrations directory from test output path.");
    }
}
