// Emisor OIDC LOCAL DE PRUEBAS. No es Auth0 y no debe usarse en producción.
// Reproduce los endpoints que usa la plataforma para poder ejecutar las pruebas
// automáticas sin una cuenta: firma JWT RS256 y publica su clave en JWKS.
import { createServer } from 'node:http';
import { createHash, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';

const ISSUER = process.env.ISSUER ?? 'http://localhost:9000/';
const CLIENT = process.env.CLIENT_ID ?? 'cliente-local';
const AUDIENCE = process.env.AUDIENCE ?? 'https://streaming-api';
const ORIGIN = process.env.APP_ORIGIN ?? 'http://localhost:3000';
const INTERNAL = process.env.INTERNAL_URL ?? ISSUER;
const KID = 'clave-local-1';

const key = generateKeyPairSync('rsa', { modulusLength: 2048 });
const strangerKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const users = {
  admin: { sub: 'local|administrador', name: 'Administrador de prueba', permissions: ['read:content', 'manage:content'] },
  lector: { sub: 'local|lector', name: 'Lector de prueba', permissions: ['read:content'] },
  sinrol: { sub: 'local|sinrol', name: 'Usuario sin rol', permissions: [] },
};
const codes = new Map();
const refresh = new Map();

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
function sign(payload, privateKey = key.privateKey) {
  const body = `${b64({ alg: 'RS256', typ: 'JWT', kid: KID })}.${b64(payload)}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey).toString('base64url')}`;
}
function accessToken(user, { ttl = 3600, privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ iss: ISSUER, sub: user.sub, aud: AUDIENCE, iat: Math.min(now, now + ttl - 60), exp: now + ttl,
    azp: CLIENT, scope: 'openid profile email offline_access', permissions: user.permissions }, privateKey);
}
function tokens(session) {
  const now = Math.floor(Date.now() / 1000);
  const user = users[session.user];
  const refreshToken = randomBytes(24).toString('base64url');
  refresh.set(refreshToken, session);
  return { access_token: accessToken(user), refresh_token: refreshToken, token_type: 'Bearer', expires_in: 3600,
    scope: 'openid profile email offline_access',
    id_token: sign({ iss: ISSUER, aud: CLIENT, sub: user.sub, name: user.name, nonce: session.nonce, iat: now, exp: now + 3600 }) };
}
const page = (query) => `<!doctype html><meta charset="utf-8"><title>Emisor local de pruebas</title>
<style>body{font:16px system-ui;background:#eef0f3;display:grid;place-items:center;min-height:100vh;margin:0}
main{background:#fff;padding:32px;border-radius:8px;max-width:380px}a{display:block;padding:12px;margin:8px 0;border:1px solid #667;border-radius:6px;color:#123;text-decoration:none}</style>
<main><h1 style="font-size:20px">Emisor local de pruebas</h1><p>No es Auth0. Elija un usuario ficticio.</p>
${Object.entries(users).map(([id, u]) => `<a href="/choose?${query}&user=${id}">${u.name}</a>`).join('')}
<a href="/choose?${query}&user=cancel">Cancelar</a></main>`;

createServer(async (req, res) => {
  const url = new URL(req.url, ISSUER);
  const send = (status, body, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Access-Control-Allow-Origin': ORIGIN,
      'Access-Control-Allow-Headers': '*, Content-Type, Auth0-Client', 'Cache-Control': 'no-store' });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const redirect = (to) => { res.writeHead(302, { Location: to }); res.end(); };
  if (req.method === 'OPTIONS') return send(200, {});

  let raw = '';
  for await (const chunk of req) raw += chunk;
  const form = () => raw.startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw));

  switch (url.pathname) {
    case '/.well-known/openid-configuration':
      return send(200, { issuer: ISSUER, jwks_uri: `${INTERNAL}.well-known/jwks.json`,
        authorization_endpoint: `${ISSUER}authorize`, token_endpoint: `${ISSUER}oauth/token`,
        id_token_signing_alg_values_supported: ['RS256'] });
    case '/.well-known/jwks.json':
      return send(200, { keys: [{ ...key.publicKey.export({ format: 'jwk' }), kid: KID, use: 'sig', alg: 'RS256' }] });
    case '/authorize':
      return send(200, page(url.searchParams.toString().replaceAll('"', '')), 'text/html');
    case '/choose': {
      const q = url.searchParams;
      if (q.get('redirect_uri') !== ORIGIN) return send(400, { error: 'invalid_redirect_uri' });
      const state = encodeURIComponent(q.get('state') ?? '');
      if (!users[q.get('user')])
        return redirect(`${ORIGIN}?error=access_denied&error_description=Cancelado&state=${state}`);
      const code = randomBytes(24).toString('base64url');
      codes.set(code, { user: q.get('user'), nonce: q.get('nonce'), challenge: q.get('code_challenge') });
      return redirect(`${ORIGIN}?code=${code}&state=${state}`);
    }
    case '/oauth/token': {
      const body = form();
      const store = body.grant_type === 'refresh_token' ? refresh : codes;
      const id = body.grant_type === 'refresh_token' ? body.refresh_token : body.code;
      const session = store.get(id);
      store.delete(id);
      if (!session) return send(403, { error: 'invalid_grant' });
      if (store === codes && createHash('sha256').update(body.code_verifier ?? '').digest('base64url') !== session.challenge)
        return send(403, { error: 'invalid_grant', error_description: 'PKCE' });
      return send(200, tokens(session));
    }
    case '/v2/logout':
      return redirect(ORIGIN);
    case '/test/tokens': // Juego de tokens para las pruebas automáticas.
      return send(200, { admin: accessToken(users.admin), lector: accessToken(users.lector), sinrol: accessToken(users.sinrol),
        caducado: accessToken(users.admin, { ttl: -600 }),
        firmaInvalida: accessToken(users.admin, { privateKey: strangerKey.privateKey }) });
    default:
      return send(404, { error: 'not_found' });
  }
}).listen(9000, () => console.log('Emisor OIDC local de pruebas en el puerto 9000'));
