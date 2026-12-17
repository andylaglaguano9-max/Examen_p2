namespace StreamingApi.Errors;

/// <summary>Error previsto por el negocio, con un código HTTP y un mensaje seguro para el cliente.</summary>
public abstract class AppException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
}

public class InvalidRequestException(string message)
    : AppException(StatusCodes.Status400BadRequest, "VALIDATION_ERROR", message);

public class NotFoundException(string entity, long id)
    : AppException(StatusCodes.Status404NotFound, "NOT_FOUND", $"No existe {entity} con id {id}.");

public class ConflictException(string message)
    : AppException(StatusCodes.Status409Conflict, "CONFLICT", message);
