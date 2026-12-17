import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from './api';
import { Art } from './art';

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

export function Poster({ kind, id, title, note }: { kind: 'movie' | 'show'; id: number; title: string; note?: ReactNode }) {
  const size = title.length > 42 ? 'small' : title.length > 20 ? 'medium' : 'large';
  return (
    <Link className="poster" to={`/${kind === 'movie' ? 'peliculas' : 'series'}/${id}`}>
      <span className={`art ${size}`}><Art title={title} /><b>{title}</b></span>
      {note && <span className="note">{note}</span>}
    </Link>
  );
}

/** Fila horizontal que también se recorre con botones, para quien usa ratón. */
export function Shelf({ title, ranked, children }: { title: string; ranked?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [update]);
  const move = (direction: number) => ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="shelf">
      <header>
        <h2>{title}</h2>
        <div className="arrows">
          <button aria-label={`Retroceder en ${title}`} disabled={edge.start} onClick={() => move(-1)}>‹</button>
          <button aria-label={`Avanzar en ${title}`} disabled={edge.end} onClick={() => move(1)}>›</button>
        </div>
      </header>
      <ul ref={ref} className={ranked ? 'row ranked' : 'row'} onScroll={update}>{children}</ul>
    </section>
  );
}
