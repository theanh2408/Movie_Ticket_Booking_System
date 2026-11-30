using System.ComponentModel.DataAnnotations;

namespace MovieTicketBooking.Api.DTOs;

public class UpdateProfileRequest
{
    private string _fullName = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập họ và tên.")]
    [StringLength(100, ErrorMessage = "Họ và tên không được vượt quá 100 ký tự.")]
    [RegularExpression(RegisterRequest.FullNamePattern, ErrorMessage = "Họ tên không được chứa số hoặc ký tự đặc biệt.")]
    public string FullName
    {
        get => _fullName;
        set => _fullName = RegisterRequest.NormalizeFullName(value);
    }

    [Required]
    [Phone]
    [StringLength(20)]
    public string Phone { get; set; } = string.Empty;

    public DateTime? Dob { get; set; }

    [StringLength(20)]
    public string? Gender { get; set; }
}