namespace StreamingApi.Observers;

public record ContentChanged(string Entity, long EntityId, string Action, string Title);

public enum NotifyAt { InsideTransaction, AfterCommit }

/// <summary>Observer: reacciona a un cambio del catálogo.</summary>
public interface IContentObserver
{
    NotifyAt Moment { get; }
    Task OnContentChangedAsync(ContentChanged change, CancellationToken ct);
}

/// <summary>Subject: los servicios publican cambios sin conocer quién los escucha.</summary>
public interface IContentEventPublisher
{
    Task PublishAsync(ContentChanged change, CancellationToken ct);
    Task FlushAsync(CancellationToken ct);
    void Discard();
}

public class ContentEventPublisher(IEnumerable<IContentObserver> observers) : IContentEventPublisher
{
    private readonly List<ContentChanged> _pending = [];

    public async Task PublishAsync(ContentChanged change, CancellationToken ct)
    {
        await NotifyAsync(NotifyAt.InsideTransaction, change, ct);
        _pending.Add(change);
    }

    public async Task FlushAsync(CancellationToken ct)
    {
        foreach (var change in _pending)
            await NotifyAsync(NotifyAt.AfterCommit, change, ct);
        _pending.Clear();
    }

    public void Discard() => _pending.Clear();

    private async Task NotifyAsync(NotifyAt moment, ContentChanged change, CancellationToken ct)
    {
        foreach (var observer in observers.Where(o => o.Moment == moment))
            await observer.OnContentChangedAsync(change, ct);
    }
}
