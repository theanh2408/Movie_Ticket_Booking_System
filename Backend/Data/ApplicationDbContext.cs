using System;
using System.Collections.Generic;
using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Data;

public partial class ApplicationDbContext : DbContext
{
    public ApplicationDbContext()
    {
    }

    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<Account> Accounts { get; set; }

    public virtual DbSet<Booking> Bookings { get; set; }

    public virtual DbSet<BookingQR> BookingQRs { get; set; }

    public virtual DbSet<Customer> Customers { get; set; }

    public virtual DbSet<Cinema> Cinemas { get; set; }

    public virtual DbSet<Genre> Genres { get; set; }

    public virtual DbSet<Invoice> Invoices { get; set; }

    public virtual DbSet<InvoiceDetail> InvoiceDetails { get; set; }

    public virtual DbSet<Manager> Managers { get; set; }

    public virtual DbSet<Movie> Movies { get; set; }

    public virtual DbSet<Payment> Payments { get; set; }

    public virtual DbSet<Promotion> Promotions { get; set; }

    public virtual DbSet<PromotionRule> PromotionRules { get; set; }

    public virtual DbSet<Room> Rooms { get; set; }

    public virtual DbSet<Seat> Seats { get; set; }

    public virtual DbSet<Showtime> Showtimes { get; set; }

    public virtual DbSet<ShowtimeSeat> ShowtimeSeats { get; set; }

    public virtual DbSet<Staff> Staffs { get; set; }

    public virtual DbSet<Ticket> Tickets { get; set; }

    public virtual DbSet<Voucher> Vouchers { get; set; }

    public virtual DbSet<VoucherUsage> VoucherUsages { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Account>(entity =>
        {
            entity.HasKey(e => e.UserId);

            entity.ToTable("Account");

            entity.Property(e => e.UserId).HasColumnName("UserID");
            entity.Property(e => e.Dob).HasColumnName("DOB");
            entity.Property(e => e.Email).HasMaxLength(255);
            entity.Property(e => e.FullName).HasMaxLength(100);
            entity.Property(e => e.Gender).HasMaxLength(20);
            entity.Property(e => e.PasswordHash).HasMaxLength(255);
            entity.Property(e => e.Phone).HasMaxLength(20);
            entity.Property(e => e.Role).HasMaxLength(50);
            entity.Property(e => e.Status).HasMaxLength(50);
        });

        modelBuilder.Entity<Manager>(entity =>
        {
            entity.ToTable("Manager");
            entity.HasKey(e => e.ManagerId);
            entity.Property(e => e.ManagerId).HasColumnName("ManagerID");
            entity.Property(e => e.UserId).HasColumnName("UserID");
            entity.Property(e => e.CinemaId).HasColumnName("CinemaID");
            entity.HasOne(e => e.Account).WithOne(a => a.Manager)
                .HasForeignKey<Manager>(e => e.UserId)
                .HasConstraintName("FK_Manager_Account");
            entity.HasOne(e => e.Cinema).WithMany()
                .HasForeignKey(e => e.CinemaId)
                .HasConstraintName("FK_Manager_Cinema");
        });

        modelBuilder.Entity<Staff>(entity =>
        {
            entity.ToTable("Staff");
            entity.HasKey(e => e.StaffId);
            entity.Property(e => e.StaffId).HasColumnName("StaffID");
            entity.Property(e => e.UserId).HasColumnName("UserID");
            entity.Property(e => e.CinemaId).HasColumnName("CinemaID");
            entity.HasOne(e => e.Account).WithOne(a => a.Staff)
                .HasForeignKey<Staff>(e => e.UserId)
                .HasConstraintName("FK_Staff_Account");
            entity.HasOne(e => e.Cinema).WithMany()
                .HasForeignKey(e => e.CinemaId)
                .HasConstraintName("FK_Staff_Cinema");
        });

        modelBuilder.Entity<Booking>(entity =>
        {
            entity.ToTable("Booking");
            entity.Property(e => e.BookingId).HasColumnName("BookingID");
            entity.Property(e => e.CustomerId).HasColumnName("CustomerID");
            entity.Property(e => e.CreatedByUserId).HasColumnName("CreatedByUserID");
            entity.Property(e => e.CreatedDate).HasColumnType("datetime");
            entity.Property(e => e.ExpiredAt).HasColumnType("datetime");
            entity.Property(e => e.TotalAmount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.SubTotal).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.DiscountAmount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.Status).HasMaxLength(50).IsUnicode(false);
            entity.HasOne(e => e.Customer).WithMany(e => e.Bookings)
                .HasForeignKey(e => e.CustomerId)
                .HasConstraintName("FK_Booking_Customer");
            entity.HasOne(e => e.CreatedByAccount).WithMany()
                .HasForeignKey(e => e.CreatedByUserId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("FK_Booking_CreatedByAccount");
        });

        modelBuilder.Entity<BookingQR>(entity =>
        {
            entity.ToTable("BookingQR");
            entity.HasKey(e => e.QrId);
            entity.Property(e => e.QrId).HasColumnName("QRID");
            entity.Property(e => e.BookingId).HasColumnName("BookingID");
            entity.Property(e => e.Token).HasMaxLength(128).IsUnicode(false);
            entity.Property(e => e.Status).HasMaxLength(20).IsUnicode(false);
            entity.HasIndex(e => e.Token).IsUnique().HasDatabaseName("UQ_BookingQR_Token");
            entity.HasOne(e => e.Booking).WithMany(e => e.BookingQRs)
                .HasForeignKey(e => e.BookingId)
                .HasConstraintName("FK_BookingQR_Booking");
        });

        modelBuilder.Entity<Customer>(entity =>
        {
            entity.ToTable("Customer");
            entity.HasIndex(e => e.UserId).IsUnique().HasDatabaseName("UQ_Customer_User");
            entity.Property(e => e.CustomerId).HasColumnName("CustomerID");
            entity.Property(e => e.UserId).HasColumnName("UserID");
            entity.HasOne(e => e.User).WithOne(e => e.Customer)
                .HasForeignKey<Customer>(e => e.UserId)
                .HasConstraintName("FK_Customer_Account");
        });

        modelBuilder.Entity<Cinema>(entity =>
        {
            entity.ToTable("Cinema");

            entity.Property(e => e.CinemaId).HasColumnName("CinemaID");
            entity.Property(e => e.Address).HasMaxLength(255);
            entity.Property(e => e.CinemaName).HasMaxLength(150);
            entity.Property(e => e.Status).HasMaxLength(50);
        });

        modelBuilder.Entity<Genre>(entity =>
        {
            entity.ToTable("Genre");

            entity.Property(e => e.GenreId).HasColumnName("Genre_ID");
            entity.Property(e => e.GenreName).HasMaxLength(100);
        });

        modelBuilder.Entity<Invoice>(entity =>
        {
            entity.ToTable("Invoice");

            entity.Property(e => e.InvoiceId).HasColumnName("InvoiceID");
            entity.Property(e => e.CreateDate).HasColumnType("datetime");
            entity.Property(e => e.Status).HasMaxLength(50);
            entity.Property(e => e.TotalPrice).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.BookingId).HasColumnName("BookingID");
            entity.HasIndex(e => e.BookingId).IsUnique().HasDatabaseName("UQ_Invoice_Booking");
            entity.HasOne(e => e.Booking).WithOne(e => e.Invoice)
                .HasForeignKey<Invoice>(e => e.BookingId)
                .HasConstraintName("FK_Invoice_Booking");
        });

        modelBuilder.Entity<InvoiceDetail>(entity =>
        {
            entity.HasKey(e => e.DetailId);
            entity.ToTable("Invoice_Detail");
            entity.Property(e => e.DetailId).HasColumnName("DetailID");
            entity.Property(e => e.InvoiceId).HasColumnName("InvoiceID");
            entity.Property(e => e.TicketId).HasColumnName("TicketID");
            entity.HasOne(e => e.Invoice).WithMany(e => e.InvoiceDetails)
                .HasForeignKey(e => e.InvoiceId)
                .HasConstraintName("FK_InvoiceDetail_Invoice");
            entity.HasOne(e => e.Ticket).WithMany(e => e.InvoiceDetails)
                .HasForeignKey(e => e.TicketId)
                .HasConstraintName("FK_InvoiceDetail_Ticket");
        });

        modelBuilder.Entity<Movie>(entity =>
        {
            entity.ToTable("Movie");

            entity.Property(e => e.MovieId).HasColumnName("MovieID");
            entity.Property(e => e.AgeRating).HasMaxLength(20);
            entity.Property(e => e.PosterUrl)
                .HasMaxLength(500)
                .HasColumnName("PosterURL");
            entity.Property(e => e.Status).HasMaxLength(50);
            entity.Property(e => e.Title).HasMaxLength(255);
            entity.Property(e => e.TrailerUrl)
                .HasMaxLength(500)
                .HasColumnName("TrailerURL");

            entity.HasMany(d => d.Genres).WithMany(p => p.Movies)
                .UsingEntity<Dictionary<string, object>>(
                    "MovieGenre",
                    r => r.HasOne<Genre>().WithMany()
                        .HasForeignKey("GenreId")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("FK_MovieGenre_Genre"),
                    l => l.HasOne<Movie>().WithMany()
                        .HasForeignKey("MovieId")
                        .OnDelete(DeleteBehavior.ClientSetNull)
                        .HasConstraintName("FK_MovieGenre_Movie"),
                    j =>
                    {
                        j.HasKey("MovieId", "GenreId");
                        j.ToTable("Movie_Genre");
                        j.IndexerProperty<int>("MovieId").HasColumnName("MovieID");
                        j.IndexerProperty<int>("GenreId").HasColumnName("Genre_ID");
                    });
        });

        modelBuilder.Entity<Payment>(entity =>
        {
            entity.ToTable("Payment");

            entity.Property(e => e.PaymentId).HasColumnName("PaymentID");
            entity.Property(e => e.Amount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.BookingId).HasColumnName("BookingID");
            entity.Property(e => e.ProcessedByUserId).HasColumnName("ProcessedByUserID");
            entity.Property(e => e.PaymentDate).HasColumnType("datetime");
            entity.Property(e => e.PaymentMethod).HasMaxLength(50);
            entity.Property(e => e.PaymentStatus).HasMaxLength(50);
            entity.Property(e => e.TransactionNo).HasMaxLength(100);
            entity.HasIndex(e => e.BookingId, "UQ_Payment_Booking")
                .IsUnique()
                .HasFilter("[BookingID] IS NOT NULL");

            entity.HasOne(d => d.Booking).WithMany(p => p.Payments)
                .HasForeignKey(d => d.BookingId)
                .HasConstraintName("FK_Payment_Booking");

            entity.HasOne(d => d.ProcessedByAccount).WithMany()
                .HasForeignKey(d => d.ProcessedByUserId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("FK_Payment_ProcessedByAccount");
        });

        modelBuilder.Entity<Promotion>(entity =>
        {
            entity.ToTable("Promotion", t =>
            {
                t.HasCheckConstraint("CK_Promotion_Date", "[EndDate]>=[StartDate]");
            });
            entity.HasKey(e => e.PromotionId).HasName("PK_Promotion");
            entity.Property(e => e.PromotionId).HasColumnName("PromotionID");
            entity.Property(e => e.Name).IsRequired().HasMaxLength(200);
            entity.Property(e => e.Description).HasMaxLength(2000);
            entity.Property(e => e.BannerUrl).HasMaxLength(500);
            entity.Property(e => e.StartDate).HasColumnType("date");
            entity.Property(e => e.EndDate).HasColumnType("date");
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.IsStackable).HasDefaultValue(false);
        });

        modelBuilder.Entity<PromotionRule>(entity =>
        {
            entity.ToTable("PromotionRule", t =>
            {
                t.HasCheckConstraint("CK_PromotionRule_Type", "[DiscountType] IN ('PERCENT', 'FIXED', 'FIXED_PRICE')");
                t.HasCheckConstraint("CK_PromotionRule_Value", "[DiscountValue]>(0)");
                t.HasCheckConstraint("CK_PromotionRule_Dow", "[DayOfWeek] IS NULL OR ([DayOfWeek]>=(1) AND [DayOfWeek]<=(7))");
                t.HasCheckConstraint("CK_PromotionRule_Time", "([StartTime] IS NULL AND [EndTime] IS NULL) OR ([StartTime] IS NOT NULL AND [EndTime] IS NOT NULL AND [EndTime]>[StartTime])");
            });
            entity.HasKey(e => e.RuleId).HasName("PK_PromotionRule");
            entity.Property(e => e.RuleId).HasColumnName("RuleID");
            entity.Property(e => e.PromotionId).HasColumnName("PromotionID");
            entity.Property(e => e.DiscountType).IsRequired().HasMaxLength(20).IsUnicode(false);
            entity.Property(e => e.DiscountValue).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.MaxDiscount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.MinTickets).HasColumnName("MinTickets");
            entity.Property(e => e.MinOrderAmount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.DayOfWeek).HasColumnType("tinyint");
            entity.Property(e => e.StartTime).HasColumnType("time(7)");
            entity.Property(e => e.EndTime).HasColumnType("time(7)");

            entity.HasIndex(e => e.PromotionId).HasDatabaseName("IX_PromotionRule_Promotion");
            entity.HasOne(e => e.Promotion).WithMany(p => p.Rules)
                .HasForeignKey(e => e.PromotionId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_PromotionRule_Promotion");
        });

        modelBuilder.Entity<Voucher>(entity =>
        {
            entity.ToTable("Voucher", t =>
            {
                t.HasCheckConstraint("CK_Voucher_MaxUses", "[MaxUses]>(0)");
                t.HasCheckConstraint("CK_Voucher_Used", "[UsedCount]>=(0) AND [UsedCount]<=[MaxUses]");
                t.HasCheckConstraint("CK_Voucher_MaxUsesPerCustomer", "[MaxUsesPerCustomer] IS NULL OR [MaxUsesPerCustomer]>(0)");
            });
            entity.HasKey(e => e.VoucherId).HasName("PK_Voucher");
            entity.Property(e => e.VoucherId).HasColumnName("VoucherID");
            entity.Property(e => e.Code).IsRequired().HasMaxLength(30).IsUnicode(false);
            entity.Property(e => e.PromotionId).HasColumnName("PromotionID");
            entity.Property(e => e.MaxUses).HasColumnName("MaxUses");
            entity.Property(e => e.MaxUsesPerCustomer).HasColumnName("MaxUsesPerCustomer");
            entity.Property(e => e.UsedCount).HasColumnName("UsedCount").HasDefaultValue(0);
            entity.Property(e => e.ExpiresAt).HasColumnType("datetime2(7)");
            entity.Property(e => e.IsActive).HasDefaultValue(true);

            entity.HasIndex(e => e.Code).IsUnique().HasDatabaseName("UQ_Voucher_Code");
            entity.HasIndex(e => e.PromotionId).HasDatabaseName("IX_Voucher_Promotion");
            entity.HasOne(e => e.Promotion).WithMany(p => p.Vouchers)
                .HasForeignKey(e => e.PromotionId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_Voucher_Promotion");
        });

        modelBuilder.Entity<VoucherUsage>(entity =>
        {
            entity.ToTable("VoucherUsage", t =>
            {
                t.HasCheckConstraint("CK_VoucherUsage_Amount", "[DiscountAmount]>=(0)");
            });
            entity.HasKey(e => e.UsageId).HasName("PK_VoucherUsage");
            entity.Property(e => e.UsageId).HasColumnName("UsageID");
            entity.Property(e => e.VoucherId).HasColumnName("VoucherID");
            entity.Property(e => e.CustomerId).HasColumnName("CustomerID");
            entity.Property(e => e.BookingId).HasColumnName("BookingID");
            entity.Property(e => e.DiscountAmount).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.UsedAt).HasColumnType("datetime2(7)").HasDefaultValueSql("sysdatetime()");

            entity.HasIndex(e => new { e.VoucherId, e.BookingId }).IsUnique().HasDatabaseName("UQ_VoucherUsage");
            entity.HasIndex(e => e.BookingId).HasDatabaseName("IX_VoucherUsage_Booking");
            entity.HasIndex(e => new { e.CustomerId, e.UsedAt }).HasDatabaseName("IX_VoucherUsage_Customer");

            entity.HasOne(e => e.Voucher).WithMany(v => v.VoucherUsages)
                .HasForeignKey(e => e.VoucherId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_VoucherUsage_Voucher");
            entity.HasOne(e => e.Customer).WithMany(c => c.VoucherUsages)
                .HasForeignKey(e => e.CustomerId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_VoucherUsage_Customer");
            entity.HasOne(e => e.Booking).WithMany(b => b.VoucherUsages)
                .HasForeignKey(e => e.BookingId)
                .OnDelete(DeleteBehavior.NoAction)
                .HasConstraintName("FK_VoucherUsage_Booking");
        });

        modelBuilder.Entity<Room>(entity =>
        {
            entity.ToTable("Room");

            entity.Property(e => e.RoomId).HasColumnName("RoomID");
            entity.Property(e => e.CinemaId).HasColumnName("CinemaID");
            entity.Property(e => e.RoomName).HasMaxLength(100);
            entity.Property(e => e.Status).HasMaxLength(50);

            entity.HasOne(d => d.Cinema).WithMany(p => p.Rooms)
                .HasForeignKey(d => d.CinemaId)
                .HasConstraintName("FK_Room_Cinema");
        });

        modelBuilder.Entity<Seat>(entity =>
        {
            entity.ToTable("Seat");

            entity.Property(e => e.SeatId).HasColumnName("SeatID");
            entity.Property(e => e.Column).HasMaxLength(20);
            entity.Property(e => e.RoomId).HasColumnName("RoomID");
            entity.Property(e => e.Row).HasMaxLength(20);

            entity.HasOne(d => d.Room).WithMany(p => p.Seats)
                .HasForeignKey(d => d.RoomId)
                .HasConstraintName("FK_Seat_Room");
        });

        modelBuilder.Entity<Showtime>(entity =>
        {
            entity.ToTable("Showtime");

            entity.Property(e => e.ShowtimeId).HasColumnName("ShowtimeID");
            entity.Property(e => e.BasePrice).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.MovieId).HasColumnName("MovieID");
            entity.Property(e => e.RoomId).HasColumnName("RoomID");
            entity.Property(e => e.StartHour).HasColumnName("Start_hour");
            entity.Property(e => e.Status).HasMaxLength(50);

            entity.HasOne(d => d.Movie).WithMany(p => p.Showtimes)
                .HasForeignKey(d => d.MovieId)
                .HasConstraintName("FK_Showtime_Movie");

            entity.HasOne(d => d.Room).WithMany(p => p.Showtimes)
                .HasForeignKey(d => d.RoomId)
                .HasConstraintName("FK_Showtime_Room");
        });

        modelBuilder.Entity<ShowtimeSeat>(entity =>
        {
            entity.ToTable("Showtime_Seat");

            entity.Property(e => e.ShowtimeSeatId).HasColumnName("Showtime_SeatID");
            entity.Property(e => e.Price).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.SeatId).HasColumnName("SeatID");
            entity.Property(e => e.ShowtimeId).HasColumnName("ShowtimeID");
            entity.Property(e => e.Status).HasMaxLength(50);

            entity.HasOne(d => d.Seat).WithMany(p => p.ShowtimeSeats)
                .HasForeignKey(d => d.SeatId)
                .HasConstraintName("FK_ShowtimeSeat_Seat");

            entity.HasOne(d => d.Showtime).WithMany(p => p.ShowtimeSeats)
                .HasForeignKey(d => d.ShowtimeId)
                .HasConstraintName("FK_ShowtimeSeat_Showtime");
        });

        modelBuilder.Entity<Ticket>(entity =>
        {
            entity.ToTable("Ticket");

            entity.HasIndex(e => e.ShowtimeSeatId, "UQ_Ticket_ShowtimeSeat")
                .IsUnique()
                .HasFilter("[Showtime_SeatID] IS NOT NULL AND [Status] <> N'Cancelled'");

            entity.Property(e => e.TicketId).HasColumnName("TicketID");
            entity.Property(e => e.BookingId).HasColumnName("Booking_ID");
            entity.Property(e => e.Price).HasColumnType("decimal(18, 2)");
            entity.Property(e => e.ShowtimeSeatId).HasColumnName("Showtime_SeatID");
            entity.Property(e => e.Status).HasMaxLength(100);
            entity.Property(e => e.Barcode).HasMaxLength(128).IsUnicode(false);
            entity.HasIndex(e => e.Barcode)
                .IsUnique()
                .HasDatabaseName("UX_Ticket_Barcode")
                .HasFilter("[Barcode] IS NOT NULL");

            entity.HasOne(d => d.Booking).WithMany(p => p.Tickets)
                .HasForeignKey(d => d.BookingId)
                .HasConstraintName("FK_Ticket_Booking");

            entity.HasOne(d => d.ShowtimeSeat).WithMany(p => p.Tickets)
                .HasForeignKey(d => d.ShowtimeSeatId)
                .HasConstraintName("FK_Ticket_ShowtimeSeat");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}
