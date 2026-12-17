using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace StreamingApi.Errors;

public record ErrorInfo(int Status, string Code, string Title, string Detail);

/// <summary>Traduce cualquier excepción a una respuesta que no expone detalles internos.</summary>
public static class ErrorCatalog
{
    public static ErrorInfo Describe(Exception exception) => exception switch
    {
        AppException e => new(e.Status, e.Code, TitleFor(e.Status), e.Message),
        DbUpdateException { InnerException: PostgresException pg } => FromPostgres(pg),
        BadHttpRequestException e => new(e.StatusCode, "BAD_REQUEST", TitleFor(e.StatusCode),
            "La solicitud no se pudo interpretar."),
        _ => new(500, "INTERNAL_ERROR", TitleFor(500),
            "Ocurrió un error interno. Use el identificador de la solicitud para reportarlo.")
    };

    private static ErrorInfo FromPostgres(PostgresException pg) => pg.SqlState switch
    {
        PostgresErrorCodes.UniqueViolation => new(409, "CONFLICT", TitleFor(409),
            pg.ConstraintName switch
            {
                "uq_tv_show_title_active" => "Ya existe una serie activa con ese título.",
                "uq_movie_title_runtime_active" => "Ya existe una película activa con ese título y duración.",
                "uq_season_number_active" => "La serie ya tiene una temporada con ese número.",
                _ => "El registro ya existe."
            }),
        PostgresErrorCodes.ForeignKeyViolation => new(409, "REFERENCE_CONFLICT", TitleFor(409),
            "El registro está relacionado con otro que no existe o que depende de él."),
        PostgresErrorCodes.CheckViolation => new(400, "VALIDATION_ERROR", TitleFor(400),
            "Un valor no cumple las reglas de la base de datos."),
        _ => new(500, "INTERNAL_ERROR", TitleFor(500),
            "Ocurrió un error interno. Use el identificador de la solicitud para reportarlo.")
    };

    public static string TitleFor(int status) => status switch
    {
        400 => "Solicitud inválida",
        401 => "Autenticación requerida",
        403 => "Acceso denegado",
        404 => "Recurso no encontrado",
        409 => "Conflicto de datos",
        429 => "Demasiadas solicitudes",
        _ => "Error interno"
    };
}
