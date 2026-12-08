using AutoVerify.Api.Persistence;
using Xunit;

namespace AutoVerify.Analytics.Tests;

public sealed class StaleCountCacheTests
{
    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private static Task<int> Value(int value) => Task.FromResult(value);

    private static Task<int> MustNotRun() => throw new InvalidOperationException("should not count");

    [Fact]
    public async Task OldValueIsReturnedAtOnce_AndRefreshedInTheBackground()
    {
        var clock = new ManualClock();
        var cache = new StaleCountCache(TimeSpan.FromMinutes(1), TimeSpan.FromHours(1), clock);
        Assert.Equal(10, await cache.GetAsync("k", () => Value(10), MustNotRun));
        Assert.Equal(10, await cache.GetAsync("k", MustNotRun, MustNotRun));

        clock.Now = clock.Now.AddMinutes(2);
        var slow = new TaskCompletionSource<int>();
        Assert.Equal(10, await cache.GetAsync("k", MustNotRun, () => slow.Task));
        Assert.Equal(10, await cache.GetAsync("k", MustNotRun, MustNotRun)); // one refresh per key

        slow.SetResult(11);
        await cache.WhenIdleAsync();
        Assert.Equal(11, await cache.GetAsync("k", MustNotRun, MustNotRun));
    }

    [Fact]
    public async Task FailedRefreshKeepsTheOldValue_AndDiscardedOrClearedValuesAreCountedAgain()
    {
        var clock = new ManualClock();
        var cache = new StaleCountCache(TimeSpan.FromMinutes(1), TimeSpan.FromHours(1), clock);
        await cache.GetAsync("k", () => Value(10), MustNotRun);

        clock.Now = clock.Now.AddMinutes(2);
        Assert.Equal(10, await cache.GetAsync("k", MustNotRun, MustNotRun));
        await cache.WhenIdleAsync();
        Assert.Equal(10, await cache.GetAsync("k", MustNotRun, () => Value(10)));
        await cache.WhenIdleAsync();

        clock.Now = clock.Now.AddHours(2);
        Assert.Equal(20, await cache.GetAsync("k", () => Value(20), MustNotRun));
        cache.Clear();
        Assert.Equal(30, await cache.GetAsync("k", () => Value(30), MustNotRun));
    }
}
