using StreamingApi.Contracts;

namespace StreamingApi.Services;

// Interfaces pequeñas y separadas: quien solo consulta no depende de métodos de escritura.

public interface ICatalogReader<TItem, TDetail>
{
    Task<Page<TItem>> SearchAsync(string? title, int page, int size, CancellationToken ct);
    Task<TDetail> GetAsync(long id, CancellationToken ct);
}

public interface ICatalogWriter<in TRequest, TItem>
{
    Task<TItem> CreateAsync(TRequest request, CancellationToken ct);
    Task<TItem> UpdateAsync(long id, TRequest request, CancellationToken ct);
    Task DeleteAsync(long id, CancellationToken ct);
}

public interface IShowRegistration
{
    Task<ShowDetail> CreateWithSeasonsAsync(ShowWithSeasonsRequest request, CancellationToken ct);
}

public interface IStatsService
{
    Task<CatalogTotals> GetTotalsAsync(CancellationToken ct);
    Task<HomeResponse> GetHomeAsync(CancellationToken ct);
    Task<StatsResponse> GetStatsAsync(CancellationToken ct);
}
