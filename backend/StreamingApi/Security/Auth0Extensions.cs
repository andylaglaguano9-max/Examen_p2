using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.IdentityModel.Tokens;
using StreamingApi.Errors;

namespace StreamingApi.Security;

public class Auth0Options
{
    public string Domain { get; set; } = "";
    public string ClientId { get; set; } = "";
    public string Audience { get; set; } = "";

    /// <summary>Solo para el emisor local de pruebas; vacío cuando se usa Auth0.</summary>
    public string InternalMetadataAddress { get; set; } = "";

    public string Issuer => Domain.StartsWith("http") ? $"{Domain}/" : $"https://{Domain}/";
}

public static class Auth0Extensions
{
    public static void AddAuth0(this IServiceCollection services, IConfiguration configuration)
    {
        var auth0 = configuration.GetSection("Auth0").Get<Auth0Options>() ?? new Auth0Options();
        if (auth0.Domain == "" || auth0.ClientId == "" || auth0.Audience == "")
            throw new InvalidOperationException(
                "Faltan AUTH0_DOMAIN, AUTH0_CLIENT_ID o AUTH0_AUDIENCE en el archivo .env.");
        services.AddSingleton(auth0);

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
        {
            // La clave pública se descarga del JWKS publicado por el emisor.
            options.Authority = auth0.Issuer;
            if (auth0.InternalMetadataAddress != "")
            {
                options.MetadataAddress = auth0.InternalMetadataAddress;
                options.RequireHttpsMetadata = false;
            }
            options.MapInboundClaims = false;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = auth0.Issuer,
                ValidateAudience = true,
                ValidAudience = auth0.Audience,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(5),
                ValidateIssuerSigningKey = true,
                ValidAlgorithms = [SecurityAlgorithms.RsaSha256]
            };
            options.Events = new JwtBearerEvents
            {
                OnChallenge = RejectAsync,
                OnForbidden = DenyAsync
            };
        });

        services.AddSingleton<IAuthorizationHandler, PermissionHandler>();
        services.AddAuthorizationBuilder()
            .AddPolicy(Permissions.Read, p => p.AddRequirements(new PermissionRequirement(Permissions.Read)))
            .AddPolicy(Permissions.Manage, p => p.AddRequirements(new PermissionRequirement(Permissions.Manage)))
            // Todo endpoint exige autenticación salvo que declare lo contrario.
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser>(sp =>
            new Auth0UserAdapter(sp.GetRequiredService<IHttpContextAccessor>().HttpContext?.User));
    }

    private static async Task RejectAsync(JwtBearerChallengeContext context)
    {
        context.HandleResponse();
        var (code, detail) = context.AuthenticateFailure switch
        {
            null => ("TOKEN_MISSING", "Debe iniciar sesión para usar este recurso."),
            SecurityTokenExpiredException => ("TOKEN_EXPIRED", "La sesión ha caducado."),
            _ => ("TOKEN_INVALID", "El token de acceso no es válido.")
        };
        Logger(context.HttpContext).LogWarning("{Operation} {Result} {HttpStatus}: {Reason}",
            "AUTH_REJECTED", code, 401, context.AuthenticateFailure?.GetType().Name ?? "SinToken");
        context.Response.Headers.WWWAuthenticate = "Bearer";
        await GlobalExceptionHandler.WriteAsync(context.HttpContext,
            new ErrorInfo(401, code, ErrorCatalog.TitleFor(401), detail));
    }

    private static async Task DenyAsync(ForbiddenContext context)
    {
        var user = new Auth0UserAdapter(context.HttpContext.User);
        Logger(context.HttpContext).LogWarning("{Operation} {Result} {HttpStatus} {Role}",
            "ACCESS_DENIED", "INSUFFICIENT_PERMISSION", 403, user.Role);
        await GlobalExceptionHandler.WriteAsync(context.HttpContext,
            new ErrorInfo(403, "INSUFFICIENT_PERMISSION", ErrorCatalog.TitleFor(403),
                "Su usuario no tiene permiso para realizar esta operación."));
    }

    private static ILogger Logger(HttpContext context) =>
        context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("StreamingApi.Security");
}
