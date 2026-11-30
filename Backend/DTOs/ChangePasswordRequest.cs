using System.ComponentModel.DataAnnotations;
using System.Text;

namespace MovieTicketBooking.Api.DTOs;

public class ChangePasswordRequest : IValidatableObject
{
    public const int PasswordMinLength = RegisterRequest.PasswordMinLength;
    public const int PasswordMaxLength = RegisterRequest.PasswordMaxLength;

    [Required(ErrorMessage = "Vui lòng nhập mật khẩu hiện tại.")]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required(ErrorMessage = "Vui lòng nhập mật khẩu mới.")]
    [MinLength(PasswordMinLength, ErrorMessage = "Mật khẩu mới phải có ít nhất 6 ký tự.")]
    [MaxLength(PasswordMaxLength, ErrorMessage = "Mật khẩu mới không được vượt quá 72 ký tự (tối đa 72 byte theo chuẩn BCrypt).")]
    public string NewPassword { get; set; } = string.Empty;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (!string.IsNullOrEmpty(NewPassword) &&
            Encoding.UTF8.GetByteCount(NewPassword) > PasswordMaxLength)
        {
            yield return new ValidationResult(
                "Mật khẩu mới không được vượt quá 72 byte (theo giới hạn mã hóa BCrypt).",
                new[] { nameof(NewPassword) });
        }

        if (!string.IsNullOrEmpty(CurrentPassword) &&
            !string.IsNullOrEmpty(NewPassword) &&
            string.Equals(CurrentPassword, NewPassword, StringComparison.Ordinal))
        {
            yield return new ValidationResult(
                "Mật khẩu mới phải khác mật khẩu hiện tại.",
                new[] { nameof(NewPassword) });
        }
    }
}
