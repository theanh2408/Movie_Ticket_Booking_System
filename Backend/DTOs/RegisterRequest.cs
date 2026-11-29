using System.ComponentModel.DataAnnotations;
using System.Text;
using System.Text.RegularExpressions;

namespace MovieTicketBooking.Api.DTOs;

public class RegisterRequest : IValidatableObject
{
    public const string FullNamePattern = @"^[\p{L}]+(?: [\p{L}]+)*$";
    public const string PhonePattern = @"^[0-9]{10}$";
    public const string EmailPattern = @"^[a-zA-Z0-9_%+-]+(?:\.[a-zA-Z0-9_%+-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$";
    public const int PasswordMinLength = 6;
    public const int PasswordMaxLength = 72;

    private string _fullName = string.Empty;
    private string _email = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập họ và tên.")]
    [StringLength(100, ErrorMessage = "Họ và tên không được vượt quá 100 ký tự.")]
    [RegularExpression(FullNamePattern, ErrorMessage = "Họ tên không được chứa số hoặc ký tự đặc biệt.")]
    public string FullName
    {
        get => _fullName;
        set => _fullName = NormalizeFullName(value);
    }

    [Required(ErrorMessage = "Vui lòng nhập số điện thoại.")]
    [RegularExpression(PhonePattern, ErrorMessage = "Số điện thoại phải gồm đúng 10 chữ số.")]
    public string Phone { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập email.")]
    [StringLength(255, ErrorMessage = "Email không được vượt quá 255 ký tự.")]
    [EmailAddress(ErrorMessage = "Email không đúng định dạng.")]
    [RegularExpression(EmailPattern, ErrorMessage = "Email không đúng định dạng.")]
    public string Email
    {
        get => _email;
        set => _email = NormalizeEmail(value);
    }

    [Required(ErrorMessage = "Vui lòng nhập mật khẩu.")]
    [MinLength(PasswordMinLength, ErrorMessage = "Mật khẩu phải có ít nhất 6 ký tự.")]
    [MaxLength(PasswordMaxLength, ErrorMessage = "Mật khẩu không được vượt quá 72 ký tự (tối đa 72 byte theo chuẩn BCrypt).")]
    public string Password { get; set; } = string.Empty;

    public DateTime? Dob { get; set; }

    [StringLength(20)]
    public string? Gender { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (!string.IsNullOrEmpty(Password) && Encoding.UTF8.GetByteCount(Password) > PasswordMaxLength)
        {
            yield return new ValidationResult(
                "Mật khẩu không được vượt quá 72 byte (theo giới hạn mã hóa BCrypt).",
                new[] { nameof(Password) });
        }
    }

    public static string NormalizeFullName(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return string.Empty;
        }

        var trimmed = value.Trim().Normalize(NormalizationForm.FormC);
        return Regex.Replace(trimmed, @" {2,}", " ");
    }

    public static string NormalizeEmail(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return string.Empty;
        }

        return value.Trim().ToLowerInvariant();
    }
}
