import { Link } from 'react-router-dom';
import type { Ranked, Stats } from '../types';
import { date, millions, number, Status, useApi } from '../ui';

export function StatsPage() {
  const { data, error } = useApi<Stats>('/stats');
  if (!data) return <Status error={error} />;
  return (
    <>
      <header className="page-head"><h1>Estadísticas de visualización</h1></header>
      <p className="totals"><b>{number(data.movies)}</b> películas, <b>{number(data.shows)}</b> series
        y <b>{number(data.seasons)}</b> temporadas activas en el catálogo.</p>
      <section>
        <h2>Horas vistas por semana en el top 10</h2>
        <WeeklyChart weeks={data.weeklyHours} />
      </section>
      <div className="columns">
        <Bars title="Películas con más horas vistas" items={data.mostViewedMovies} color="var(--movie)" />
        <Bars title="Series con más horas vistas" items={data.mostViewedShows} color="var(--show)" />
      </div>
      <p className="status">Los rankings suman los informes semestrales de view_summary (julio de 2023 a junio de 2024).</p>
    </>
  );
}

function Bars({ title, items, color }: { title: string; items: Ranked[]; color: string }) {
  const max = items[0]?.hours ?? 1;
  return (
    <section>
      <h2>{title}</h2>
      <ol className="bars">{items.map((item) => (
        <li key={item.id}>
          <Link to={`/${item.kind === 'movie' ? 'peliculas' : 'series'}/${item.id}`}>{item.title}</Link>
          <span className="value">{millions(item.hours)}</span>
          <span className="track"><i style={{ width: `${(item.hours / max) * 100}%`, background: color }} /></span>
        </li>))}</ol>
    </section>
  );
}

function WeeklyChart({ weeks }: { weeks: Stats['weeklyHours'] }) {
  const [w, h, left, bottom, right] = [960, 280, 56, 28, 84];
  const top = Math.ceil(Math.max(...weeks.flatMap((x) => [x.movieHours, x.showHours])) / 1e8) * 1e8;
  const x = (i: number) => left + (i * (w - left - right)) / Math.max(1, weeks.length - 1);
  const y = (v: number) => 12 + (1 - v / top) * (h - bottom - 12);
  const line = (key: 'movieHours' | 'showHours') => weeks.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p[key])}`).join('');
  const last = weeks[weeks.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label="Horas vistas por semana de películas y series en el top 10">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}>
        <line x1={left} x2={w - right} y1={y(top * f)} y2={y(top * f)} className="gridline" />
        <text x={left - 8} y={y(top * f) + 4} textAnchor="end">{millions(top * f)}</text></g>)}
      {weeks.map((p, i) => i % 5 === 0 && <text key={p.weekStart} x={x(i)} y={h - 6} textAnchor="middle">{date(p.weekStart).slice(0, -5)}</text>)}
      <path d={line('showHours')} stroke="var(--show)" /><path d={line('movieHours')} stroke="var(--movie)" />
      <text x={w - right + 8} y={y(last.showHours) + 4} className="series">Series</text>
      <text x={w - right + 8} y={y(last.movieHours) + 4} className="series">Películas</text>
      {weeks.map((p, i) => <rect key={p.weekStart} x={x(i) - 15} y={0} width={30} height={h - bottom} fill="transparent">
        <title>{`Semana del ${date(p.weekStart)}\nSeries: ${number(p.showHours)} h\nPelículas: ${number(p.movieHours)} h`}</title></rect>)}
    </svg>
  );
}
