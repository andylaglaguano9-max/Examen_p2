import { createAuth0Client, type Auth0Client } from '@auth0/auth0-spa-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, setTokenSource } from './api';
import type { Session } from './types';

interface AuthState {
  ready: boolean;
  session: Session | null;
  name: string;
  error: string;
  login: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState>(null!);
export const useAuth = () => useContext(AuthContext);
export const useCanManage = () => useAuth().session?.permissions.includes('manage:content') ?? false;

// El código de autorización solo puede canjearse una vez, así que el arranque se ejecuta una vez.
let startup: Promise<{ client: Auth0Client; session: Session | null; name: string; error: string }> | undefined;

async function start() {
  const config = await api<{ domain: string; clientId: string; audience: string }>('/public/config');
  const client = await createAuth0Client({
    domain: config.domain,
    clientId: config.clientId,
    useRefreshTokens: true, // Rotación de refresh tokens; evita depender de cookies de terceros.
    cacheLocation: 'localstorage',
    authorizationParams: {
      redirect_uri: window.location.origin,
      audience: config.audience,
      scope: 'openid profile email offline_access',
    },
  });

  const query = new URLSearchParams(window.location.search);
  let error = '';
  let returning = false;
  if (query.has('state') && (query.has('code') || query.has('error'))) {
    try {
      await client.handleRedirectCallback(); // Canjea el código con PKCE.
      returning = true;
    } catch {
      const reason = query.get('error') ?? 'callback_failed';
      error = reason === 'access_denied'
        ? 'Se canceló o rechazó el inicio de sesión.' : 'No se pudo completar el inicio de sesión. Intente de nuevo.';
      await api('/session/login-failure', 'POST', { error: reason }).catch(() => undefined);
    }
    window.history.replaceState({}, '', '/');
  }

  let session: Session | null = null;
  let name = '';
  if (await client.isAuthenticated()) {
    setTokenSource(() => client.getTokenSilently());
    try {
      session = await api<Session>(returning ? '/session/login' : '/session', returning ? 'POST' : 'GET');
      const user = await client.getUser();
      name = user?.name ?? user?.email ?? 'Usuario';
    } catch {
      setTokenSource(async () => undefined);
      error = 'La sesión caducó. Inicie sesión de nuevo.';
    }
  }
  return { client, session, name, error };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof start>> | null>(null);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    (startup ??= start()).then(setState, () => setFailure('El servicio no está disponible en este momento.'));
  }, []);

  return (
    <AuthContext value={{
      ready: state !== null || failure !== '',
      session: state?.session ?? null,
      name: state?.name ?? '',
      error: failure || (state?.error ?? ''),
      login: () => void state?.client.loginWithRedirect(),
      logout: async () => {
        await api('/session/logout', 'POST').catch(() => undefined);
        await state?.client.logout({ logoutParams: { returnTo: window.location.origin } });
      },
    }}>
      {children}
    </AuthContext>
  );
}
