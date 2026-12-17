using System.ComponentModel.DataAnnotations;

namespace StreamingApi.Contracts;

// ---------- Solicitudes ----------

public record MovieRequest(
    [Required(ErrorMessage = "El título es obligatorio."), StringLength(255)] string? Title,
    [StringLength(255)] string? OriginalTitle,
    [Required(ErrorMessage = "La duración es obligatoria."),
               Range(1, 6000, ErrorMessage = "La duración debe estar entre 1 y 6000 minutos.")] long? Runtime,
    DateOnly? ReleaseDate,
    bool AvailableGlobally,
    [StringLength(10)] string? Locale);

public record ShowRequest(
    [Required(ErrorMessage = "El título es obligatorio."), StringLength(255)] string? Title,
    [StringLength(255)] string? OriginalTitle,
    DateOnly? ReleaseDate,
    bool AvailableGlobally,
    [StringLength(10)] string? Locale);

public record SeasonData(
    [Required(ErrorMessage = "El título de la temporada es obligatorio."), StringLength(255)] string? Title,
    [StringLength(255)] string? OriginalTitle,
    [Required(ErrorMessage = "El número de temporada es obligatorio."),
               Range(1, 9999, ErrorMessage = "El número de temporada debe ser mayor que cero.")] int? SeasonNumber,
    [Range(1, 100000, ErrorMessage = "La duración debe ser mayor que cero.")] long? Runtime,
    DateOnly? ReleaseDate);

public record SeasonRequest(
    [Required(ErrorMessage = "Debe indicar la serie.")] long? TvShowId,
    [Required] SeasonData Season);

public record ShowWithSeasonsRequest(
    [Required] ShowRequest Show,
    [Required, MinLength(1, ErrorMessage = "Incluya al menos una temporada."), MaxLength(50)]
    List<SeasonData> Seasons);

public record LoginFailureRequest(
    [Required, RegularExpression("^[a-z_]{3,40}$")] string Error);

// ---------- Respuestas ----------

public record Page<T>(IReadOnlyList<T> Items, int Number, int Size, int Total);

public record MovieDto(long Id, string Title, string? OriginalTitle, long? Runtime, DateOnly? ReleaseDate,
    bool? AvailableGlobally, string? Locale, DateTimeOffset ModifiedDate);

public record ShowDto(long Id, string Title, string? OriginalTitle, DateOnly? ReleaseDate,
    bool? AvailableGlobally, string? Locale, int SeasonCount, DateTimeOffset ModifiedDate);

public record SeasonDto(long Id, string Title, string? OriginalTitle, int? SeasonNumber, long? Runtime,
    DateOnly? ReleaseDate, long? TvShowId, string? ShowTitle, DateTimeOffset ModifiedDate);

public record PeriodViews(string Duration, DateOnly StartDate, DateOnly EndDate, int HoursViewed,
    int? Views, int? ViewRank, int? WeeksInTop10);

public record MovieDetail(MovieDto Movie, IReadOnlyList<PeriodViews> Views);

public record ShowDetail(ShowDto Show, IReadOnlyList<SeasonDto> Seasons, long TotalHoursViewed);

public record RankedItem(string Kind, long Id, string Title, string? Subtitle, long Hours, long Views, int? Weeks);

public record HomeResponse(DateOnly? WeekStart, DateOnly? WeekEnd,
    IReadOnlyList<RankedItem> TopMovies, IReadOnlyList<RankedItem> TopShows,
    IReadOnlyList<MovieDto> RecentMovies, IReadOnlyList<ShowDto> RecentShows);

public record WeekTotal(DateOnly WeekStart, long MovieHours, long ShowHours);

public record StatsResponse(int Movies, int Shows, int Seasons,
    IReadOnlyList<RankedItem> MostViewedMovies, IReadOnlyList<RankedItem> MostViewedShows,
    IReadOnlyList<WeekTotal> WeeklyHours);

public record CatalogTotals(int Movies, int Shows, int Seasons);

public record AuditDto(DateTimeOffset OccurredAt, string Entity, long EntityId, string Action,
    string Title, string Actor, string RequestId);

public record SessionDto(string Role, IReadOnlyCollection<string> Permissions, string Provider, int LoginCount);
