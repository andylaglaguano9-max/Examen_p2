using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using StreamingApi.Contracts;
using StreamingApi.Data;
using StreamingApi.Domain;
using StreamingApi.Security;
using StreamingApi.Services;

namespace StreamingApi.Controllers;

[ApiController, Route("api")]
public class PlatformController(IStatsService stats, StreamingDbContext db) : ControllerBase
{
    [HttpGet("public/config"), AllowAnonymous]
    public object Config([FromServices] Auth0Options auth0) =>
        new { auth0.Domain, auth0.ClientId, auth0.Audience }; // Datos públicos del cliente OAuth.

    [HttpGet("public/totals"), AllowAnonymous]
    public Task<CatalogTotals> Totals(CancellationToken ct) => stats.GetTotalsAsync(ct);

    [HttpGet("home"), Authorize(Permissions.Read)]
    public Task<HomeResponse> Home(CancellationToken ct) => stats.GetHomeAsync(ct);

    [HttpGet("stats"), Authorize(Permissions.Read)]
    public Task<StatsResponse> Stats(CancellationToken ct) => stats.GetStatsAsync(ct);

    [HttpGet("audit"), Authorize(Permissions.Manage)]
    public Task<List<AuditDto>> Audit(CancellationToken ct) =>
        db.ContentAudits.AsNoTracking().OrderByDescending(a => a.Id).Take(50)
            .Select(a => new AuditDto(a.OccurredAt, a.Entity, a.EntityId, a.Action, a.Title, a.Actor, a.RequestId))
            .ToListAsync(ct);
}

[ApiController, Route("api/session")]
public class SessionController(StreamingDbContext db, ICurrentUser user, ILogger<SessionController> logger)
    : ControllerBase
{
    /// <summary>El cliente lo llama al volver de Auth0; aquí ya se validó el JWT.</summary>
    [HttpPost("login")]
    public async Task<SessionDto> Login(CancellationToken ct)
    {
        var now = DateTimeOffset.UtcNow;
        var account = await db.AppUsers.FirstOrDefaultAsync(u => u.Subject == user.Subject, ct);
        if (account is null)
        {
            account = new AppUser
            {
                Subject = user.Subject, Provider = user.Provider, Role = user.Role, CreatedDate = now
            };
            db.AppUsers.Add(account);
        }
        account.Role = user.Role;
        account.LoginCount++;
        account.LastLogin = now;
        await db.SaveChangesAsync(ct);

        logger.LogInformation("{Operation} {Result} {Provider} {Role}", "LOGIN", "SUCCESS", user.Provider, user.Role);
        return new SessionDto(user.Role, user.Permissions, user.Provider, account.LoginCount);
    }

    [HttpGet]
    public SessionDto Current() => new(user.Role, user.Permissions, user.Provider, 0);

    [HttpPost("logout")]
    public IActionResult Logout()
    {
        logger.LogInformation("{Operation} {Result} {Provider} {Role}", "LOGOUT", "SUCCESS", user.Provider, user.Role);
        return NoContent();
    }

    /// <summary>Informa un inicio de sesión rechazado por el proveedor (por ejemplo, access_denied).</summary>
    [HttpPost("login-failure"), AllowAnonymous, EnableRateLimiting("login-failure")]
    public IActionResult LoginFailure(LoginFailureRequest request)
    {
        logger.LogWarning("{Operation} {Result}: {Reason}", "LOGIN", "REJECTED", request.Error);
        return NoContent();
    }
}
