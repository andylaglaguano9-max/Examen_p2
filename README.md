# Butaca: plataforma de streaming sobre NetflixDB

Aplicación web para consultar y administrar un catálogo de películas, series y temporadas.

| Componente | Tecnología |
|---|---|
| Backend | ASP.NET Core 10 (C#), Entity Framework Core 10 |
| Interfaz | React 19, TypeScript, Vite, servida con nginx |
| Base de datos | PostgreSQL 16 con NetflixDB |
| Identidad | Auth0 (OAuth 2.0 con PKCE, OpenID Connect, JWT RS256) |
| Observabilidad | Serilog, Grafana Alloy, Loki y Grafana |

## Requisitos

Docker Desktop y una cuenta gratuita de Auth0. No hace falta instalar .NET, Node ni PostgreSQL.

## 1. Configurar Auth0

1. **Applications > Create Application > Single Page Application.** En *Settings*, escriba `http://localhost:3000` en *Allowed Callback URLs*, *Allowed Logout URLs* y *Allowed Web Origins*. En *Refresh Token Rotation*, active la rotación.
2. **Applications > APIs > Create API**, con identificador `https://streaming-api` y algoritmo RS256. En *Settings*, active *Enable RBAC*, *Add Permissions in the Access Token* y *Allow Offline Access*, y en *Application Access Policy > User-delegated Access* elija *All apps allowed*. En *Permissions*, cree `read:content` y `manage:content`.
3. **User Management > Roles.** Cree `Lector` con `read:content` y `Administrador` con ambos permisos.
4. **Authentication > Social.** Active Google para la aplicación.
5. Después del primer inicio de sesión, asigne un rol a cada usuario en **User Management > Users > Roles**. El rol se aplica al volver a iniciar sesión.

## 2. Ejecutar

```bash
cp .env.example .env      # complete las claves y los datos de Auth0
docker compose up -d --build
```

La primera vez, PostgreSQL importa NetflixDB, lo que tarda alrededor de un minuto.

| Servicio | Dirección |
|---|---|
| Plataforma | http://localhost:3000 |
| Grafana (usuario `admin`, clave `GRAFANA_PASSWORD`) | http://localhost:3001/d/streaming |
| PostgreSQL (usuario `streaming`, base `netflixdb`) | localhost:5433 |

Si un puerto ya está ocupado, cambie `WEB_PORT`, `GRAFANA_PORT` o `DB_PORT` en `.env` y use la nueva dirección en Auth0. Las pruebas automáticas leen esos mismos valores.

Para empezar de cero, borrando los datos: `docker compose down -v`.

## Pruebas automáticas

Auth0 no permite fabricar tokens caducados o con firma falsa, así que las pruebas usan un emisor OIDC local (`tools/oidc-local`) que reemplaza a Auth0 solo en ese modo. La API valida los tokens con el mismo código.

```bash
docker compose -f docker-compose.yml -f docker-compose.pruebas.yml up -d --build
node tests/functional.mjs        # requiere Node 22
docker compose up -d --remove-orphans   # vuelve a Auth0
```

En Windows, `Get-Content -Raw tests/evidencias.ps1 | Invoke-Expression` prepara la terminal para ejecutarlas en una copia aislada (puertos 3090, 3091 y 5553) sin tocar los datos de la plataforma.

El resultado queda en `docs/resultados-pruebas.json`. La colección `tests/Butaca.postman_collection.json` permite repetir las solicitudes en Postman: copie el token de acceso de un administrador en la variable `token` y el de un lector en `tokenLector`.

## Estructura

```text
backend/StreamingApi/
  Controllers/   Endpoints HTTP
  Contracts/     Solicitudes, respuestas y validaciones
  Services/      Reglas de negocio e interfaces
  Observers/     Patrón Observer: auditoría y logs
  Security/      Auth0, JWT, permisos y patrón Adapter
  Errors/        Excepciones y respuestas de error
  Data/          Contexto de EF Core y transacciones
frontend/src/    Interfaz React
database/init/   01: NetflixDB original. 02: ampliación del esquema
observability/   Configuración de Alloy, Loki y Grafana
tests/           Pruebas funcionales y colección de Postman
tools/           Emisor OIDC local, solo para pruebas
```

## Modificaciones al esquema

Están en `database/init/02-ampliacion-esquema.sql`: eliminación lógica (`deleted_at`), índices únicos parciales, reglas `CHECK` y las tablas `app_user` y `content_audit`.

## Créditos

NetflixDB es un proyecto de Luis Rocha: https://github.com/lerocha/netflixdb
