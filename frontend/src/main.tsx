import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth, useCanManage } from './auth';
import { Art } from './art';
import { AdminPage } from './pages/AdminPage';
import { CatalogPage, HomePage, MoviePage, SearchPage, ShowPage } from './pages/Browse';
import { StatsPage } from './pages/StatsPage';
import { number, useApi } from './ui';

const wall = ['Aurora', 'Marea', 'Cordillera', 'Faro', 'Medianoche', 'Volcán', 'Trópico', 'Niebla', 'Páramo', 'Eclipse', 'Mirador', 'Delta', 'Brújula', 'Estación', 'Horizonte'];

function Landing() {
  const { login, error } = useAuth();
  const { data } = useApi<{ movies: number; shows: number; seasons: number }>('/public/totals');
  return (
    <main className="landing entry">
      <div className="wall" aria-hidden="true">{wall.map((name) => <Art key={name} title={name} />)}</div>
      <p className="brand">Butaca</p>
      <h1>Películas y series, en orden.</h1>
      <p>{data ? `Explore ${number(data.movies)} películas, ${number(data.shows)} series y ${number(data.seasons)} temporadas con sus cifras de audiencia.`
        : 'Explore el catálogo con sus cifras de audiencia.'}</p>
      {error && <p className="error-note" role="alert">{error}</p>}
      <button className="button primary" onClick={login}>Iniciar sesión</button>
    </main>
  );
}

function NoRole() {
  const { name, logout } = useAuth();
  return (
    <main className="landing">
      <p className="brand">Butaca</p>
      <h1>Su cuenta aún no tiene acceso.</h1>
      <p>Inició sesión como {name}, pero no tiene un rol asignado. Pida a un administrador que le asigne el rol Lector.</p>
      <button className="button" onClick={logout}>Cerrar sesión</button>
    </main>
  );
}

function Shell() {
  const { ready, session, name, logout } = useAuth();
  const canManage = useCanManage();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  if (!ready) return <p className="status boot" role="status">Cargando…</p>;
  if (!session) return <Landing />;
  if (session.role === 'SIN_ROL') return <NoRole />;
  return (
    <>
      <header className="topbar">
        <Link className="brand" to="/">Butaca</Link>
        <nav aria-label="Principal">
          <NavLink to="/" end>Inicio</NavLink><NavLink to="/peliculas">Películas</NavLink><NavLink to="/series">Series</NavLink>
          <NavLink to="/estadisticas">Estadísticas</NavLink>{canManage && <NavLink to="/administrar">Administrar</NavLink>}
        </nav>
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) navigate(`/buscar?q=${encodeURIComponent(q.trim())}`); }}>
          <input type="search" aria-label="Buscar en todo el catálogo" placeholder="Buscar títulos" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <div className="account"><span>{name}<small>{canManage ? 'Administrador' : 'Lector'}</small></span>
          <button className="link" onClick={logout}>Cerrar sesión</button></div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/peliculas" element={<CatalogPage key="movie" kind="movie" />} />
          <Route path="/series" element={<CatalogPage key="show" kind="show" />} />
          <Route path="/peliculas/:id" element={<MoviePage />} />
          <Route path="/series/:id" element={<ShowPage />} />
          <Route path="/estadisticas" element={<StatsPage />} />
          <Route path="/buscar" element={<SearchPage />} />
          {canManage && <Route path="/administrar" element={<AdminPage />} />}
          <Route path="*" element={<p className="status">Esta página no existe o su usuario no tiene acceso. <Link to="/">Volver al inicio</Link></p>} />
        </Routes>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AuthProvider><Shell /></AuthProvider></BrowserRouter></StrictMode>);
