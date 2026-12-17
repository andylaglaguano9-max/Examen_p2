using Microsoft.AspNetCore.Authorization;

namespace StreamingApi.Security;

public record PermissionRequirement(string Permission) : IAuthorizationRequirement;

public class PermissionHandler : AuthorizationHandler<PermissionRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context, PermissionRequirement requirement)
    {
        ICurrentUser user = new Auth0UserAdapter(context.User);
        if (user.Permissions.Contains(requirement.Permission)) context.Succeed(requirement);
        return Task.CompletedTask;
    }
}
