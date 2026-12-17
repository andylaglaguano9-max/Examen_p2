namespace StreamingApi.Domain;

/// <summary>Contenido que se retira del catálogo sin borrar su fila.</summary>
public interface ISoftDeletable
{
    DateTimeOffset? DeletedAt { get; set; }
}

public abstract class CatalogEntity : ISoftDeletable
{
    public long Id { get; set; }
    public required string Title { get; set; }
    public string? OriginalTitle { get; set; }
    public DateOnly? ReleaseDate { get; set; }
    public DateTimeOffset CreatedDate { get; set; }
    public DateTimeOffset ModifiedDate { get; set; }
    public DateTimeOffset? DeletedAt { get; set; }
}

public class Movie : CatalogEntity
{
    public long? Runtime { get; set; }
    public bool? AvailableGlobally { get; set; }
    public string? Locale { get; set; }
}

public class TvShow : CatalogEntity
{
    public bool? AvailableGlobally { get; set; }
    public string? Locale { get; set; }
    public List<Season> Seasons { get; set; } = [];
}

public class Season : CatalogEntity
{
    public long? Runtime { get; set; }
    public int? SeasonNumber { get; set; }
    public long? TvShowId { get; set; }
    public TvShow? TvShow { get; set; }
    public bool CreatedByApp { get; set; }
}

public class ViewSummary
{
    public long Id { get; set; }
    public required string Duration { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public int HoursViewed { get; set; }
    public int? Views { get; set; }
    public int? ViewRank { get; set; }
    public int? CumulativeWeeksInTop10 { get; set; }
    public long? MovieId { get; set; }
    public Movie? Movie { get; set; }
    public long? SeasonId { get; set; }
    public Season? Season { get; set; }
}

public class AppUser
{
    public long Id { get; set; }
    public required string Subject { get; set; }
    public required string Provider { get; set; }
    public required string Role { get; set; }
    public int LoginCount { get; set; }
    public DateTimeOffset CreatedDate { get; set; }
    public DateTimeOffset LastLogin { get; set; }
}

public class ContentAudit
{
    public long Id { get; set; }
    public DateTimeOffset OccurredAt { get; set; }
    public required string Entity { get; set; }
    public long EntityId { get; set; }
    public required string Action { get; set; }
    public required string Title { get; set; }
    public required string Actor { get; set; }
    public required string RequestId { get; set; }
}
