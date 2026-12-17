using Microsoft.EntityFrameworkCore;
using StreamingApi.Contracts;
using StreamingApi.Data;

namespace StreamingApi.Services;

public class StatsService(StreamingDbContext db) : IStatsService
{
    private const string Weekly = "WEEKLY";
    private const string SemiAnnual = "SEMI_ANNUALLY";

    public async Task<CatalogTotals> GetTotalsAsync(CancellationToken ct) => new(
        await db.Movies.CountAsync(ct), await db.TvShows.CountAsync(ct), await db.Seasons.CountAsync(ct));

    public async Task<HomeResponse> GetHomeAsync(CancellationToken ct)
    {
        var week = await db.ViewSummaries.Where(v => v.Duration == Weekly)
            .OrderByDescending(v => v.StartDate).Select(v => new { v.StartDate, v.EndDate }).FirstOrDefaultAsync(ct);
        var rows = db.ViewSummaries.AsNoTracking()
            .Where(v => v.Duration == Weekly && week != null && v.StartDate == week.StartDate);

        var topMovies = await rows.Where(v => v.Movie != null).OrderByDescending(v => v.Views).Take(10)
            .Select(v => new RankedItem("movie", v.Movie!.Id, v.Movie.Title, null, v.HoursViewed,
                v.Views ?? 0, v.CumulativeWeeksInTop10)).ToListAsync(ct);
        var topShows = await rows.Where(v => v.Season != null && v.Season.TvShow != null)
            .OrderByDescending(v => v.Views).Take(10)
            .Select(v => new RankedItem("show", v.Season!.TvShow!.Id, v.Season.TvShow.Title, v.Season.Title,
                v.HoursViewed, v.Views ?? 0, v.CumulativeWeeksInTop10)).ToListAsync(ct);

        var movies = await db.Movies.AsNoTracking().Where(m => m.ReleaseDate != null)
            .OrderByDescending(m => m.ReleaseDate).ThenByDescending(m => m.Id).Take(14)
            .Select(Mappings.Movie).ToListAsync(ct);
        var shows = await db.TvShows.AsNoTracking().Where(s => s.ReleaseDate != null)
            .OrderByDescending(s => s.ReleaseDate).ThenByDescending(s => s.Id).Take(14)
            .Select(Mappings.Show).ToListAsync(ct);
        return new HomeResponse(week?.StartDate, week?.EndDate, topMovies, topShows, movies, shows);
    }

    public async Task<StatsResponse> GetStatsAsync(CancellationToken ct)
    {
        var totals = await GetTotalsAsync(ct);
        var semi = db.ViewSummaries.AsNoTracking().Where(v => v.Duration == SemiAnnual);

        var movies = await semi.Where(v => v.Movie != null)
            .GroupBy(v => new { v.Movie!.Id, v.Movie.Title })
            .Select(g => new { g.Key, Hours = g.Sum(v => (long)v.HoursViewed), Views = g.Sum(v => (long)(v.Views ?? 0)) })
            .OrderByDescending(x => x.Hours).Take(10).ToListAsync(ct);
        var shows = await semi.Where(v => v.Season != null && v.Season.TvShow != null)
            .GroupBy(v => new { v.Season!.TvShow!.Id, v.Season.TvShow.Title })
            .Select(g => new { g.Key, Hours = g.Sum(v => (long)v.HoursViewed), Views = g.Sum(v => (long)(v.Views ?? 0)) })
            .OrderByDescending(x => x.Hours).Take(10).ToListAsync(ct);

        var weeks = await db.ViewSummaries.AsNoTracking().Where(v => v.Duration == Weekly)
            .GroupBy(v => v.StartDate)
            .Select(g => new
            {
                Week = g.Key,
                Movies = g.Sum(v => v.MovieId != null ? (long)v.HoursViewed : 0),
                Shows = g.Sum(v => v.SeasonId != null ? (long)v.HoursViewed : 0)
            })
            .OrderByDescending(x => x.Week).Take(26).ToListAsync(ct);

        return new StatsResponse(totals.Movies, totals.Shows, totals.Seasons,
            [.. movies.Select(m => new RankedItem("movie", m.Key.Id, m.Key.Title, null, m.Hours, m.Views, null))],
            [.. shows.Select(s => new RankedItem("show", s.Key.Id, s.Key.Title, null, s.Hours, s.Views, null))],
            [.. weeks.OrderBy(w => w.Week).Select(w => new WeekTotal(w.Week, w.Movies, w.Shows))]);
    }
}
