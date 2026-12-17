using Microsoft.EntityFrameworkCore;
using StreamingApi.Domain;

namespace StreamingApi.Data;

public class StreamingDbContext(DbContextOptions<StreamingDbContext> options) : DbContext(options)
{
    public DbSet<Movie> Movies => Set<Movie>();
    public DbSet<TvShow> TvShows => Set<TvShow>();
    public DbSet<Season> Seasons => Set<Season>();
    public DbSet<ViewSummary> ViewSummaries => Set<ViewSummary>();
    public DbSet<AppUser> AppUsers => Set<AppUser>();
    public DbSet<ContentAudit> ContentAudits => Set<ContentAudit>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        // Los nombres de columnas se traducen a snake_case por convención (ver Program.cs).
        model.Entity<Movie>().ToTable("movie").HasQueryFilter(m => m.DeletedAt == null);
        model.Entity<TvShow>().ToTable("tv_show").HasQueryFilter(s => s.DeletedAt == null);
        model.Entity<Season>(season =>
        {
            season.ToTable("season").HasQueryFilter(s => s.DeletedAt == null);
            season.HasOne(s => s.TvShow)
                  .WithMany(t => t.Seasons)
                  .HasForeignKey(s => s.TvShowId)
                  .OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<ViewSummary>(view =>
        {
            view.ToTable("view_summary");
            view.Property(v => v.CumulativeWeeksInTop10).HasColumnName("cumulative_weeks_in_top10");
            view.HasOne(v => v.Movie).WithMany().HasForeignKey(v => v.MovieId);
            view.HasOne(v => v.Season).WithMany().HasForeignKey(v => v.SeasonId);
        });
        model.Entity<AppUser>().ToTable("app_user");
        model.Entity<ContentAudit>().ToTable("content_audit");
    }

    public override Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var entry in ChangeTracker.Entries<CatalogEntity>())
        {
            if (entry.State == EntityState.Added) entry.Entity.CreatedDate = now;
            if (entry.State is EntityState.Added or EntityState.Modified) entry.Entity.ModifiedDate = now;
        }
        return base.SaveChangesAsync(ct);
    }
}
