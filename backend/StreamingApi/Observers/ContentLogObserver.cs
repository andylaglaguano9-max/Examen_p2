namespace StreamingApi.Observers;

/// <summary>Registra en los logs solo los cambios que quedaron confirmados.</summary>
public class ContentLogObserver(ILogger<ContentLogObserver> logger) : IContentObserver
{
    public NotifyAt Moment => NotifyAt.AfterCommit;

    public Task OnContentChangedAsync(ContentChanged change, CancellationToken ct)
    {
        logger.LogInformation("{Operation} {Result} {Entity} {EntityId}",
            $"CONTENT_{change.Action}", "OK", change.Entity, change.EntityId);
        return Task.CompletedTask;
    }
}
