namespace AutoVerify.Api.Persistence.Entities;

/// <summary>
/// Maps an AutoVerify machine/line/model, optionally one defect name of it, to the Master Server station that judges it:
/// with the station's product models, or with a manual model the station holds for a machine and defect.
/// </summary>
public class MasterStationMappingEntity
{
    public Guid Id { get; set; }
    public string MachineCode { get; set; } = string.Empty;
    public string LineCode { get; set; } = string.Empty;
    public string ModelCode { get; set; } = "UNASSIGNED";
    /// <summary>The AutoVerify defect name this row is for. Empty: every defect of the scope that has no row of its own.</summary>
    public string DefectName { get; set; } = string.Empty;
    public string StationId { get; set; } = string.Empty;
    /// <summary>Empty on a manual model row.</summary>
    public string ProductId { get; set; } = string.Empty;
    /// <summary>The machine and defect of the manual model, as the Master lists it. Both empty on a product row.</summary>
    public string ManualMachine { get; set; } = string.Empty;
    public string ManualDefect { get; set; } = string.Empty;
    public bool Enabled { get; set; } = true;

    /// <summary>When true (and AiVerification:AutoSubmit is on), new products of this machine/line/model are sent to the Master automatically.</summary>
    public bool AutoSubmit { get; set; }
    public DateTimeOffset UpdatedAtUtc { get; set; }

    public bool UsesManualModel() => ManualMachine.Length > 0;

    /// <summary>What is recorded as the product of a verdict; "machine/defect" for a manual model, as the Master shows it.</summary>
    public string TargetLabel()
    {
        if (!UsesManualModel()) return ProductId;
        var label = $"{ManualMachine}/{ManualDefect}";
        return label.Length <= 128 ? label : label[..128];
    }
}
