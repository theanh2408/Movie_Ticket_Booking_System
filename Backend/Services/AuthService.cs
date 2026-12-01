using System.Data;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Backend.Constants;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using MovieTicketBooking.Api.Data;
using MovieTicketBooking.Api.DTOs;

namespace MovieTicketBooking.Api.Services;

public class AuthService
{
    private readonly DbConnectionFactory _connectionFactory;
    private readonly IConfiguration _configuration;

    public AuthService(
        DbConnectionFactory connectionFactory,
        IConfiguration configuration)
    {
        _connectionFactory = connectionFactory;
        _configuration = configuration;
    }

    public async Task<(bool Success, string Message, object? User)>
        RegisterAsync(RegisterRequest request)
    {
        var normalizedFullName = RegisterRequest.NormalizeFullName(request.FullName);
        var normalizedPhone = request.Phone.Trim();
        var normalizedEmail = RegisterRequest.NormalizeEmail(request.Email);
        var normalizedGender = string.IsNullOrWhiteSpace(request.Gender)
            ? null
            : request.Gender.Trim();

        await using var connection =
            _connectionFactory.CreateConnection();

        await connection.OpenAsync();

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable);

        try
        {
            const string checkSql = """
                SELECT TOP 1 1
                FROM dbo.Account WITH (UPDLOCK, HOLDLOCK)
                WHERE Email = @Email OR Phone = @Phone;
                """;

            await using (var checkCommand =
                new SqlCommand(checkSql, connection, tx))
            {
                checkCommand.Parameters.Add("@Email", SqlDbType.NVarChar, 255).Value = normalizedEmail;
                checkCommand.Parameters.Add("@Phone", SqlDbType.NVarChar, 20).Value = normalizedPhone;

                var existing = await checkCommand.ExecuteScalarAsync();
                if (existing != null && existing != DBNull.Value)
                {
                    await tx.RollbackAsync();
                    return (false, "Email hoặc số điện thoại đã tồn tại.", null);
                }
            }

            var passwordHash = BCrypt.Net.BCrypt.HashPassword(
                request.Password);

            const string insertSql = """
                INSERT INTO dbo.Account
                    (FullName, Phone, Email, DOB, Gender, PasswordHash, Role, Status)
                OUTPUT
                    INSERTED.UserID,
                    INSERTED.FullName,
                    INSERTED.Phone,
                    INSERTED.Email,
                    INSERTED.DOB,
                    INSERTED.Gender,
                    INSERTED.Role,
                    INSERTED.Status
                VALUES
                    (@FullName, @Phone, @Email, @DOB, @Gender,
                     @PasswordHash, @Role, @Status);
                """;

            int registeredUserId;
            string? fullName;
            string? phone;
            string? email;
            DateTime? dob;
            string? gender;
            string? role;
            string? status;

            await using (var insertCommand =
                new SqlCommand(insertSql, connection, tx))
            {
                insertCommand.Parameters.Add("@FullName", SqlDbType.NVarChar, 100).Value = normalizedFullName;
                insertCommand.Parameters.Add("@Phone", SqlDbType.NVarChar, 20).Value = normalizedPhone;
                insertCommand.Parameters.Add("@Email", SqlDbType.NVarChar, 255).Value = normalizedEmail;
                insertCommand.Parameters.Add("@DOB", SqlDbType.Date).Value =
                    (object?)request.Dob?.Date ?? DBNull.Value;
                insertCommand.Parameters.Add("@Gender", SqlDbType.NVarChar, 20).Value =
                    (object?)normalizedGender ?? DBNull.Value;
                insertCommand.Parameters.Add("@PasswordHash", SqlDbType.NVarChar, 255).Value = passwordHash;
                insertCommand.Parameters.Add("@Role", SqlDbType.NVarChar, 50).Value = "CUSTOMER";
                insertCommand.Parameters.Add("@Status", SqlDbType.NVarChar, 50).Value = AccountStatus.Active;

                await using var reader =
                    await insertCommand.ExecuteReaderAsync();

                if (!await reader.ReadAsync())
                {
                    throw new InvalidOperationException(
                        "Could not retrieve the registered account.");
                }

                registeredUserId = Convert.ToInt32(reader["UserID"]);
                fullName = reader["FullName"] as string;
                phone = reader["Phone"] as string;
                email = reader["Email"] as string;
                dob = reader["DOB"] == DBNull.Value
                    ? (DateTime?)null
                    : Convert.ToDateTime(reader["DOB"]);
                gender = reader["Gender"] == DBNull.Value
                    ? null
                    : reader["Gender"] as string;
                role = reader["Role"] as string;
                status = reader["Status"] as string;
            }

            const string insertCustomerSql = """
                INSERT INTO dbo.Customer (UserID)
                OUTPUT INSERTED.CustomerID
                VALUES (@UserID);
                """;

            await using var customerCommand = new SqlCommand(
                insertCustomerSql, connection, tx);
            customerCommand.Parameters.Add("@UserID", SqlDbType.Int).Value = registeredUserId;
            var registeredCustomerId = Convert.ToInt32(await customerCommand.ExecuteScalarAsync());

            await tx.CommitAsync();

            var user = new
            {
                userId = registeredUserId,
                customerId = registeredCustomerId,
                fullName,
                phone,
                email,
                dob,
                gender,
                role,
                status
            };

            return (true, "Đăng ký tài khoản thành công.", user);
        }
        catch
        {
            if (tx.Connection != null)
            {
                await tx.RollbackAsync();
            }
            throw;
        }
    }

    public async Task<(
        string Token,
        object User,
        int ExpiresIn,
        bool IsLocked
    )?> LoginAsync(LoginRequest request)
    {
        await using var connection =
            _connectionFactory.CreateConnection();

        await connection.OpenAsync();

        const string sql = """
            SELECT a.UserID, a.FullName, a.Email, a.PasswordHash, a.Role, a.Status,
                   c.CustomerID,
                   COALESCE(m.CinemaID, s.CinemaID) AS CinemaID
            FROM dbo.Account a
            LEFT JOIN dbo.Customer c ON a.UserID = c.UserID
            LEFT JOIN dbo.Manager m ON a.UserID = m.UserID
            LEFT JOIN dbo.Staff s ON a.UserID = s.UserID
            WHERE a.Email = @Email;
            """;

        await using var command =
            new SqlCommand(sql, connection);

        command.Parameters.Add("@Email", SqlDbType.NVarChar, 255).Value =
            request.Email.Trim().ToLowerInvariant();

        await using var reader =
            await command.ExecuteReaderAsync();

        if (!await reader.ReadAsync())
        {
            return null;
        }

        var passwordHash = reader["PasswordHash"] as string;

        if (string.IsNullOrEmpty(passwordHash) ||
            !Backend.Common.PasswordHasher.Verify(
                request.Password, passwordHash))
        {
            return null;
        }

        var accountStatus = reader["Status"] as string ?? string.Empty;

        if (!string.Equals(accountStatus, AccountStatus.Active, StringComparison.OrdinalIgnoreCase))
        {
            return (string.Empty, new { }, 0, true);
        }

        var userId = Convert.ToInt32(reader["UserID"]);
        var customerId = reader["CustomerID"] == DBNull.Value
            ? (int?)null
            : Convert.ToInt32(reader["CustomerID"]);
        var cinemaId = reader["CinemaID"] == DBNull.Value
            ? (int?)null
            : Convert.ToInt32(reader["CinemaID"]);
        var fullName = reader["FullName"] as string;
        var email = reader["Email"] as string ?? "";
        var role = reader["Role"] as string ?? "CUSTOMER";

        var key = _configuration["Jwt:Key"];

        if (string.IsNullOrWhiteSpace(key))
        {
            throw new InvalidOperationException(
                "JWT key is missing. Set Jwt:Key via user-secrets or the Jwt__Key environment variable.");
        }

        var issuer = _configuration["Jwt:Issuer"];
        var audience = _configuration["Jwt:Audience"];

        var expiresMinutes = int.Parse(
            _configuration["Jwt:ExpiresMinutes"] ?? "60");

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId.ToString()),
            new("sub", userId.ToString()),
            new(ClaimTypes.Name, fullName ?? ""),
            new(ClaimTypes.Email, email),
            new(ClaimTypes.Role, role),
            new("role", role)
        };

        if (customerId.HasValue)
        {
            claims.Add(new Claim("customerId", customerId.Value.ToString()));
        }

        if (cinemaId.HasValue)
        {
            claims.Add(new Claim("cinemaId", cinemaId.Value.ToString()));
        }

        var signingKey = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(key));

        var credentials = new SigningCredentials(
            signingKey,
            SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(expiresMinutes),
            signingCredentials: credentials);

        var user = new
        {
            userId,
            customerId,
            cinemaId,
            fullName,
            email,
            role,
            status = AccountStatus.Active
        };

        return (
            new JwtSecurityTokenHandler().WriteToken(token),
            user,
            expiresMinutes * 60,
            false
        );
    }

    public async Task<bool> UpdateProfileAsync(
        int userId,
        UpdateProfileRequest request)
    {
        await using var connection = _connectionFactory.CreateConnection();
        await connection.OpenAsync();

        const string sql = """
            UPDATE dbo.Account
            SET FullName = @FullName,
                Phone = @Phone,
                DOB = @DOB,
                Gender = @Gender
            WHERE UserID = @UserID
              AND Status = @ActiveStatus;
            """;

        await using var command = new SqlCommand(sql, connection);

        var normalizedFullName = RegisterRequest.NormalizeFullName(request.FullName);

        command.Parameters.Add("@FullName", SqlDbType.NVarChar, 100)
            .Value = normalizedFullName;

        command.Parameters.Add("@Phone", SqlDbType.NVarChar, 20)
            .Value = request.Phone.Trim();

        command.Parameters.Add("@DOB", SqlDbType.Date)
            .Value = request.Dob.HasValue
                ? request.Dob.Value.Date
                : DBNull.Value;

        command.Parameters.Add("@Gender", SqlDbType.NVarChar, 20)
            .Value = string.IsNullOrWhiteSpace(request.Gender)
                ? DBNull.Value
                : request.Gender.Trim();

        command.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@ActiveStatus", SqlDbType.NVarChar, 50).Value = AccountStatus.Active;

        int rowsAffected = await command.ExecuteNonQueryAsync();

        return rowsAffected > 0;
    }

    public async Task<bool?> ChangePasswordAsync(
        int userId,
        string currentPassword,
        string newPassword)
    {
        await using var connection =
            _connectionFactory.CreateConnection();

        await connection.OpenAsync();

        const string sql = """
            SELECT PasswordHash
            FROM dbo.Account
            WHERE UserID = @UserID
              AND Status = @ActiveStatus;
            """;

        string? passwordHash;

        await using (var command = new SqlCommand(sql, connection))
        {
            command.Parameters.Add("@UserID", SqlDbType.Int)
                .Value = userId;
            command.Parameters.Add("@ActiveStatus", SqlDbType.NVarChar, 50)
                .Value = AccountStatus.Active;

            var result = await command.ExecuteScalarAsync();

            if (result == null || result == DBNull.Value)
            {
                return null;
            }

            passwordHash = result as string;
        }

        if (string.IsNullOrWhiteSpace(passwordHash) ||
            !BCrypt.Net.BCrypt.Verify(currentPassword, passwordHash))
        {
            return false;
        }

        var newPasswordHash =
            BCrypt.Net.BCrypt.HashPassword(newPassword);

        const string updateSql = """
            UPDATE dbo.Account
            SET PasswordHash = @PasswordHash
            WHERE UserID = @UserID
              AND Status = @ActiveStatus;
            """;

        await using var updateCommand =
            new SqlCommand(updateSql, connection);

        updateCommand.Parameters.Add(
            "@PasswordHash", SqlDbType.NVarChar, 255)
            .Value = newPasswordHash;

        updateCommand.Parameters.Add("@UserID", SqlDbType.Int)
            .Value = userId;
        updateCommand.Parameters.Add("@ActiveStatus", SqlDbType.NVarChar, 50)
            .Value = AccountStatus.Active;

        return await updateCommand.ExecuteNonQueryAsync() > 0;
    }

    public async Task<object?> GetProfileAsync(int userId)
    {
        await using var connection =
            _connectionFactory.CreateConnection();

        await connection.OpenAsync();

        const string sql = """
            SELECT a.UserID, a.FullName, a.Phone, a.Email, a.DOB, a.Gender, a.Role, a.Status, c.CustomerID
            FROM dbo.Account a
            LEFT JOIN dbo.Customer c ON a.UserID = c.UserID
            WHERE a.UserID = @UserID
              AND a.Status = @ActiveStatus;
            """;

        await using var command = new SqlCommand(sql, connection);

        command.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
        command.Parameters.Add("@ActiveStatus", SqlDbType.NVarChar, 50).Value = AccountStatus.Active;

        await using var reader = await command.ExecuteReaderAsync();

        if (!await reader.ReadAsync())
        {
            return null;
        }

        var customerId = reader["CustomerID"] == DBNull.Value
            ? (int?)null
            : Convert.ToInt32(reader["CustomerID"]);

        var status = reader["Status"] as string ?? AccountStatus.Active;

        return new
        {
            userId = Convert.ToInt32(reader["UserID"]),
            customerId,
            fullName = reader["FullName"] as string,
            phone = reader["Phone"] == DBNull.Value
                ? null
                : reader["Phone"] as string,
            email = reader["Email"] as string,
            dob = reader["DOB"] == DBNull.Value
                ? (DateTime?)null
                : Convert.ToDateTime(reader["DOB"]),
            gender = reader["Gender"] == DBNull.Value
                ? null
                : reader["Gender"] as string,
            role = reader["Role"] as string,
            status
        };
    }
}
