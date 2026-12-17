using Microsoft.EntityFrameworkCore;
using StreamingApi.Contracts;
using StreamingApi.Data;
using StreamingApi.Domain;
using StreamingApi.Errors;
using StreamingApi.Observers;

namespace StreamingApi.Services;

public class ShowService(StreamingDbContext db, ITransactionRunner transactions, IContentEventPublisher events)
    : ICatalogReader<ShowDto, ShowDetail>, ICatalogWriter<ShowRequest, ShowDto>, IShowRegistration
{
    private const string Entity = "tv_show";

    public Task<Page<ShowDto>> SearchAsync(string? title, int page, int size, CancellationToken ct) =>
        db.TvShows.AsNoTracking().WhereTitleContains(title).ToPageAsync(Mappings.Show, page, size, ct);

    public async Task<ShowDetail> GetAsync(long id, CancellationToken ct)
    {
        var show = await db.TvShows.AsNoTracking().Where(s => s.Id == id).Select(Mappings.Show)
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException("la serie", id);
        var seasons = await db.Seasons.AsNoTracking().Where(s => s.TvShowId == id)
            .OrderBy(s => s.SeasonNumber == null).ThenBy(s => s.SeasonNumber).ThenBy(s => s.ReleaseDate)
            .Select(Mappings.Season).ToListAsync(ct);
        var hours = await db.ViewSummaries.Where(v => v.Season!.TvShowId == id && v.Duration == "SEMI_ANNUALLY")
            .SumAsync(v => (long)v.HoursViewed, ct);
        return new ShowDetail(show, seasons, hours);
    }

    public async Task<ShowDto> CreateAsync(ShowRequest request, CancellationToken ct)
    {
        var id = await transactions.ExecuteAsync("SHOW_CREATE_TX", () => InsertShowAsync(request, ct), ct);
        return await ReadAsync(id, ct);
    }

    /// <summary>
    /// Operación transaccional: registra la serie y todas sus temporadas. Cada INSERT se envía
    /// por separado; si una temporada falla, se revierte también la serie y la auditoría.
    /// </summary>
    public async Task<ShowDetail> CreateWithSeasonsAsync(ShowWithSeasonsRequest request, CancellationToken ct)
    {
        var id = await transactions.ExecuteAsync("SHOW_WITH_SEASONS_TX", async () =>
        {
            var showId = await InsertShowAsync(request.Show, ct);
            foreach (var data in request.Seasons)
            {
                var season = SeasonService.Build(showId, data);
                db.Seasons.Add(season);
                await db.SaveChangesAsync(ct);
                await events.PublishAsync(new ContentChanged("season", season.Id, "CREATE", season.Title), ct);
            }
            return showId;
        }, ct);
        return await GetAsync(id, ct);
    }

    public async Task<ShowDto> UpdateAsync(long id, ShowRequest request, CancellationToken ct)
    {
        await transactions.ExecuteAsync("SHOW_UPDATE_TX", async () =>
        {
            var show = await FindAsync(id, ct);
            Apply(request, show);
            await db.SaveChangesAsync(ct);
            await events.PublishAsync(new ContentChanged(Entity, id, "UPDATE", show.Title), ct);
            return true;
        }, ct);
        return await ReadAsync(id, ct);
    }

    /// <summary>Eliminación lógica en cascada: la serie y sus temporadas, en una sola transacción.</summary>
    public Task DeleteAsync(long id, CancellationToken ct) =>
        transactions.ExecuteAsync("SHOW_DELETE_TX", async () =>
        {
            var show = await FindAsync(id, ct);
            var now = DateTimeOffset.UtcNow;
            foreach (var season in await db.Seasons.Where(s => s.TvShowId == id).ToListAsync(ct))
            {
                season.DeletedAt = now;
                await events.PublishAsync(new ContentChanged("season", season.Id, "DELETE", season.Title), ct);
            }
            show.DeletedAt = now;
            await events.PublishAsync(new ContentChanged(Entity, id, "DELETE", show.Title), ct);
            return true;
        }, ct);

    private async Task<long> InsertShowAsync(ShowRequest request, CancellationToken ct)
    {
        var show = new TvShow { Title = request.Title!.Trim() };
        Apply(request, show);
        db.TvShows.Add(show);
        await db.SaveChangesAsync(ct);
        await events.PublishAsync(new ContentChanged(Entity, show.Id, "CREATE", show.Title), ct);
        return show.Id;
    }

    private Task<ShowDto> ReadAsync(long id, CancellationToken ct) =>
        db.TvShows.AsNoTracking().Where(s => s.Id == id).Select(Mappings.Show).FirstAsync(ct);

    private async Task<TvShow> FindAsync(long id, CancellationToken ct) =>
        await db.TvShows.FirstOrDefaultAsync(s => s.Id == id, ct)
        ?? throw new NotFoundException("la serie", id);

    private static void Apply(ShowRequest request, TvShow show)
    {
        show.Title = request.Title!.Trim();
        show.OriginalTitle = request.OriginalTitle.Clean();
        show.ReleaseDate = request.ReleaseDate;
        show.AvailableGlobally = request.AvailableGlobally;
        show.Locale = request.Locale.Clean();
    }
}
