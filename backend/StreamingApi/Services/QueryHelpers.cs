using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using StreamingApi.Contracts;
using StreamingApi.Domain;
using StreamingApi.Errors;

namespace StreamingApi.Services;

public static class QueryHelpers
{
    public static IQueryable<T> WhereTitleContains<T>(this IQueryable<T> query, string? text)
        where T : CatalogEntity
    {
        if (string.IsNullOrWhiteSpace(text)) return query;
        // Se escapan los comodines para que "%" se busque como texto.
        var term = text.Trim().Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
        return query.Where(x => EF.Functions.ILike(x.Title, $"%{term}%", @"\")
            || (x.OriginalTitle != null && EF.Functions.ILike(x.OriginalTitle, $"%{term}%", @"\")));
    }

    public static async Task<Page<TDto>> ToPageAsync<T, TDto>(this IQueryable<T> query,
        Expression<Func<T, TDto>> map, int page, int size, CancellationToken ct) where T : CatalogEntity
    {
        if (page is < 1 or > 100_000 || size is < 1 or > 100)
            throw new InvalidRequestException("La página debe ser mayor que cero y el tamaño estar entre 1 y 100.");
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(x => x.ReleaseDate.HasValue).ThenByDescending(x => x.ReleaseDate).ThenBy(x => x.Id)
            .Skip((page - 1) * size).Take(size).Select(map).ToListAsync(ct);
        return new Page<TDto>(items, page, size, total);
    }

    public static string? Clean(this string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public static class Mappings
{
    public static readonly Expression<Func<Movie, MovieDto>> Movie = m => new MovieDto(
        m.Id, m.Title, m.OriginalTitle, m.Runtime, m.ReleaseDate, m.AvailableGlobally, m.Locale, m.ModifiedDate);

    public static readonly Expression<Func<TvShow, ShowDto>> Show = s => new ShowDto(
        s.Id, s.Title, s.OriginalTitle, s.ReleaseDate, s.AvailableGlobally, s.Locale,
        s.Seasons.Count, s.ModifiedDate);

    public static readonly Expression<Func<Season, SeasonDto>> Season = s => new SeasonDto(
        s.Id, s.Title, s.OriginalTitle, s.SeasonNumber, s.Runtime, s.ReleaseDate, s.TvShowId,
        s.TvShow!.Title, s.ModifiedDate);
}
