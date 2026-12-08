using AutoVerify.Api.Persistence;
using AutoVerify.Api.Persistence.Entities;
using AutoVerify.Api.Services;
using AutoVerify.Api.Verification;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace AutoVerify.Analytics.Tests;

public sealed class OverkillCandidatesTests
{
    [Fact]
    public async Task GetOverkillCandidatesAsync_ReturnsNewest200AcrossJudges_AndAppliesScope()
    {
        var options = new DbContextOptionsBuilder<AutoVerifyDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var db = new AutoVerifyDbContext(options);
        var start = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        string[] judges = ["NG", "N", "N/A", "NA", "Undetermined", "NeedsReview"];

        void Add(string key, string judge, int minute, string machine = "CP_AOI", string line = "404") =>
            db.ProductRecords.Add(new ProductRecordEntity
            {
                Id = Guid.NewGuid(), KeyId = key, Judge = judge, MachineCode = machine, LineCode = line,
                InspectedAtUtc = start.AddMinutes(minute)
            });

        for (var i = 0; i < 300; i++) Add($"K{i}", judges[i % judges.Length], i);
        Add("GOOD", "G", 1000);
        Add("OTHER-LINE", "N", 1001, line: "405");
        await db.SaveChangesAsync();

        var store = new AutoVerifyStore(db, null!, new AnomalyVerificationService(), new QueryEngineService(), new ImportValidationService());

        var result = await store.GetOverkillCandidatesAsync("CP_AOI", "404");

        Assert.Equal(Enumerable.Range(100, 200).Reverse().Select(i => $"K{i}"), result.Select(x => x.KeyId));
    }
}
