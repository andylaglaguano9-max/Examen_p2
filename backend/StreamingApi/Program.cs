using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Serilog;
using Serilog.Events;
using Serilog.Templates;
using StreamingApi.Contracts;
using StreamingApi.Data;
using StreamingApi.Errors;
using StreamingApi.Middleware;
using StreamingApi.Observers;
using StreamingApi.Security;
using StreamingApi.Services;

var builder = WebApplication.CreateBuilder(args);

// ---------- Logs estructurados: una línea JSON por evento ----------
var json = new ExpressionTemplate("""
    { {timestamp: UtcDateTime(@t), level: @l, service: 'streaming-api', operation: Operation, result: Result,
       request_id: CorrelationId, method: HttpMethod, path: Path, http_status: HttpStatus, duration_ms: DurationMs,
       entity: Entity, entity_id: EntityId, provider: Provider, role: Role, reason: Reason,
       message: @m, exception: @x} }

    """.Replace("\r\n", "\n").Replace("\n   ", " "));
builder.Host.UseSerilog((context, logs) => logs
    .MinimumLevel.Information()
    .MinimumLevel.Override("Microsoft", LogEventLevel.Warning)
    .MinimumLevel.Override("Microsoft.EntityFrameworkCore", LogEventLevel.Fatal)
    .MinimumLevel.Override("Microsoft.AspNetCore.Diagnostics", LogEventLevel.Fatal)
    .Enrich.FromLogContext()
    .WriteTo.Console(json)
    .WriteTo.File(json, context.Configuration["LogFile"] ?? "logs/streaming-api.log",
        rollOnFileSizeLimit: true, fileSizeLimitBytes: 20_000_000, retainedFileCountLimit: 5, shared: true));

// ---------- Persistencia ----------
builder.Services.AddDbContext<StreamingDbContext>(options => options
    .UseNpgsql(builder.Configuration.GetConnectionString("NetflixDb"))
    .UseSnakeCaseNamingConvention());
builder.Services.AddScoped<ITransactionRunner, TransactionRunner>();

// ---------- Servicios del catálogo, registrados por interfaz ----------
builder.Services.AddScoped<ICatalogReader<MovieDto, MovieDetail>, MovieService>();
builder.Services.AddScoped<ICatalogWriter<MovieRequest, MovieDto>, MovieService>();
builder.Services.AddScoped<ICatalogReader<ShowDto, ShowDetail>, ShowService>();
builder.Services.AddScoped<ICatalogWriter<ShowRequest, ShowDto>, ShowService>();
builder.Services.AddScoped<IShowRegistration, ShowService>();
builder.Services.AddScoped<ICatalogReader<SeasonDto, SeasonDto>, SeasonService>();
builder.Services.AddScoped<ICatalogWriter<SeasonRequest, SeasonDto>, SeasonService>();
builder.Services.AddScoped<IStatsService, StatsService>();

// ---------- Patrón Observer: agregar un observador no modifica los servicios ----------
builder.Services.AddScoped<IContentEventPublisher, ContentEventPublisher>();
builder.Services.AddScoped<IContentObserver, AuditTrailObserver>();
builder.Services.AddScoped<IContentObserver, ContentLogObserver>();

// ---------- Seguridad y errores ----------
builder.Services.AddAuth0(builder.Configuration);
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddFixedWindowLimiter("login-failure", limiter =>
    {
        limiter.PermitLimit = 20;
        limiter.Window = TimeSpan.FromMinutes(1);
    });
});
builder.Services.AddHealthChecks();
builder.Services.AddControllers().ConfigureApiBehaviorOptions(options =>
    options.InvalidModelStateResponseFactory = context =>
    {
        var detail = string.Join(" ", context.ModelState.Values.SelectMany(v => v.Errors)
            .Select(e => e.ErrorMessage.Contains("JSON", StringComparison.OrdinalIgnoreCase)
                ? "El formato de un campo no es válido." : e.ErrorMessage).Distinct());
        var error = new ErrorInfo(400, "VALIDATION_ERROR", ErrorCatalog.TitleFor(400), detail);
        context.HttpContext.RequestServices.GetRequiredService<ILogger<Program>>()
            .LogWarning("{Operation} {Result} {HttpStatus}: {Reason}", "VALIDATION", error.Code, 400, detail);
        return new ObjectResult(GlobalExceptionHandler.ToProblem(context.HttpContext, error)) { StatusCode = 400 };
    });

var app = builder.Build();

app.UseMiddleware<RequestLogMiddleware>();
app.UseExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapHealthChecks("/health").AllowAnonymous();
app.MapControllers();

app.Run();
