using System.Text;
using Backend.Common;
using Backend.Constants;
using Backend.Data;
using Backend.Options;
using Backend.Repositories;
using Backend.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using MovieTicketBooking.Api.Data;
using MovieTicketBooking.Api.Services;

var builder = WebApplication.CreateBuilder(args);

// 1. Cấu hình giới hạn dung lượng upload Request Body (110MB) cho Kestrel & FormOptions
builder.Services.Configure<FormOptions>(options =>
{
    options.ValueLengthLimit = int.MaxValue;
    options.MultipartBodyLengthLimit = 110L * 1024 * 1024; // 110 MB
    options.MultipartHeadersLengthLimit = int.MaxValue;
});

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 110L * 1024 * 1024; // 110 MB
});

builder.Services.AddControllers();
builder.Services.AddMemoryCache();
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, CurrentUser>();
builder.Services.AddSwaggerWithJwt();

// 2. Cấu hình CORS
var allowedOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? Array.Empty<string>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .WithExposedHeaders("ETag");
    });
});

// 3. Đăng ký Options, Services, Repositories & BackgroundService
builder.Services.Configure<BookingOptions>(
    builder.Configuration.GetSection(BookingOptions.SectionName));
builder.Services.AddSingleton<DbConnectionFactory>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<IFileStorageService, FileStorageService>();
builder.Services.AddScoped<MovieRepository>();
builder.Services.AddScoped<IMovieRepository>(sp => sp.GetRequiredService<MovieRepository>());
builder.Services.AddScoped<MovieService>();
builder.Services.AddScoped<ISeatHoldService, SeatHoldService>();
builder.Services.AddScoped<PaymentService>();
builder.Services.AddScoped<MovieStatusService>();
builder.Services.AddScoped<ShowtimeStatusService>();
builder.Services.AddHostedService<StatusAutomationBackgroundService>();

// Admin / Manager / Staff Repositories & Services
builder.Services.AddScoped<IAccountRepository, AccountRepository>();
builder.Services.AddScoped<ICinemaRepository, CinemaRepository>();
builder.Services.AddScoped<IRoomRepository, RoomRepository>();
builder.Services.AddScoped<ISeatRepository, SeatRepository>();
builder.Services.AddScoped<IGenreRepository, GenreRepository>();
builder.Services.AddScoped<IShowtimeRepository, ShowtimeRepository>();
builder.Services.AddScoped<IPromotionRepository, PromotionRepository>();
builder.Services.AddScoped<IBookingRepository, BookingRepository>();
builder.Services.AddScoped<IPaymentRepository, PaymentRepository>();
builder.Services.AddScoped<IInvoiceRepository, InvoiceRepository>();
builder.Services.AddScoped<IStatisticsRepository, StatisticsRepository>();

builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<IAccountService, AccountService>();
builder.Services.AddScoped<IStaffService, StaffService>();
builder.Services.AddScoped<ICustomerService, CustomerService>();
builder.Services.AddScoped<ICinemaService, CinemaService>();
builder.Services.AddScoped<IRoomService, RoomService>();
builder.Services.AddScoped<ISeatService, SeatService>();
builder.Services.AddScoped<IGenreService, GenreService>();
builder.Services.AddScoped<IShowtimeService, ShowtimeService>();
builder.Services.AddScoped<IPromotionService, PromotionService>();
builder.Services.AddScoped<IBookingService, BookingService>();
builder.Services.AddScoped<ITicketCheckService, TicketCheckService>();
builder.Services.AddScoped<ICounterBookingService, CounterBookingService>();
builder.Services.AddScoped<IAdminPaymentService, AdminPaymentService>();
builder.Services.AddScoped<IInvoiceService, InvoiceService>();
builder.Services.AddScoped<IStatisticsService, StatisticsService>();

builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString("DefaultConnection")));

// 4. Cấu hình Authentication & JWT Bearer
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
{
    if (builder.Environment.IsDevelopment())
    {
        jwtKey = "MovieTicketBookingSystem_SuperSecretDevelopmentKey_2026_AtLeast32Bytes!";
    }
    else
    {
        throw new InvalidOperationException(
            "JWT key is missing. Set Jwt:Key via user-secrets or the Jwt__Key environment variable.");
    }
}

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters =
            new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = builder.Configuration["Jwt:Issuer"] ?? "MovieTicketBooking.Api",

                ValidateAudience = true,
                ValidAudience = builder.Configuration["Jwt:Audience"] ?? "MovieTicketBooking.Client",

                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(
                    Encoding.UTF8.GetBytes(jwtKey)),

                ClockSkew = TimeSpan.FromSeconds(30)
            };

        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async context =>
            {
                var principal = context.Principal;
                var userIdRaw = principal?.FindFirst("sub")?.Value
                    ?? principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                if (!int.TryParse(userIdRaw, out var userId))
                {
                    context.Fail("Token không hợp lệ");
                    return;
                }

                var accounts = context.HttpContext.RequestServices.GetRequiredService<IAccountRepository>();
                var state = await accounts.GetAuthStateAsync(userId, ct: context.HttpContext.RequestAborted);

                var tokenRole = principal?.FindFirst("role")?.Value
                    ?? principal?.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value;
                var tokenCinema = principal?.FindFirst("cinemaId")?.Value;

                if (state == null
                    || !string.Equals(state.Status, AccountStatus.Active, StringComparison.OrdinalIgnoreCase))
                {
                    context.HttpContext.Items["AuthFailureCode"] = "ACCOUNT_LOCKED";
                    context.HttpContext.Items["AuthFailureMessage"] =
                        "Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ quản trị viên.";
                    context.Fail("Tài khoản đã bị khóa hoặc ngừng hoạt động.");
                    return;
                }

                if (!string.Equals(state.Role, tokenRole, StringComparison.OrdinalIgnoreCase)
                    || tokenCinema != state.CinemaId?.ToString())
                {
                    context.HttpContext.Items["AuthFailureCode"] = "SESSION_INVALID";
                    context.HttpContext.Items["AuthFailureMessage"] =
                        "Phiên đăng nhập không còn hiệu lực, vui lòng đăng nhập lại.";
                    context.Fail("Phiên đăng nhập không còn hiệu lực, vui lòng đăng nhập lại");
                }
            },
            OnChallenge = async context =>
            {
                if (context.HttpContext.Items.TryGetValue("AuthFailureMessage", out var msgObj)
                    && msgObj is string msg)
                {
                    context.HandleResponse();
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    context.Response.ContentType = "application/json; charset=utf-8";
                    var code = context.HttpContext.Items["AuthFailureCode"] as string ?? "UNAUTHORIZED";
                    await context.Response.WriteAsJsonAsync(new
                    {
                        success = false,
                        code,
                        message = msg
                    });
                }
            }
        };
    });

builder.Services.AddAuthorization();

// 5. Đảm bảo thư mục wwwroot tồn tại trên server
var webRoot = builder.Environment.WebRootPath;
if (string.IsNullOrWhiteSpace(webRoot))
{
    webRoot = Path.Combine(builder.Environment.ContentRootPath, "wwwroot");
    builder.Environment.WebRootPath = webRoot;
}
if (!Directory.Exists(webRoot))
{
    Directory.CreateDirectory(webRoot);
}

var app = builder.Build();

// 6. Middleware Pipeline
app.UseMiddleware<ExceptionMiddleware>();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
app.UseCors("Frontend");

// Cấu hình Static Files cho phép xem ảnh poster và stream video trailer (.mp4, .webm, .mov)
var contentTypeProvider = new FileExtensionContentTypeProvider();
contentTypeProvider.Mappings[".webp"] = "image/webp";
contentTypeProvider.Mappings[".mp4"] = "video/mp4";
contentTypeProvider.Mappings[".webm"] = "video/webm";
contentTypeProvider.Mappings[".mov"] = "video/quicktime";

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(webRoot),
    RequestPath = "",
    ContentTypeProvider = contentTypeProvider
});

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

if (app.Configuration.GetValue<bool>("Seed:Enabled"))
{
    await DbSeeder.SeedAsync(app.Services);
}

app.Run();

public partial class Program { }
