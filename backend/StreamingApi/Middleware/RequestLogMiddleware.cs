using System.Diagnostics;
using System.Text.RegularExpressions;
using Serilog.Context;

namespace StreamingApi.Middleware;

/// <summary>Asigna un identificador a cada solicitud y registra su inicio y su final.</summary>
public partial class RequestLogMiddleware(RequestDelegate next, ILogger<RequestLogMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        if (context.Request.Path.StartsWithSegments("/health"))
        {
            await next(context);
            return;
        }

        var received = context.Request.Headers[RequestIdExtensions.Header].ToString();
        var requestId = SafeId().IsMatch(received) ? received : Guid.NewGuid().ToString("N");
        context.Items[RequestIdExtensions.Key] = requestId;
        // Se agrega al enviar la respuesta: el manejador de excepciones borra los encabezados previos.
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[RequestIdExtensions.Header] = requestId;
            return Task.CompletedTask;
        });

        // Se registra la ruta sin parámetros ni encabezados: ahí podrían viajar datos sensibles.
        using (LogContext.PushProperty("CorrelationId", requestId))
        using (LogContext.PushProperty("HttpMethod", context.Request.Method))
        using (LogContext.PushProperty("Path", context.Request.Path.Value))
        {
            var clock = Stopwatch.StartNew();
            logger.LogInformation("{Operation} {Result}", "REQUEST_RECEIVED", "STARTED");
            await next(context);

            var status = context.Response.StatusCode;
            var level = status >= 500 ? LogLevel.Error : status >= 400 ? LogLevel.Warning : LogLevel.Information;
            logger.Log(level, "{Operation} {Result} {HttpStatus} {DurationMs}",
                "REQUEST_COMPLETED", status < 400 ? "OK" : "FAILED", status,
                Math.Round(clock.Elapsed.TotalMilliseconds, 2));
        }
    }

    [GeneratedRegex("^[A-Za-z0-9-]{8,64}$")]
    private static partial Regex SafeId();
}

public static class RequestIdExtensions
{
    public const string Header = "X-Request-Id";
    public const string Key = "RequestId";

    public static string RequestId(this HttpContext context) =>
        context.Items[Key] as string ?? context.TraceIdentifier;
}
