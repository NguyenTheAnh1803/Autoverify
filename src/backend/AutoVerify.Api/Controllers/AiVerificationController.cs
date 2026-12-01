using System.Text.RegularExpressions;
using AutoVerify.Api.Integration;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace AutoVerify.Api.Controllers;

public sealed record SubmitAiVerificationRequest(IReadOnlyCollection<string> KeyIds, bool Resubmit = false);

public sealed record AiProductStatusRequest(IReadOnlyCollection<string> KeyIds);

/// <param name="ProductId">For a product mapping; leave out when ManualMachine and ManualDefect are given.</param>
/// <param name="DefectName">The AutoVerify defect name the row is for; required for a manual model, optional for a product.</param>
public sealed record UpsertStationMappingRequest(
    string MachineCode, string LineCode, string ModelCode, string StationId, string? ProductId = null, bool Enabled = true,
    bool AutoSubmit = false, string? DefectName = null, string? ManualMachine = null, string? ManualDefect = null);

[ApiController]
[Route("api/v1/ai-verification")]
public sealed class AiVerificationController(
    IAiVerificationService ai, AutoVerifyDbContext db, IMasterServerClient master,
    IOptions<AiVerificationOptions> options, AiDispatchState dispatch) : ControllerBase
{
    // Master limits: verify_items.StationId is VARCHAR(64), ProductId VARCHAR(128).
    private const int MaxStationIdLength = 64;
    private const int MaxProductIdLength = 128;
    private const int MaxDefectNameLength = 128;
    private const int MaxManualNameLength = 64;

    private static bool IsMasterId(string? value, int maxLength)
    {
        var v = value?.Trim();
        return !string.IsNullOrEmpty(v) && v.Length <= maxLength && v.All(c => char.IsLetterOrDigit(c) || c is '-' or '_' or '.');
    }

    // The Master's and the Edge's rule for a manual model's machine and defect: they become folder names on the Edge.
    private static bool IsManualName(string value) =>
        value.Length is > 0 and <= MaxManualNameLength && value.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_' or '.')
        && !value.StartsWith('.') && !value.EndsWith('.')
        && !Regex.IsMatch(value, @"^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$", RegexOptions.IgnoreCase);

    [HttpPost("submit")]
    public async Task<IActionResult> Submit([FromBody] SubmitAiVerificationRequest request, CancellationToken cancellationToken)
    {
        if (request.KeyIds is null || request.KeyIds.Count == 0) return BadRequest(new { error = "KEY_IDS_REQUIRED" });
        if (request.KeyIds.Count > 500) return BadRequest(new { error = "TOO_MANY_KEYS", max = 500 });
        return Ok(await ai.SubmitProductsAsync(request.KeyIds, request.Resubmit, cancellationToken));
    }

    /// <summary>Settings in effect, what the automatic sender did last, and how many verdicts are in each state (last 24 h).</summary>
    [HttpGet("status")]
    public async Task<IActionResult> GetStatus(CancellationToken cancellationToken)
    {
        var o = options.Value;
        var since = DateTimeOffset.UtcNow.AddHours(-24);
        var counts = await db.AiVerdicts.AsNoTracking().Where(v => v.SubmittedAtUtc >= since)
            .GroupBy(v => v.Status).Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);
        int Count(string status) => counts.FirstOrDefault(c => c.Status == status)?.Count ?? 0;
        return Ok(new
        {
            configured = master.IsConfigured,
            enabled = o.Enabled,
            autoSubmit = o.AutoSubmit,
            pollIntervalSeconds = o.PollIntervalSeconds,
            maxProductsPerTick = o.AutoSubmitMaxProductsPerTick,
            lookbackHours = o.AutoSubmitLookbackHours,
            dispatch = dispatch.Snapshot(),
            last24h = new
            {
                submitted = Count(AiVerdictStatus.Submitted),
                done = Count(AiVerdictStatus.Done),
                rejected = Count(AiVerdictStatus.Rejected),
                unavailable = Count(AiVerdictStatus.Unavailable)
            }
        });
    }

    /// <summary>Combined AI status for many products at once, so a list does not call the API once per row.</summary>
    [HttpPost("products/status")]
    public async Task<IActionResult> GetProductStatuses([FromBody] AiProductStatusRequest request, CancellationToken cancellationToken)
    {
        if (request.KeyIds is null || request.KeyIds.Count == 0) return Ok(Array.Empty<AiProductSummary>());
        if (request.KeyIds.Count > 500) return BadRequest(new { error = "TOO_MANY_KEYS", max = 500 });
        return Ok(await ai.GetProductSummariesAsync(request.KeyIds, cancellationToken));
    }

    [HttpPost("poll")]
    public async Task<IActionResult> Poll(CancellationToken cancellationToken) =>
        Ok(new { completed = await ai.PollAsync(cancellationToken) });

    [HttpGet("products/{keyId}")]
    public async Task<IActionResult> GetProduct(string keyId, CancellationToken cancellationToken)
    {
        var result = await ai.GetProductResultAsync(keyId, cancellationToken);
        return result is null ? NotFound(new { error = "PRODUCT_NOT_FOUND" }) : Ok(result);
    }

    [HttpGet("mappings")]
    public async Task<IActionResult> GetMappings(CancellationToken cancellationToken) =>
        Ok(await db.MasterStationMappings.AsNoTracking().OrderBy(m => m.MachineCode).ThenBy(m => m.LineCode).ThenBy(m => m.ModelCode)
            .ThenBy(m => m.DefectName).ToListAsync(cancellationToken));

    [HttpPut("mappings")]
    public async Task<IActionResult> UpsertMapping([FromBody] UpsertStationMappingRequest request, CancellationToken cancellationToken)
    {
        var productId = request.ProductId?.Trim() ?? string.Empty;
        var defectName = request.DefectName?.Trim() ?? string.Empty;
        var manualMachine = request.ManualMachine?.Trim() ?? string.Empty;
        var manualDefect = request.ManualDefect?.Trim() ?? string.Empty;
        var manual = manualMachine.Length > 0 || manualDefect.Length > 0;

        if (new[] { request.MachineCode, request.LineCode, request.ModelCode, request.StationId }.Any(string.IsNullOrWhiteSpace)
            || !manual && productId.Length == 0)
            return BadRequest(new { error = "ALL_FIELDS_REQUIRED" });
        // The Master rejects a whole job when any item has an unsafe id, so refuse a mapping it would never accept.
        if (!IsMasterId(request.StationId, MaxStationIdLength))
            return BadRequest(new { error = "INVALID_STATION_ID", message = $"StationId must be 1-{MaxStationIdLength} characters: letters, digits, '-', '_' or '.'." });
        if (defectName.Length > MaxDefectNameLength)
            return BadRequest(new { error = "INVALID_DEFECT_NAME", message = $"DefectName must be at most {MaxDefectNameLength} characters." });
        if (manual)
        {
            if (productId.Length > 0)
                return BadRequest(new { error = "PRODUCT_OR_MANUAL_MODEL", message = "Give a ProductId or a manual model, not both." });
            if (!IsManualName(manualMachine) || !IsManualName(manualDefect))
                return BadRequest(new { error = "INVALID_MANUAL_MODEL", message = $"ManualMachine and ManualDefect must each be 1-{MaxManualNameLength} unaccented letters, digits, '-', '_' or '.', not starting or ending with '.'." });
            if (defectName.Length == 0)
                return BadRequest(new { error = "DEFECT_NAME_REQUIRED", message = "A manual model judges one defect: give the AutoVerify DefectName it is used for." });
        }
        else if (!IsMasterId(productId, MaxProductIdLength))
            return BadRequest(new { error = "INVALID_PRODUCT_ID", message = $"ProductId must be 1-{MaxProductIdLength} characters: letters, digits, '-', '_' or '.'." });

        var machineCode = request.MachineCode.Trim();
        var lineCode = request.LineCode.Trim();
        var modelCode = request.ModelCode.Trim();
        var entity = await db.MasterStationMappings.FirstOrDefaultAsync(m =>
            m.MachineCode == machineCode && m.LineCode == lineCode && m.ModelCode == modelCode && m.DefectName == defectName, cancellationToken);
        if (entity == null)
        {
            entity = new Persistence.Entities.MasterStationMappingEntity
            {
                Id = Guid.NewGuid(), MachineCode = machineCode, LineCode = lineCode, ModelCode = modelCode, DefectName = defectName
            };
            db.MasterStationMappings.Add(entity);
        }
        entity.StationId = request.StationId.Trim();
        entity.ProductId = productId;
        entity.ManualMachine = manualMachine;
        entity.ManualDefect = manualDefect;
        entity.Enabled = request.Enabled;
        entity.AutoSubmit = request.AutoSubmit;
        entity.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(entity);
    }

    [HttpDelete("mappings/{id:guid}")]
    public async Task<IActionResult> DeleteMapping(Guid id, CancellationToken cancellationToken)
    {
        var deleted = await db.MasterStationMappings.Where(m => m.Id == id).ExecuteDeleteAsync(cancellationToken);
        return deleted == 0 ? NotFound() : NoContent();
    }
}
