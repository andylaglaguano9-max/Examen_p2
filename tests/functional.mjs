// Pruebas funcionales de extremo a extremo contra la plataforma en ejecución.
// Requiere el emisor local: ver "Pruebas automáticas" en README.md.
// Uso: node tests/functional.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const compose = ['compose', '-f', 'docker-compose.yml', '-f', 'docker-compose.pruebas.yml'];
const docker = (...args) => execFileSync('docker', [...compose, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sql = (query) => docker('exec', '-T', 'db', 'psql', '-U', 'streaming', '-d', 'netflixdb', '-Atc', query);
const env = Object.fromEntries(readFileSync('.env', 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
// Los puertos se toman del entorno o de .env, igual que en docker-compose.yml.
const port = (name, byDefault) => process.env[name] ?? env[name] ?? byDefault;
const BASE = `http://localhost:${port('WEB_PORT', 3000)}/api`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tokens = await (await fetch('http://localhost:9000/test/tokens')).json();
const results = [];

async function call(method, path, { as, body } = {}) {
  const response = await fetch(BASE + path, {
    method, headers: { ...(as && { Authorization: `Bearer ${tokens[as] ?? as}` }), 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, requestId: response.headers.get('x-request-id'), data: await response.json().catch(() => null) };
}
async function test(id, area, name, expected, run) {
  let actual;
  try { actual = await run(); } catch (e) { actual = `Excepción: ${e.message}`; }
  const ok = String(actual) === String(expected);
  results.push({ id, area, name, expected: String(expected), actual: String(actual), ok });
  console.log(`${ok ? 'PASA ' : 'FALLA'} ${id.padEnd(5)} ${name} | esperado: ${expected} | obtenido: ${actual}`);
}
const loki = async (query) => {
  const url = `http://localhost:${port('GRAFANA_PORT', 3001)}/api/datasources/proxy/uid/loki/loki/api/v1/query_range?since=1h&limit=100&query=${encodeURIComponent(query)}`;
  const r = await fetch(url, { headers: { Authorization: `Basic ${btoa(`admin:${env.GRAFANA_PASSWORD}`)}` } });
  return (await r.json()).data.result.flatMap((s) => s.values.map((v) => JSON.parse(v[1])));
};

const mark = `Prueba ${Date.now()}`;
const movie = { title: `${mark} película`, runtime: 95, availableGlobally: true, releaseDate: '2026-12-01', locale: 'es' };
const show = { title: `${mark} serie`, availableGlobally: false };
let m, s, t;

// Seguridad
await test('S1', 'Seguridad', 'Consulta con JWT válido de lector', 200, async () => (await call('GET', '/movies', { as: 'lector' })).status);
await test('S2', 'Seguridad', 'Consulta sin token', '401 TOKEN_MISSING', async () => { const r = await call('GET', '/movies'); return `${r.status} ${r.data.code}`; });
await test('S3', 'Seguridad', 'JWT caducado', '401 TOKEN_EXPIRED', async () => { const r = await call('GET', '/movies', { as: 'caducado' }); return `${r.status} ${r.data.code}`; });
await test('S4', 'Seguridad', 'JWT firmado con otra clave', '401 TOKEN_INVALID', async () => { const r = await call('GET', '/movies', { as: 'firmaInvalida' }); return `${r.status} ${r.data.code}`; });
await test('S5', 'Seguridad', 'JWT con el contenido alterado', '401 TOKEN_INVALID', async () => {
  const [h, p, f] = tokens.lector.split('.');
  const claims = JSON.parse(Buffer.from(p, 'base64url')); claims.permissions.push('manage:content');
  const r = await call('POST', '/movies', { as: [h, Buffer.from(JSON.stringify(claims)).toString('base64url'), f].join('.'), body: movie });
  return `${r.status} ${r.data.code}`; });
await test('S6', 'Seguridad', 'Lector intenta crear una película', '403 INSUFFICIENT_PERMISSION', async () => { const r = await call('POST', '/movies', { as: 'lector', body: movie }); return `${r.status} ${r.data.code}`; });
await test('S7', 'Seguridad', 'Usuario sin rol consulta el catálogo', 403, async () => (await call('GET', '/movies', { as: 'sinrol' })).status);

// CRUD de películas
await test('P1', 'CRUD películas', 'Crear', 201, async () => { const r = await call('POST', '/movies', { as: 'admin', body: movie }); m = r.data; return r.status; });
await test('P2', 'CRUD películas', 'La fila creada está en PostgreSQL', movie.title, () => sql(`select title from movie where id=${m.id}`));
await test('P3', 'CRUD películas', 'Consultar por título', 1, async () => (await call('GET', `/movies?q=${encodeURIComponent(movie.title)}`, { as: 'lector' })).data.total);
await test('P4', 'CRUD películas', 'Modificar la duración a 120', '200 / 120', async () => `${(await call('PUT', `/movies/${m.id}`, { as: 'admin', body: { ...movie, runtime: 120 } })).status} / ${sql(`select runtime from movie where id=${m.id}`)}`);
await test('P5', 'CRUD películas', 'Eliminar y volver a consultar', '204 / 404', async () => `${(await call('DELETE', `/movies/${m.id}`, { as: 'admin' })).status} / ${(await call('GET', `/movies/${m.id}`, { as: 'admin' })).status}`);
await test('P6', 'CRUD películas', 'La fila eliminada se conserva marcada', 't', () => sql(`select deleted_at is not null from movie where id=${m.id}`));

// CRUD de series y temporadas
await test('R1', 'CRUD series', 'Crear', 201, async () => { const r = await call('POST', '/shows', { as: 'admin', body: show }); s = r.data; return r.status; });
await test('R2', 'CRUD series', 'Modificar el título original', '200 / Original', async () => `${(await call('PUT', `/shows/${s.id}`, { as: 'admin', body: { ...show, originalTitle: 'Original' } })).status} / ${sql(`select original_title from tv_show where id=${s.id}`)}`);
const season = { title: `${mark} temporada`, seasonNumber: 1, runtime: 300 };
await test('T1', 'CRUD temporadas', 'Crear asociada a la serie', 201, async () => { const r = await call('POST', '/seasons', { as: 'admin', body: { tvShowId: s.id, season } }); t = r.data; return r.status; });
await test('T2', 'CRUD temporadas', 'La serie muestra su temporada', 1, async () => (await call('GET', `/shows/${s.id}`, { as: 'lector' })).data.seasons.length);
await test('T3', 'CRUD temporadas', 'Modificar la duración a 320', '200 / 320', async () => `${(await call('PUT', `/seasons/${t.id}`, { as: 'admin', body: { tvShowId: s.id, season: { ...season, runtime: 320 } } })).status} / ${sql(`select runtime from season where id=${t.id}`)}`);
await test('T4', 'CRUD temporadas', 'Eliminar', 204, async () => (await call('DELETE', `/seasons/${t.id}`, { as: 'admin' })).status);
await test('T5', 'CRUD temporadas', 'Crear en una serie inexistente', 404, async () => (await call('POST', '/seasons', { as: 'admin', body: { tvShowId: 999999999, season } })).status);

// Errores
await test('E1', 'Errores', 'Película sin título', '400 VALIDATION_ERROR', async () => { const r = await call('POST', '/movies', { as: 'admin', body: { ...movie, title: '' } }); return `${r.status} ${r.data.code}`; });
await test('E2', 'Errores', 'Película inexistente', '404 NOT_FOUND', async () => { const r = await call('GET', '/movies/999999999', { as: 'lector' }); return `${r.status} ${r.data.code}`; });
await test('E3', 'Errores', 'Serie con título repetido', '409 CONFLICT', async () => { const r = await call('POST', '/shows', { as: 'admin', body: show }); return `${r.status} ${r.data.code}`; });

// Transacciones
const bundle = (title, numbers) => ({ show: { ...show, title }, seasons: numbers.map((n, i) => ({ title: `${title} T${i + 1}`, seasonNumber: n, runtime: 200 })) });
const count = (title) => sql(`select (select count(*) from tv_show where title='${title}')||' serie, '||(select count(*) from season where title like '${title} T%')||' temporadas, '||(select count(*) from content_audit where title like '${title}%')||' auditorías'`);
let committed, rolledBack;
await test('A1', 'Transacciones', 'COMMIT: serie con dos temporadas', '201 / 1 serie, 2 temporadas, 3 auditorías', async () => { const title = `${mark} commit`; const r = await call('POST', '/shows/with-seasons', { as: 'admin', body: bundle(title, [1, 2]) }); committed = r; return `${r.status} / ${count(title)}`; });
await test('A2', 'Transacciones', 'ROLLBACK: la segunda temporada repite el número', '409 / 0 serie, 0 temporadas, 0 auditorías', async () => { const title = `${mark} rollback`; const r = await call('POST', '/shows/with-seasons', { as: 'admin', body: bundle(title, [1, 1]) }); rolledBack = r; return `${r.status} / ${count(title)}`; });
await test('A3', 'Transacciones', 'Eliminar la serie elimina también sus temporadas', '204 / 0', async () => `${(await call('DELETE', `/shows/${committed.data.show.id}`, { as: 'admin' })).status} / ${sql(`select count(*) from season where tv_show_id=${committed.data.show.id} and deleted_at is null`)}`);
await test('A4', 'Transacciones', 'No quedan temporadas sin serie', 0, () => sql('select count(*) from season s left join tv_show t on t.id=s.tv_show_id where t.id is null or (s.deleted_at is null and t.deleted_at is not null)'));

// Fallo interno real: se detiene la base de datos
let failure;
await test('E4', 'Errores', 'Base de datos detenida', '500 INTERNAL_ERROR', async () => { docker('stop', 'db'); try { failure = await call('GET', '/movies', { as: 'lector' }); } finally { docker('start', 'db'); } return `${failure.status} ${failure.data.code}`; });
await test('E5', 'Errores', 'La respuesta 500 no expone datos internos', 'sin datos internos', () => /npgsql|password|host=|exception| at /i.test(JSON.stringify(failure.data)) ? 'expone datos' : 'sin datos internos');

// Logs en Loki
// La entrega a Loki es asíncrona: se reintenta hasta 40 segundos.
const eventually = async (query, find) => {
  for (let i = 0; i < 20; i++) {
    const found = (await loki(query)).find(find);
    if (found) return found;
    await sleep(2000);
  }
};
await test('L1', 'Observabilidad', 'Loki localiza la transacción revertida por su identificador', 'ROLLBACK', async () => (await eventually(`{service="streaming-api"} | json | request_id="${rolledBack.requestId}"`, (e) => e.operation === 'SHOW_WITH_SEASONS_TX'))?.result);
await test('L2', 'Observabilidad', 'Loki guarda la excepción del error 500', true, async () => (await eventually(`{service="streaming-api",level="Error"} | json | request_id="${failure.requestId}"`, (e) => e.exception?.includes('Npgsql'))) !== undefined);
await test('L3', 'Observabilidad', 'Los logs no contienen tokens ni contraseñas', 0, () => docker('exec', '-T', 'api', 'sh', '-c', `cat /var/log/streaming/*.log | grep -cE 'eyJ[A-Za-z0-9_-]{10}|${env.POSTGRES_PASSWORD}' || true`));

await call('DELETE', `/shows/${s.id}`, { as: 'admin' });
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed} de ${results.length} pruebas superadas`);
writeFileSync('docs/resultados-pruebas.json', JSON.stringify({ fecha: new Date().toISOString(), superadas: passed, total: results.length, casos: results }, null, 2));
process.exit(passed === results.length ? 0 : 1);
