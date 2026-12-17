using System.Security.Claims;

namespace StreamingApi.Security;

public static class Permissions
{
    public const string Read = "read:content";
    public const string Manage = "manage:content";
}

/// <summary>Usuario tal como lo entiende la aplicación, sin depender del proveedor.</summary>
public interface ICurrentUser
{
    string Subject { get; }
    string Provider { get; }
    string Role { get; }
    IReadOnlySet<string> Permissions { get; }
}

/// <summary>
/// Adapter: convierte los claims propios de Auth0 ("sub" con prefijo de conexión y el
/// arreglo "permissions") en la interfaz ICurrentUser que usa el resto del sistema.
/// </summary>
public class Auth0UserAdapter : ICurrentUser
{
    public Auth0UserAdapter(ClaimsPrincipal? principal)
    {
        Subject = principal?.FindFirstValue("sub") ?? "anonimo";
        // Auth0 antepone la conexión al identificador: "google-oauth2|1234567890".
        Provider = Subject.Split('|') is [var connection, _, ..] ? connection : "desconocido";
        Permissions = principal?.FindAll("permissions").Select(c => c.Value).ToHashSet() ?? [];
    }

    public string Subject { get; }
    public string Provider { get; }
    public IReadOnlySet<string> Permissions { get; }

    public string Role =>
        Permissions.Contains(Security.Permissions.Manage) ? "ADMINISTRADOR" :
        Permissions.Contains(Security.Permissions.Read) ? "LECTOR" : "SIN_ROL";
}
