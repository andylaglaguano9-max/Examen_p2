using StreamingApi.Data;
using StreamingApi.Domain;
using StreamingApi.Middleware;
using StreamingApi.Security;

namespace StreamingApi.Observers;

/// <summary>Guarda la auditoría en la misma transacción que el cambio auditado.</summary>
public class AuditTrailObserver(
    StreamingDbContext db,
    ICurrentUser user,
    IHttpContextAccessor http) : IContentObserver
{
    public NotifyAt Moment => NotifyAt.InsideTransaction;

    public Task OnContentChangedAsync(ContentChanged change, CancellationToken ct)
    {
        db.ContentAudits.Add(new ContentAudit
        {
            OccurredAt = DateTimeOffset.UtcNow,
            Entity = change.Entity,
            EntityId = change.EntityId,
            Action = change.Action,
            Title = change.Title,
            Actor = user.Subject,
            RequestId = http.HttpContext?.RequestId() ?? "sin-solicitud"
        });
        return Task.CompletedTask;
    }
}
