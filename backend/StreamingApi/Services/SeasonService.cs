using Microsoft.EntityFrameworkCore;
using StreamingApi.Contracts;
using StreamingApi.Data;
using StreamingApi.Domain;
using StreamingApi.Errors;
using StreamingApi.Observers;

namespace StreamingApi.Services;

public class SeasonService(StreamingDbContext db, ITransactionRunner transactions, IContentEventPublisher events)
    : ICatalogReader<SeasonDto, SeasonDto>, ICatalogWriter<SeasonRequest, SeasonDto>
{
    private const string Entity = "season";

    public Task<Page<SeasonDto>> SearchAsync(string? title, int page, int size, CancellationToken ct) =>
        db.Seasons.AsNoTracking().WhereTitleContains(title).ToPageAsync(Mappings.Season, page, size, ct);

    public async Task<SeasonDto> GetAsync(long id, CancellationToken ct) =>
        await db.Seasons.AsNoTracking().Where(s => s.Id == id).Select(Mappings.Season).FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("la temporada", id);

    public async Task<SeasonDto> CreateAsync(SeasonRequest request, CancellationToken ct)
    {
        var id = await transactions.ExecuteAsync("SEASON_CREATE_TX", async () =>
        {
            await EnsureUsableAsync(request, null, ct);
            var season = Build(request.TvShowId!.Value, request.Season);
            db.Seasons.Add(season);
            await db.SaveChangesAsync(ct);
            await events.PublishAsync(new ContentChanged(Entity, season.Id, "CREATE", season.Title), ct);
            return season.Id;
        }, ct);
        return await GetAsync(id, ct);
    }

    public async Task<SeasonDto> UpdateAsync(long id, SeasonRequest request, CancellationToken ct)
    {
        await transactions.ExecuteAsync("SEASON_UPDATE_TX", async () =>
        {
            var season = await FindAsync(id, ct);
            // Las temporadas originales pueden compartir número; solo se revisa si cambia.
            if (season.SeasonNumber != request.Season.SeasonNumber || season.TvShowId != request.TvShowId)
                await EnsureUsableAsync(request, id, ct);
            season.TvShowId = request.TvShowId;
            Apply(request.Season, season);
            await db.SaveChangesAsync(ct);
            await events.PublishAsync(new ContentChanged(Entity, id, "UPDATE", season.Title), ct);
            return true;
        }, ct);
        return await GetAsync(id, ct);
    }

    public Task DeleteAsync(long id, CancellationToken ct) =>
        transactions.ExecuteAsync("SEASON_DELETE_TX", async () =>
        {
            var season = await FindAsync(id, ct);
            season.DeletedAt = DateTimeOffset.UtcNow;
            await events.PublishAsync(new ContentChanged(Entity, id, "DELETE", season.Title), ct);
            return true;
        }, ct);

    internal static Season Build(long showId, SeasonData data)
    {
        var season = new Season { Title = data.Title!.Trim(), TvShowId = showId, CreatedByApp = true };
        Apply(data, season);
        return season;
    }

    private async Task EnsureUsableAsync(SeasonRequest request, long? currentId, CancellationToken ct)
    {
        // FOR SHARE impide que otra transacción elimine la serie mientras se agrega la temporada.
        var show = await db.TvShows
            .FromSql($"SELECT * FROM tv_show WHERE id = {request.TvShowId} FOR SHARE")
            .AsNoTracking().FirstOrDefaultAsync(ct);
        if (show is null) throw new NotFoundException("la serie", request.TvShowId!.Value);

        if (await db.Seasons.AnyAsync(s => s.TvShowId == request.TvShowId && s.Id != currentId
                                           && s.SeasonNumber == request.Season.SeasonNumber, ct))
            throw new ConflictException("La serie ya tiene una temporada con ese número.");
    }

    private async Task<Season> FindAsync(long id, CancellationToken ct) =>
        await db.Seasons.FirstOrDefaultAsync(s => s.Id == id, ct)
        ?? throw new NotFoundException("la temporada", id);

    private static void Apply(SeasonData data, Season season)
    {
        season.Title = data.Title!.Trim();
        season.OriginalTitle = data.OriginalTitle.Clean();
        season.SeasonNumber = data.SeasonNumber;
        season.Runtime = data.Runtime;
        season.ReleaseDate = data.ReleaseDate;
    }
}
