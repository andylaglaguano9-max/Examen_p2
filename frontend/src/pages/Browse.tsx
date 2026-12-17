import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Art } from '../art';
import type { Home, Movie, Page, PeriodViews, Ranked, Season, Show } from '../types';
import { date, millions, number, Poster, runtime, Shelf, Status, useApi, year } from '../ui';

export function HomePage() {
  const { data, error } = useApi<Home>('/home');
  if (!data) return <Status error={error} />;
  const lead = [...data.topMovies, ...data.topShows].sort((a, b) => b.views - a.views)[0];
  return (
    <>
      {lead && (
        <section className="hero">
          <Art title={lead.title} className="backdrop" />
          <div>
            <h1>{lead.title}</h1>
            <p>Lo más visto de la semana del {date(data.weekStart)} al {date(data.weekEnd)}, con {millions(lead.views)} de
              visualizaciones y {millions(lead.hours)} de horas.</p>
            <Link className="button primary" to={`/${lead.kind === 'movie' ? 'peliculas' : 'series'}/${lead.id}`}>Ver detalles</Link>
            <Link className="button solid" to="/estadisticas">Ver estadísticas</Link>
          </div>
        </section>
      )}
      <RankedShelf title="Las 10 películas más vistas de la semana" items={data.topMovies} />
      <RankedShelf title="Las 10 series más vistas de la semana" items={data.topShows} />
      <Shelf title="Películas más recientes">{data.recentMovies.map((m) =>
        <li key={m.id}><Poster kind="movie" id={m.id} title={m.title} note={date(m.releaseDate)} /></li>)}</Shelf>
      <Shelf title="Series más recientes">{data.recentShows.map((s) =>
        <li key={s.id}><Poster kind="show" id={s.id} title={s.title} note={date(s.releaseDate)} /></li>)}</Shelf>
    </>
  );
}

function RankedShelf({ title, items }: { title: string; items: Ranked[] }) {
  return (
    <Shelf title={title} ranked>{items.map((item, i) => (
      <li key={`${item.id}-${item.subtitle}`}>
        <span className="rank" aria-hidden="true">{i + 1}</span>
        <Poster kind={item.kind} id={item.id} title={item.title} note={`${millions(item.views)} de vistas`} />
      </li>))}
    </Shelf>
  );
}

export function CatalogPage({ kind }: { kind: 'movie' | 'show' }) {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('pagina')) || 1;
  const q = params.get('titulo') ?? '';
  const [text, setText] = useState(q);
  const path = kind === 'movie' ? '/movies' : '/shows';
  const { data, error } = useApi<Page<Movie & Show>>(`${path}?page=${page}&size=24&q=${encodeURIComponent(q)}`);
  const go = (titulo: string, pagina: number) => {
    setParams({ ...(titulo && { titulo }), ...(pagina > 1 && { pagina: String(pagina) }) });
    window.scrollTo(0, 0);
  };
  return (
    <>
      <header className="page-head">
        <h1>{kind === 'movie' ? 'Películas' : 'Series'}</h1>
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go(text.trim(), 1); }}>
          <input type="search" aria-label="Buscar por título" placeholder="Buscar por título" value={text}
            onChange={(e) => setText(e.target.value)} />
          <button className="button">Buscar</button>
        </form>
      </header>
      {!data ? <Status error={error} /> : <>
        <p className="status">{number(data.total)} {data.total === 1 ? 'resultado' : 'resultados'}{q && ` para “${q}”`}</p>
        <div className="grid">{data.items.map((item) =>
          <Poster key={item.id} kind={kind} id={item.id} title={item.title}
            note={kind === 'movie' ? [year(item.releaseDate), runtime(item.runtime)].filter(Boolean).join(' · ')
              : `${item.seasonCount} ${item.seasonCount === 1 ? 'temporada' : 'temporadas'}`} />)}</div>
        <Pager page={page} size={data.size} total={data.total} onChange={(p) => go(q, p)} />
      </>}
    </>
  );
}

export function Pager({ page, size, total, onChange }: { page: number; size: number; total: number; onChange: (p: number) => void }) {
  const last = Math.max(1, Math.ceil(total / size));
  if (last === 1) return null;
  return (
    <nav className="pager" aria-label="Páginas">
      <button className="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</button>
      <span>Página {number(page)} de {number(last)}</span>
      <button className="button" disabled={page >= last} onClick={() => onChange(page + 1)}>Siguiente</button>
    </nav>
  );
}

export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const query = `?size=18&q=${encodeURIComponent(q)}`;
  const movies = useApi<Page<Movie>>(`/movies${query}`);
  const shows = useApi<Page<Show>>(`/shows${query}`);
  return (
    <>
      <header className="page-head"><h1>Resultados para “{q}”</h1></header>
      <section><h2>Películas{movies.data && ` (${number(movies.data.total)})`}</h2>
        {!movies.data ? <Status error={movies.error} /> : movies.data.total === 0 ? <p>Ninguna película coincide con ese título.</p>
          : <div className="grid">{movies.data.items.map((m) => <Poster key={m.id} kind="movie" id={m.id} title={m.title} note={year(m.releaseDate)} />)}</div>}
      </section>
      <section><h2>Series{shows.data && ` (${number(shows.data.total)})`}</h2>
        {!shows.data ? <Status error={shows.error} /> : shows.data.total === 0 ? <p>Ninguna serie coincide con ese título.</p>
          : <div className="grid">{shows.data.items.map((s) => <Poster key={s.id} kind="show" id={s.id} title={s.title} note={`${s.seasonCount} temporadas`} />)}</div>}
      </section>
    </>
  );
}

function DetailHead({ title, facts }: { title: string; facts: [string, string | null][] }) {
  return (
    <header className="detail">
      <Art title={title} className="backdrop" />
      <Art title={title} className="cover" />
      <div><h1>{title}</h1><Facts facts={facts} /></div>
    </header>
  );
}

const Facts = ({ facts }: { facts: [string, string | null][] }) => (
  <dl className="facts">{facts.filter(([, value]) => value).map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);
const availability = (global: boolean | null) => global === null ? null : global ? 'Mundial' : 'Regiones seleccionadas';

export function MoviePage() {
  const { id } = useParams();
  const { data, error } = useApi<{ movie: Movie; views: PeriodViews[] }>(`/movies/${id}`);
  if (!data) return <Status error={error} />;
  const { movie, views } = data;
  return (
    <>
      <DetailHead title={movie.title} facts={[['Título original', movie.originalTitle], ['Duración', runtime(movie.runtime)],
        ['Estreno', date(movie.releaseDate)], ['Disponibilidad', availability(movie.availableGlobally)], ['Idioma', movie.locale]]} />
      <h2>Visualizaciones registradas</h2>
      {views.length === 0 ? <p>Esta película todavía no tiene estadísticas.</p> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Periodo</th><th>Tipo</th><th className="num">Horas vistas</th><th className="num">Visualizaciones</th><th className="num">Puesto</th></tr></thead>
          <tbody>{views.map((v) => <tr key={v.duration + v.startDate}>
            <td>{date(v.startDate)} a {date(v.endDate)}</td><td>{v.duration === 'WEEKLY' ? 'Semanal' : 'Semestral'}</td>
            <td className="num">{number(v.hoursViewed)}</td><td className="num">{v.views === null ? '' : number(v.views)}</td><td className="num">{v.viewRank ?? ''}</td></tr>)}</tbody>
        </table></div>)}
    </>
  );
}

export function ShowPage() {
  const { id } = useParams();
  const { data, error } = useApi<{ show: Show; seasons: Season[]; totalHoursViewed: number }>(`/shows/${id}`);
  if (!data) return <Status error={error} />;
  const { show, seasons } = data;
  return (
    <>
      <DetailHead title={show.title} facts={[['Título original', show.originalTitle], ['Estreno', date(show.releaseDate)],
        ['Disponibilidad', availability(show.availableGlobally)], ['Idioma', show.locale],
        ['Horas vistas (informes semestrales)', data.totalHoursViewed ? number(data.totalHoursViewed) : null]]} />
      <h2>Temporadas ({seasons.length})</h2>
      {seasons.length === 0 ? <p>Esta serie no tiene temporadas registradas.</p> : (
        <div className="table-wrap"><table>
          <thead><tr><th className="num">Número</th><th>Título</th><th>Estreno</th><th className="num">Duración</th></tr></thead>
          <tbody>{seasons.map((s) => <tr key={s.id}>
            <td className="num">{s.seasonNumber ?? ''}</td><td>{s.title}</td><td>{date(s.releaseDate)}</td><td className="num">{runtime(s.runtime)}</td></tr>)}</tbody>
        </table></div>)}
    </>
  );
}
