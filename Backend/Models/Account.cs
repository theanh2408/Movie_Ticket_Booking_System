using System;
using System.Collections.Generic;

namespace Backend.Models;

public partial class Account
{
    public int UserId { get; set; }

    public string? FullName { get; set; }

    public string? Phone { get; set; }

    public string? Email { get; set; }

    public DateOnly? Dob { get; set; }

    public string? Gender { get; set; }

    public string? PasswordHash { get; set; }

    public string? Role { get; set; }

    public string? Status { get; set; }

    public virtual Manager? Manager { get; set; }

    public virtual Staff? Staff { get; set; }

    public virtual Customer? Customer { get; set; }
}

public class Manager
{
    public int ManagerId { get; set; }
    public int UserId { get; set; }
    public int? CinemaId { get; set; }

    public virtual Account Account { get; set; } = null!;
    public virtual Cinema? Cinema { get; set; }
}

public class Staff
{
    public int StaffId { get; set; }
    public int UserId { get; set; }
    public int? CinemaId { get; set; }

    public virtual Account Account { get; set; } = null!;
    public virtual Cinema? Cinema { get; set; }
}
