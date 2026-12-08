using System.Collections.Concurrent;

namespace AutoVerify.Api.Persistence;

/// <summary>
/// Row counts over millions of rows are too slow to run inside every page load. A known count is returned at once
/// and, when it is older than <paramref name="refreshAfter"/>, counted again in the background.
/// </summary>
public sealed class StaleCountCache(TimeSpan refreshAfter, TimeSpan discardAfter, TimeProvider? clock = null)
{
    private const int MaxEntries = 500; // search terms make the key space unbounded

    private readonly TimeProvider _clock = clock ?? TimeProvider.System;
    private readonly ConcurrentDictionary<string, (DateTimeOffset CountedAtUtc, int Count)> _entries = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, Task> _refreshes = new(StringComparer.OrdinalIgnoreCase);

    /// <param name="countNow">Runs on the caller's request when there is no usable value.</param>
    /// <param name="countInBackground">Must not depend on the request: it can outlive it.</param>
    public async Task<int> GetAsync(string key, Func<Task<int>> countNow, Func<Task<int>> countInBackground)
    {
        if (_entries.TryGetValue(key, out var entry))
        {
            var age = _clock.GetUtcNow() - entry.CountedAtUtc;
            if (age < discardAfter)
            {
                if (age >= refreshAfter) StartRefresh(key, countInBackground);
                return entry.Count;
            }
        }

        var count = await countNow();
        Store(key, count);
        return count;
    }

    public void Clear() => _entries.Clear();

    /// <summary>Completes when the background counts running now have finished.</summary>
    public Task WhenIdleAsync() => Task.WhenAll(_refreshes.Values);

    private void StartRefresh(string key, Func<Task<int>> count)
    {
        var done = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        if (!_refreshes.TryAdd(key, done.Task)) return; // one count per key at a time

        _ = Task.Run(async () =>
        {
            try
            {
                Store(key, await count());
            }
            catch (Exception ex)
            {
                // The old value stays in use and the next request tries again.
                Serilog.Log.Warning(ex, "Background row count failed for key '{CountKey}'", key);
            }
            finally
            {
                _refreshes.TryRemove(key, out _);
                done.SetResult();
            }
        });
    }

    private void Store(string key, int count)
    {
        if (_entries.Count >= MaxEntries) _entries.Clear();
        _entries[key] = (_clock.GetUtcNow(), count);
    }
}
