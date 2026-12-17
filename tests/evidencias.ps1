# Prepara una copia aislada de la plataforma (base y puertos propios) para ejecutar las pruebas.
# Uso: Get-Content -Raw tests/evidencias.ps1 | Invoke-Expression
$env:COMPOSE_PROJECT_NAME = 'butaca-pruebas'
$env:COMPOSE_FILE = 'docker-compose.yml;docker-compose.pruebas.yml'
$env:WEB_PORT = '3090'; $env:GRAFANA_PORT = '3091'; $env:DB_PORT = '5553'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
function tokens { $script:tk = Invoke-RestMethod http://localhost:9000/test/tokens }
# Envia una solicitud a la API y muestra la respuesta y el codigo HTTP.
function api($method, $path, $body, $as = 'admin') {
  Write-Host "> $method /api$path  $body" -ForegroundColor Cyan
  $h = @('-s', '-w', '\nHTTP %{http_code}\n', '-X', $method, '-H', "Authorization: Bearer $($tk.$as)", '-H', 'Content-Type: application/json')
  $url = "http://localhost:$env:WEB_PORT/api$path"
  if ($body) { $body | curl.exe @h --data-binary '@-' $url } else { curl.exe @h $url }
}
function consulta($sql) { docker compose exec -T db psql -U streaming -d netflixdb -P footer=off -c $sql }
