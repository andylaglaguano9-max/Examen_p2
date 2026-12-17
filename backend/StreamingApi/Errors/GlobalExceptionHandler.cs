using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using StreamingApi.Middleware;

namespace StreamingApi.Errors;

public class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext context, Exception exception, CancellationToken ct)
    {
        var error = ErrorCatalog.Describe(exception);

        if (error.Status >= 500)
            // El detalle técnico queda en el log; el cliente solo recibe el identificador.
            logger.LogError(exception, "{Operation} {Result} {HttpStatus}",
                "EXCEPTION", error.Code, error.Status);
        else
            logger.LogWarning("{Operation} {Result} {HttpStatus}: {Reason}",
                "EXCEPTION", error.Code, error.Status, error.Detail);

        await WriteAsync(context, error);
        return true;
    }

    public static async Task WriteAsync(HttpContext context, ErrorInfo error)
    {
        context.Response.StatusCode = error.Status;
        await context.Response.WriteAsJsonAsync(
            ToProblem(context, error), options: null, contentType: "application/problem+json");
    }

    public static ProblemDetails ToProblem(HttpContext context, ErrorInfo error) => new()
    {
        Status = error.Status,
        Title = error.Title,
        Detail = error.Detail,
        Instance = context.Request.Path,
        Extensions = { ["code"] = error.Code, ["requestId"] = context.RequestId() }
    };
}
