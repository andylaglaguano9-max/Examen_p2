using Microsoft.EntityFrameworkCore;
using StreamingApi.Contracts;
using StreamingApi.Data;
using StreamingApi.Domain;
using StreamingApi.Errors;
using StreamingApi.Observers;

namespace StreamingApi.Services;

public class MovieService(StreamingDbContext db, ITransactionRunner transactions, IContentEventPublisher events)
    : ICatalogReader<MovieDto, MovieDetail>, ICatalogWriter<MovieRequest, MovieDto>
{
    private const string Entity = "movie";

    public Task<Page<MovieDto>> SearchAsync(string? title, int page, int size, CancellationToken ct) =>
        db.Movies.AsNoTracking().WhereTitleContains(title).ToPageAsync(Mappings.Movie, page, size, ct);

    public async Task<MovieDetail> GetAsync(long id, CancellationToken ct)
    {
        var movie = await db.Movies.AsNoTracking().Where(m => m.Id == id).Select(Mappings.Movie)
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundException("la película", id);
        var views = await db.ViewSummaries.AsNoTracking().Where(v => v.MovieId == id)
            .OrderByDescending(v => v.StartDate)
            .Select(v => new PeriodViews(v.Duration, v.StartDate, v.EndDate, v.HoursViewed, v.Views,
                v.ViewRank, v.CumulativeWeeksInTop10))
            .Take(30).ToListAsync(ct);
        return new MovieDetail(movie, views);
    }

    public Task<MovieDto> CreateAsync(MovieRequest request, CancellationToken ct) =>
        transactions.ExecuteAsync("MOVIE_CREATE_TX", async () =>
        {
            var movie = new Movie { Title = request.Title!.Trim() };
            Apply(request, movie);
            db.Movies.Add(movie);
            await db.SaveChangesAsync(ct);
            await events.PublishAsync(new ContentChanged(Entity, movie.Id, "CREATE", movie.Title), ct);
            return Map(movie);
        }, ct);

    public Task<MovieDto> UpdateAsync(long id, MovieRequest request, CancellationToken ct) =>
        transactions.ExecuteAsync("MOVIE_UPDATE_TX", async () =>
        {
            var movie = await FindAsync(id, ct);
            Apply(request, movie);
            await db.SaveChangesAsync(ct);
            await events.PublishAsync(new ContentChanged(Entity, id, "UPDATE", movie.Title), ct);
            return Map(movie);
        }, ct);

    public Task DeleteAsync(long id, CancellationToken ct) =>
        transactions.ExecuteAsync("MOVIE_DELETE_TX", async () =>
        {
            var movie = await FindAsync(id, ct);
            movie.DeletedAt = DateTimeOffset.UtcNow; // Eliminación lógica: view_summary se conserva.
            await events.PublishAsync(new ContentChanged(Entity, id, "DELETE", movie.Title), ct);
            return true;
        }, ct);

    private async Task<Movie> FindAsync(long id, CancellationToken ct) =>
        await db.Movies.FirstOrDefaultAsync(m => m.Id == id, ct)
        ?? throw new NotFoundException("la película", id);

    private static void Apply(MovieRequest request, Movie movie)
    {
        movie.Title = request.Title!.Trim();
        movie.OriginalTitle = request.OriginalTitle.Clean();
        movie.Runtime = request.Runtime;
        movie.ReleaseDate = request.ReleaseDate;
        movie.AvailableGlobally = request.AvailableGlobally;
        movie.Locale = request.Locale.Clean();
    }

    private static MovieDto Map(Movie m) => new(m.Id, m.Title, m.OriginalTitle, m.Runtime,
        m.ReleaseDate, m.AvailableGlobally, m.Locale, m.ModifiedDate);
}
