import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from './api';

export const number = (n: number) => n.toLocaleString('es-EC');
export const millions = (n: number) => `${(n / 1e6).toLocaleString('es-EC', { maximumFractionDigits: 1 })} M`;
export const date = (iso: string | null) => iso
  ? new Date(`${iso}T00:00:00`).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fecha';
export const year = (iso: string | null) => iso?.slice(0, 4) ?? '';
export const runtime = (m: number | null) => !m ? 'Sin duración' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;

export function useApi<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: ApiError }>({ path: '' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    api<T>(path).then(
      (data) => active && setState({ path, data }),
      (error) => active && setState({ path, error }));
    return () => { active = false; };
  }, [path, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...(state.path === path ? state : { data: undefined, error: undefined }), reload };
}

export function Status({ error }: { error?: ApiError }) {
  return error ? <ErrorNote error={error} /> : <p className="status" role="status">Cargando…</p>;
}

export function ErrorNote({ error }: { error: ApiError }) {
  return (
    <div className="error-note" role="alert">
      <strong>{error.message}</strong>
      {error.requestId && <span>Identificador de la solicitud: <code>{error.requestId}</code></span>}
    </div>
  );
}

// NetflixDB no incluye imágenes: cada póster se compone con el título y un color estable.
const tones = ['#b9432f', '#2f6f73', '#8a6a1f', '#4a5a9c', '#7a3d63', '#3f6b3c', '#5c5048'];
const toneOf = (title: string) => tones[[...title].reduce((sum, c) => sum + c.charCodeAt(0), 0) % tones.length];

export function Poster({ kind, id, title, note }: { kind: 'movie' | 'show'; id: number; title: string; note?: ReactNode }) {
  const size = title.length > 42 ? 'small' : title.length > 20 ? 'medium' : 'large';
  return (
    <Link className="poster" to={`/${kind === 'movie' ? 'peliculas' : 'series'}/${id}`}>
      <span className={`art ${size}`} style={{ background: toneOf(title) }}><b>{title}</b></span>
      {note && <span className="note">{note}</span>}
    </Link>
  );
}
