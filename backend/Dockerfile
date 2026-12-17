FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS build
WORKDIR /src
COPY StreamingApi/StreamingApi.csproj StreamingApi/
RUN dotnet restore StreamingApi/StreamingApi.csproj
COPY StreamingApi/ StreamingApi/
RUN dotnet publish StreamingApi/StreamingApi.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine
WORKDIR /app
COPY --from=build /app .
RUN mkdir -p /var/log/streaming && chown app:app /var/log/streaming
USER app
ENV ASPNETCORE_HTTP_PORTS=8080 LogFile=/var/log/streaming/streaming-api.log
EXPOSE 8080
ENTRYPOINT ["dotnet", "StreamingApi.dll"]
