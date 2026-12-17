using StreamingApi.Errors;
using StreamingApi.Observers;

namespace StreamingApi.Data;

public interface ITransactionRunner
{
    Task<T> ExecuteAsync<T>(string operation, Func<Task<T>> work, CancellationToken ct);
}

/// <summary>
/// Ejecuta una operación de negocio dentro de una única transacción de PostgreSQL:
/// COMMIT si todo termina bien, ROLLBACK si cualquier paso lanza una excepción.
/// </summary>
public class TransactionRunner(
    StreamingDbContext db,
    IContentEventPublisher events,
    ILogger<TransactionRunner> logger) : ITransactionRunner
{
    public async Task<T> ExecuteAsync<T>(string operation, Func<Task<T>> work, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        T result;
        try
        {
            result = await work();
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync(CancellationToken.None);
            db.ChangeTracker.Clear();
            events.Discard();
            logger.LogWarning("{Operation} {Result}: {Reason}",
                operation, "ROLLBACK", ErrorCatalog.Describe(ex).Code);
            throw;
        }

        logger.LogInformation("{Operation} {Result}", operation, "COMMIT");
        // Los observadores posteriores al COMMIT solo conocen cambios ya confirmados.
        await events.FlushAsync(ct);
        return result;
    }
}
