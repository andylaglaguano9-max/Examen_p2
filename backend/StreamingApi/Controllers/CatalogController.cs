using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StreamingApi.Contracts;
using StreamingApi.Security;
using StreamingApi.Services;

namespace StreamingApi.Controllers;

/// <summary>CRUD común: consultar exige read:content; modificar exige manage:content.</summary>
[ApiController]
[Authorize(Permissions.Read)]
public abstract class CatalogController<TRequest, TItem, TDetail>(
    ICatalogReader<TItem, TDetail> reader,
    ICatalogWriter<TRequest, TItem> writer) : ControllerBase
{
    [HttpGet]
    public Task<Page<TItem>> Search(CancellationToken ct, [FromQuery] string? q, int page = 1, int size = 24) =>
        reader.SearchAsync(q, page, size, ct);

    [HttpGet("{id:long}")]
    public Task<TDetail> Get(long id, CancellationToken ct) => reader.GetAsync(id, ct);

    [HttpPost, Authorize(Permissions.Manage)]
    public async Task<ActionResult<TItem>> Create(TRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await writer.CreateAsync(request, ct));

    [HttpPut("{id:long}"), Authorize(Permissions.Manage)]
    public Task<TItem> Update(long id, TRequest request, CancellationToken ct) =>
        writer.UpdateAsync(id, request, ct);

    [HttpDelete("{id:long}"), Authorize(Permissions.Manage)]
    public async Task<IActionResult> Delete(long id, CancellationToken ct)
    {
        await writer.DeleteAsync(id, ct);
        return NoContent();
    }
}

[Route("api/movies")]
public class MoviesController(
    ICatalogReader<MovieDto, MovieDetail> reader, ICatalogWriter<MovieRequest, MovieDto> writer)
    : CatalogController<MovieRequest, MovieDto, MovieDetail>(reader, writer);

[Route("api/shows")]
public class ShowsController(
    ICatalogReader<ShowDto, ShowDetail> reader, ICatalogWriter<ShowRequest, ShowDto> writer,
    IShowRegistration registration)
    : CatalogController<ShowRequest, ShowDto, ShowDetail>(reader, writer)
{
    [HttpPost("with-seasons"), Authorize(Permissions.Manage)]
    public async Task<ActionResult<ShowDetail>> CreateWithSeasons(
        ShowWithSeasonsRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await registration.CreateWithSeasonsAsync(request, ct));
}

[Route("api/seasons")]
public class SeasonsController(
    ICatalogReader<SeasonDto, SeasonDto> reader, ICatalogWriter<SeasonRequest, SeasonDto> writer)
    : CatalogController<SeasonRequest, SeasonDto, SeasonDto>(reader, writer);
