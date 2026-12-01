using System.ComponentModel.DataAnnotations;

namespace Backend.DTOs;

public class ApplyPromotionRequest
{
    [Required]
    [StringLength(30)]
    public string Code { get; set; } = string.Empty;
}
