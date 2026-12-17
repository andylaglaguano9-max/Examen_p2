import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError } from '../api';
import type { Audit, Movie, Page, Season, Show } from '../types';
import { date, ErrorNote, number, runtime, Status, useApi } from '../ui';
import { Pager } from './Browse';

type Kind = 'movies' | 'shows' | 'seasons';
type Row = Movie & Show & Season;
const names: Record<Kind, { plural: string; add: string; edit: string; one: string }> = {
  movies: { plural: 'Películas', add: 'Agregar película', edit: 'Editar película', one: 'la película' },
  shows: { plural: 'Series', add: 'Agregar serie', edit: 'Editar serie', one: 'la serie' },
  seasons: { plural: 'Temporadas', add: 'Agregar temporada', edit: 'Editar temporada', one: 'la temporada' },
};

export function AdminPage() {
  const [tab, setTab] = useState<Kind | 'audit'>('movies');
  return (
    <>
      <header className="page-head"><h1>Administrar catálogo</h1></header>
      <div className="tabs" role="tablist">
        {([...Object.entries(names).map(([k, n]) => [k, n.plural]), ['audit', 'Auditoría']] as [Kind | 'audit', string][]).map(([key, label]) =>
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
      </div>
      {tab === 'audit' ? <AuditTable /> : <Manager key={tab} kind={tab} />}
    </>
  );
}

function Manager({ kind }: { kind: Kind }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<{ mode: 'form' | 'delete' | 'bundle'; row?: Row } | null>(null);
  const [message, setMessage] = useState('');
  const { data, error, reload } = useApi<Page<Row>>(`/${kind}?size=12&page=${page}&q=${encodeURIComponent(q)}`);
  const done = (text: string) => { setDialog(null); setMessage(text); reload(); };
  const name = names[kind];

  return (
    <>
      <div className="toolbar">
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); setQ(text.trim()); setPage(1); }}>
          <input type="search" aria-label="Buscar por título" placeholder="Buscar por título" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="button">Buscar</button>
        </form>
        {kind === 'shows' && <button className="button" onClick={() => setDialog({ mode: 'bundle' })}>Agregar serie con temporadas</button>}
        <button className="button primary" onClick={() => setDialog({ mode: 'form' })}>{name.add}</button>
      </div>
      {message && <p className="success" role="status">{message}</p>}
      {!data ? <Status error={error} /> : <>
        <div className="table-wrap"><table>
          <thead><tr><th className="num">Id</th><th>Título</th>
            {kind === 'seasons' && <><th>Serie</th><th className="num">Número</th></>}
            <th>Estreno</th>
            {kind === 'shows' ? <th className="num">Temporadas</th> : <th className="num">Duración</th>}
            <th><span className="hidden">Acciones</span></th></tr></thead>
          <tbody>{data.items.map((row) => <tr key={row.id}>
            <td className="num">{row.id}</td><td>{row.title}</td>
            {kind === 'seasons' && <><td>{row.showTitle}</td><td className="num">{row.seasonNumber ?? ''}</td></>}
            <td>{date(row.releaseDate)}</td>
            <td className="num">{kind === 'shows' ? row.seasonCount : runtime(row.runtime)}</td>
            <td className="actions">
              <button className="link" onClick={() => setDialog({ mode: 'form', row })}>Editar</button>
              <button className="link danger" onClick={() => setDialog({ mode: 'delete', row })}>Eliminar</button></td></tr>)}</tbody>
        </table></div>
        {data.total === 0 && <p>No hay registros con ese título.</p>}
        <Pager page={page} size={data.size} total={data.total} onChange={setPage} />
      </>}
      {dialog?.mode === 'form' && <RecordForm kind={kind} row={dialog.row} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.mode === 'bundle' && <BundleForm onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.mode === 'delete' && <DeleteForm kind={kind} row={dialog.row!} onClose={() => setDialog(null)} onDone={done} />}
    </>
  );
}

function Dialog({ title, action, danger, onClose, onSubmit, children }: {
  title: string; action: string; danger?: boolean; onClose: () => void;
  onSubmit: (form: FormData) => Promise<void>; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try { await onSubmit(new FormData(event.currentTarget)); } catch (e) { setError(e as ApiError); setBusy(false); }
  };
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <h2>{title}</h2>
        {children}
        {error && <ErrorNote error={error} />}
        <footer>
          <button type="button" className="button" onClick={onClose}>Cancelar</button>
          <button className={`button ${danger ? 'destructive' : 'primary'}`} disabled={busy}>{action}</button>
        </footer>
      </form>
    </dialog>
  );
}

const Field = ({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) =>
  <label className="field"><span>{label}</span><input {...input} /></label>;
const text = (f: FormData, key: string) => (f.get(key) as string | null)?.trim() || null;
const integer = (f: FormData, key: string) => text(f, key) === null ? null : Number(text(f, key));
const titleData = (f: FormData) => ({
  title: text(f, 'title'), originalTitle: text(f, 'originalTitle'), releaseDate: text(f, 'releaseDate'),
  availableGlobally: f.get('global') === 'on', locale: text(f, 'locale'),
});

function TitleFields({ row }: { row?: Row }) {
  return <>
    <Field label="Título" name="title" defaultValue={row?.title} maxLength={255} autoFocus />
    <Field label="Título original (opcional)" name="originalTitle" defaultValue={row?.originalTitle ?? ''} maxLength={255} />
    <div className="pair">
      <Field label="Fecha de estreno (opcional)" name="releaseDate" type="date" defaultValue={row?.releaseDate ?? ''} />
      <Field label="Idioma (opcional)" name="locale" defaultValue={row?.locale ?? ''} maxLength={10} placeholder="es" />
    </div>
    <label className="check"><input type="checkbox" name="global" defaultChecked={row?.availableGlobally ?? false} /> Disponible en todo el mundo</label>
  </>;
}

function RecordForm({ kind, row, onClose, onDone }: { kind: Kind; row?: Row; onClose: () => void; onDone: (m: string) => void }) {
  return (
    <Dialog title={row ? names[kind].edit : names[kind].add} action="Guardar" onClose={onClose} onSubmit={async (f) => {
      const body = kind === 'seasons'
        ? { tvShowId: integer(f, 'tvShowId'), season: { title: text(f, 'title'), originalTitle: text(f, 'originalTitle'),
            seasonNumber: integer(f, 'seasonNumber'), runtime: integer(f, 'runtime'), releaseDate: text(f, 'releaseDate') } }
        : { ...titleData(f), ...(kind === 'movies' && { runtime: integer(f, 'runtime') }) };
      const saved = await api<Row>(`/${kind}${row ? `/${row.id}` : ''}`, row ? 'PUT' : 'POST', body);
      onDone(`Se guardó “${saved.title}” con el id ${saved.id}.`);
    }}>
      {kind !== 'seasons' && <TitleFields row={row} />}
      {kind === 'movies' && <Field label="Duración en minutos" name="runtime" type="number" min={1} defaultValue={row?.runtime ?? ''} />}
      {kind === 'seasons' && <>
        <ShowPicker id={row?.tvShowId ?? null} title={row?.showTitle ?? ''} />
        <Field label="Título de la temporada" name="title" defaultValue={row?.title} maxLength={255} />
        <div className="pair">
          <Field label="Número" name="seasonNumber" type="number" min={1} defaultValue={row?.seasonNumber ?? ''} />
          <Field label="Duración en minutos (opcional)" name="runtime" type="number" min={1} defaultValue={row?.runtime || ''} />
        </div>
        <Field label="Fecha de estreno (opcional)" name="releaseDate" type="date" defaultValue={row?.releaseDate ?? ''} />
        <input type="hidden" name="originalTitle" value={row?.originalTitle ?? ''} />
      </>}
    </Dialog>
  );
}

function ShowPicker({ id, title }: { id: number | null; title: string }) {
  const [term, setTerm] = useState(title);
  const [chosen, setChosen] = useState(id);
  const [options, setOptions] = useState<Show[]>([]);
  useEffect(() => {
    if (chosen !== null || term.trim().length < 2) { setOptions([]); return; }
    const timer = setTimeout(() => api<Page<Show>>(`/shows?size=6&q=${encodeURIComponent(term)}`)
      .then((r) => setOptions(r.items), () => setOptions([])), 250);
    return () => clearTimeout(timer);
  }, [term, chosen]);
  return (
    <div className="picker">
      <Field label="Serie" value={term} autoComplete="off" placeholder="Escriba para buscar"
        onChange={(e) => { setTerm(e.target.value); setChosen(null); }} />
      <input type="hidden" name="tvShowId" value={chosen ?? ''} />
      {options.length > 0 && <ul>{options.map((s) => <li key={s.id}>
        <button type="button" onClick={() => { setChosen(s.id); setTerm(s.title); }}>{s.title}</button></li>)}</ul>}
    </div>
  );
}

function BundleForm({ onClose, onDone }: { onClose: () => void; onDone: (m: string) => void }) {
  const [rows, setRows] = useState([0]);
  return (
    <Dialog title="Agregar serie con temporadas" action="Guardar todo" onClose={onClose} onSubmit={async (f) => {
      const saved = await api<{ show: Show; seasons: Season[] }>('/shows/with-seasons', 'POST', {
        show: titleData(f),
        seasons: rows.map((r) => ({ title: text(f, `s-title-${r}`), seasonNumber: integer(f, `s-number-${r}`), runtime: integer(f, `s-runtime-${r}`) })),
      });
      onDone(`Se guardó “${saved.show.title}” con ${saved.seasons.length} temporada(s) en una sola transacción.`);
    }}>
      <TitleFields />
      <fieldset><legend>Temporadas</legend>
        {rows.map((r, i) => <div className="season-line" key={r}>
          <Field label="Número" name={`s-number-${r}`} type="number" min={1} defaultValue={i + 1} />
          <Field label="Título" name={`s-title-${r}`} />
          <Field label="Minutos" name={`s-runtime-${r}`} type="number" min={1} />
          {rows.length > 1 && <button type="button" className="link danger" onClick={() => setRows(rows.filter((x) => x !== r))}>Quitar</button>}
        </div>)}
        <button type="button" className="link" onClick={() => setRows([...rows, Math.max(...rows) + 1])}>Agregar otra temporada</button>
      </fieldset>
      <p className="hint">Si una temporada falla, tampoco se guarda la serie.</p>
    </Dialog>
  );
}

function DeleteForm({ kind, row, onClose, onDone }: { kind: Kind; row: Row; onClose: () => void; onDone: (m: string) => void }) {
  return (
    <Dialog title={`Eliminar ${names[kind].one}`} action="Eliminar" danger onClose={onClose} onSubmit={async () => {
      await api(`/${kind}/${row.id}`, 'DELETE');
      onDone(`Se eliminó “${row.title}”.`);
    }}>
      <p>“{row.title}” dejará de aparecer en el catálogo
        {kind === 'shows' && row.seasonCount > 0 ? `, junto con sus ${number(row.seasonCount)} temporada(s)` : ''}.
        Sus estadísticas de visualización se conservan.</p>
    </Dialog>
  );
}

function AuditTable() {
  const { data, error } = useApi<Audit[]>('/audit');
  if (!data) return <Status error={error} />;
  if (data.length === 0) return <p>Todavía no hay cambios registrados.</p>;
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Fecha</th><th>Acción</th><th>Tabla</th><th className="num">Id</th><th>Título</th><th>Solicitud</th></tr></thead>
      <tbody>{data.map((a, i) => <tr key={i}>
        <td>{new Date(a.occurredAt).toLocaleString('es-EC')}</td><td>{a.action}</td><td>{a.entity}</td>
        <td className="num">{a.entityId}</td><td>{a.title}</td><td><code>{a.requestId}</code></td></tr>)}</tbody>
    </table></div>
  );
}
