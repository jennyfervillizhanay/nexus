import { useState } from 'react';
import { CreateWorkspaceDialog } from '../components/CreateWorkspaceDialog';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  ArrowUpRight,
  Download,
  Search,
  Upload,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Clock3,
  Settings2,
  Bell,
  Square,
  FileSpreadsheet,
  CheckCircle2,
  Database,
  ArrowRight,
  UserRound,
} from 'lucide-react';
import {
  api,
  post,
  patch,
  date,
  duration,
  type Connection,
  type Workflow,
  type Source,
  type Execution,
  type User,
} from '../services/api';
import { useApp } from '../app/context';
import { PageTitle, Status, StepIcon, Empty, ErrorBox, Loading } from '../components/ui';
import { ExecutionRows } from './Workflows';
import type { Row } from '../../../packages/shared/src/graph';
export function Connections() {
  const client = useQueryClient(),
    { toast } = useApp();
  const [creating, setCreating] = useState(false),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState('');
  const { data, error: loadError } = useQuery({
    queryKey: ['connections'],
    queryFn: () => api<Connection[]>('/connections'),
  });
  return (
    <div className="page">
      <PageTitle
        title="Conexiones"
        description="Los puntos de encuentro entre tus datos y tus procesos."
        actions={
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={18} />
            Nueva conexión
          </button>
        }
      />
      <ErrorBox error={error || loadError} />
      <div className="info-banner">
        <ShieldCheck size={21} />
        <div>
          <strong>Tu información permanece en local</strong>
          <p>
            Los adaptadores acceden al espacio de trabajo actual. Las configuraciones se guardan
            cifradas.
          </p>
        </div>
      </div>
      <h2 className="section-label">
        Adaptadores locales <span>{data?.length || 0}</span>
      </h2>
      <div className="connection-grid">
        {data?.map((c) => (
          <article className="panel connection-card" key={c.id}>
            <div className="card-top">
              <StepIcon kind={c.kind} />
              <Status value={c.status} />
            </div>
            <h2>{c.name}</h2>
            <p>
              {
                {
                  postgresql: 'Lectura y escritura en tablas autorizadas de PostgreSQL.',
                  excel: 'Importación de libros XLSX, sin fórmulas ni macros.',
                  csv: 'Importación y exportación de archivos CSV.',
                  internal: 'Mensajes de finalización dentro de Nexus.',
                }[c.kind]
              }
            </p>
            <dl>
              <div>
                <dt>Entorno</dt>
                <dd>Local · espacio actual</dd>
              </div>
              <div>
                <dt>Última comprobación</dt>
                <dd>{date(c.checkedAt)}</dd>
              </div>
            </dl>
            <button
              disabled={busy === c.id}
              onClick={async () => {
                setBusy(c.id);
                try {
                  const result = await post<{ message: string }>('/connections/' + c.id + '/test');
                  toast(result.message);
                  await client.invalidateQueries({ queryKey: ['connections'] });
                } catch (e) {
                  setError(e);
                } finally {
                  setBusy('');
                }
              }}
            >
              <RefreshCw size={16} />
              {busy === c.id ? 'Comprobando…' : 'Probar conexión'}
            </button>
          </article>
        ))}
      </div>
      <h2 className="section-label">Integraciones externas</h2>
      <div className="optional-integrations">
        <span>Microsoft Teams</span>
        <span>Outlook</span>
        <span>Jira</span>
        <span>MySQL</span>
        <span>HTTP / REST</span>
        <small>Opcionales · adaptadores externos no implementados en esta versión</small>
      </div>
      {creating && (
        <div className="modal-backdrop">
          <form
            className="modal"
            aria-label="Nueva conexión"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await post('/connections', { name: f.get('name'), kind: f.get('kind') });
                setCreating(false);
                await client.invalidateQueries({ queryKey: ['connections'] });
                toast('Adaptador creado');
              } catch (e) {
                setError(e);
              }
            }}
          >
            <h2>Nueva conexión local</h2>
            <label>
              Nombre
              <input autoFocus name="name" required maxLength={100} />
            </label>
            <label>
              Adaptador
              <select name="kind">
                <option value="postgresql">PostgreSQL del espacio de trabajo</option>
                <option value="excel">Archivos Excel</option>
                <option value="csv">Archivos CSV</option>
                <option value="internal">Notificaciones internas</option>
              </select>
            </label>
            <p className="muted">
              Esta conexión utiliza los servicios locales de Nexus y el aislamiento del espacio
              actual.
            </p>
            <ErrorBox error={error} />
            <div className="actions">
              <button type="button" onClick={() => setCreating(false)}>
                Cancelar
              </button>
              <button className="primary">Crear conexión</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export function Data() {
  const client = useQueryClient(),
    { toast } = useApp();
  const [table, setTable] = useState('clientes'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [sort, setSort] = useState('key'),
    [direction, setDirection] = useState('asc'),
    [error, setError] = useState<unknown>(null),
    [sourceId, setSourceId] = useState('');
  const {
    data,
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: ['data', table, search, page, sort, direction],
    queryFn: () =>
      api<{
        records: { id: string; key: string; data: Row; updatedAt: string }[];
        total: number;
        page: number;
        columns: string[];
      }>(
        `/data?table=${table}&search=${encodeURIComponent(search)}&page=${page}&sort=${sort}&direction=${direction}`,
      ),
  });
  const sources = useQuery({ queryKey: ['files'], queryFn: () => api<Source[]>('/files') });
  const preview = useQuery({
    queryKey: ['file', sourceId],
    queryFn: () => api<Source>('/files/' + sourceId),
    enabled: !!sourceId,
  });
  return (
    <div className="page">
      <PageTitle
        title="Explorador de datos"
        description="Consulta las tablas autorizadas y los archivos de tu espacio de trabajo."
        actions={
          <>
            <a className="button" href={'/api/data/export?table=' + table}>
              <Download size={17} />
              Exportar CSV
            </a>
            <label className="button primary upload-button">
              <Upload size={17} />
              Importar archivo
              <input
                aria-label="Importar archivo CSV o Excel"
                type="file"
                accept=".xlsx,.csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const body = new FormData();
                  body.set('file', file);
                  try {
                    await api('/files', { method: 'POST', body });
                    toast('Archivo importado. Selecciónalo en el editor para sincronizar.');
                    await client.invalidateQueries({ queryKey: ['files'] });
                  } catch (e) {
                    setError(e);
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </>
        }
      />
      <ErrorBox error={error || loadError} />
      <div className="data-layout">
        <aside className="panel data-sidebar">
          <h3>
            <Database size={17} />
            PostgreSQL local
          </h3>
          {['clientes', 'inventario'].map((t) => (
            <button
              key={t}
              className={table === t && !sourceId ? 'selected' : ''}
              onClick={() => {
                setTable(t);
                setPage(1);
                setSourceId('');
              }}
            >
              <Database size={16} />
              {t}
            </button>
          ))}
          <h3>
            <FileSpreadsheet size={17} />
            Archivos de origen
          </h3>
          {sources.data?.map((s) => (
            <button
              key={s.id}
              className={sourceId === s.id ? 'selected' : ''}
              onClick={() => setSourceId(s.id)}
            >
              <StepIcon kind={s.name.endsWith('csv') ? 'csv' : 'excel'} size={16} />
              <span>{s.name}</span>
            </button>
          ))}
        </aside>
        <section className="panel data-content">
          <div className="section-heading">
            <div>
              <h2>{sourceId ? preview.data?.name : table}</h2>
              <p>
                {sourceId
                  ? 'Vista previa · hasta 100 registros'
                  : `${data?.total || 0} registros · clave única por espacio y tabla`}
              </p>
            </div>
            {!sourceId && (
              <div className="search-input">
                <Search size={16} />
                <input
                  aria-label="Buscar registros"
                  placeholder="Buscar por clave o nombre…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            )}
          </div>
          {sourceId ? (
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Tabla de datos desplazable"
            >
              <table>
                <thead>
                  <tr>
                    {preview.data?.columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.data?.rows?.map((row, i) => (
                    <tr key={i}>
                      {preview.data?.columns.map((c) => (
                        <td key={c}>{String(row[c] ?? 'NULL')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : isLoading ? (
            <Loading />
          ) : data?.records.length ? (
            <>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Tabla de datos desplazable"
              >
                <table>
                  <thead>
                    <tr>
                      {data.columns.map((c, i) => (
                        <th key={c}>
                          {i === 0 ? (
                            <button
                              className="text-button"
                              onClick={() => {
                                setSort('key');
                                setDirection(direction === 'asc' ? 'desc' : 'asc');
                              }}
                            >
                              {c} {direction === 'asc' ? '↑' : '↓'}
                            </button>
                          ) : (
                            c
                          )}
                          <small className="block">
                            {['precio', 'cantidad'].includes(c) ? 'numérico' : 'texto'}
                            {i === 0 ? ' · clave' : ''}
                          </small>
                        </th>
                      ))}
                      <th>
                        <button
                          className="text-button"
                          onClick={() => {
                            setSort('updatedAt');
                            setDirection(direction === 'asc' ? 'desc' : 'asc');
                          }}
                        >
                          Actualizado ↕
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records.map((r) => (
                      <tr key={r.id}>
                        {data.columns.map((c) => (
                          <td key={c}>
                            {r.data[c] === null || r.data[c] === undefined ? (
                              <span className="null-value">NULL</span>
                            ) : (
                              String(r.data[c])
                            )}
                          </td>
                        ))}
                        <td>{date(r.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pagination">
                <span>
                  Claves únicas garantizadas en destino · página {page} de{' '}
                  {Math.ceil(data.total / 25)}
                </span>
                <button
                  aria-label="Página anterior"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  aria-label="Página siguiente"
                  disabled={page * 25 >= data.total}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </>
          ) : (
            <Empty title="No hay registros">
              Ejecuta una sincronización para incorporar datos en esta tabla.
            </Empty>
          )}
        </section>
      </div>
      <p className="footnote">
        Datos íntegramente sintéticos. Las exportaciones protegen las celdas que podrían
        interpretarse como fórmulas.
      </p>
    </div>
  );
}
export function History() {
  const [filter, setFilter] = useState('todos'),
    [search, setSearch] = useState('');
  const { data, error, isLoading } = useQuery({
    queryKey: ['executions'],
    queryFn: () => api<Execution[]>('/executions'),
    refetchInterval: 2000,
  });
  return (
    <div className="page">
      <PageTitle
        title="Historial de ejecuciones"
        description="Cada proceso, cada paso y cada resultado. Actividad persistida en PostgreSQL."
      />
      <ErrorBox error={error} />
      <div className="catalog-toolbar">
        <div className="segmented">
          {[
            ['todos', 'Todas'],
            ['completada', 'Completadas'],
            ['incidencias', 'Con incidencias'],
            ['fallida', 'Fallidas'],
            ['ejecutando', 'En curso'],
          ].map(([value, label]) => (
            <button
              key={value}
              className={filter === value ? 'selected' : ''}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label="Buscar ejecuciones"
            placeholder="Buscar automatización…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <section className="panel">
        {isLoading ? (
          <Loading />
        ) : data?.length ? (
          <ExecutionRows
            data={data.filter(
              (e) =>
                (filter === 'todos' || e.status === filter) &&
                e.name.toLowerCase().includes(search.toLowerCase()),
            )}
          />
        ) : (
          <Empty title="Aún no hay ejecuciones">
            Ejecuta un flujo para consultar su recorrido aquí.
          </Empty>
        )}
      </section>
    </div>
  );
}
export function ExecutionDetail() {
  const { id } = useParams(),
    client = useQueryClient(),
    { toast } = useApp();
  const [error, setError] = useState<unknown>(null);
  const {
    data: e,
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: ['execution', id],
    queryFn: () => api<Execution>('/executions/' + id),
    refetchInterval: (q) =>
      ['pendiente', 'ejecutando'].includes(q.state.data?.status || '') ? 1000 : false,
  });
  if (isLoading) return <Loading />;
  if (!e) return <ErrorBox error={loadError} />;
  return (
    <div className="page">
      <PageTitle
        title={e.name}
        description={`Ejecución ${e.id} · ${e.version ? 'versión ' + e.version : 'prueba de borrador'}`}
        actions={
          <>
            <a className="button" href={'/api/executions/' + id + '/export'}>
              <Download size={17} />
              Exportar resultado
            </a>
            {['pendiente', 'ejecutando'].includes(e.status) && (
              <button
                onClick={() =>
                  void post('/executions/' + id + '/cancel')
                    .then(() => {
                      toast('Cancelación solicitada');
                      void client.invalidateQueries({ queryKey: ['execution', id] });
                    })
                    .catch(setError)
                }
              >
                <Square size={16} />
                Cancelar ejecución
              </button>
            )}
            <Link className="button" to={'/automatizaciones/' + e.workflowId + '/editor'}>
              Abrir flujo
              <ArrowUpRight size={16} />
            </Link>
          </>
        }
      />
      <ErrorBox error={error} />
      <div className="execution-banner">
        <Status value={e.status} />
        <span>{date(e.startedAt || e.createdAt)}</span>
        <span>
          <Clock3 size={16} />
          {duration(e)}
        </span>
        <span>
          {e.trigger} · {e.actor}
        </span>
      </div>
      <div className="stats-grid">
        {[
          ['Procesados', e.processed],
          ['Insertados', e.inserted],
          ['Actualizados', e.updated],
          ['Rechazados', e.rejected],
        ].map(([label, value]) => (
          <article className="stat-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>Resultado registrado por el motor</small>
          </article>
        ))}
      </div>
      <div className="execution-columns">
        <section className="panel">
          <div className="section-heading">
            <div>
              <h2>Recorrido de ejecución</h2>
              <p>Diagnóstico y duración de cada nodo</p>
            </div>
            <Settings2 size={20} />
          </div>
          {e.logs?.length ? (
            <div className="timeline">
              {e.logs.map((log) => (
                <article key={log.id}>
                  <span className={'timeline-dot ' + (log.status === 'omitida' ? 'muted-dot' : '')}>
                    <CheckCircle2 size={17} />
                  </span>
                  <div>
                    <h3>
                      {log.name}
                      <small>{log.duration} ms</small>
                    </h3>
                    <p>{log.message}</p>
                    <small>
                      {log.count} registros · intento {log.attempt} · {date(log.createdAt)}
                    </small>
                  </div>
                  <Status value={log.status} />
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Esperando al worker">
              El recorrido aparecerá al procesar el trabajo.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <div>
              <h2>Incidencias por registro</h2>
              <p>Información para corregir la entrada</p>
            </div>
          </div>
          {e.errors.length ? (
            <div className="error-list">
              {e.errors.map((error, i) => (
                <article key={i}>
                  <strong>
                    {error.row ? 'Fila ' + error.row : 'Motor'} · {error.node}
                  </strong>
                  <p>{error.message}</p>
                  <small>{error.field}</small>
                </article>
              ))}
            </div>
          ) : (
            <Empty title="Sin incidencias registradas">
              No se han registrado errores en este proceso.
            </Empty>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>Vista previa del resultado</h2>
            <p>{e.result.length} registros · se muestran los primeros 20</p>
          </div>
        </div>
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Tabla de datos desplazable"
        >
          <table>
            <thead>
              <tr>
                {Object.keys(e.result[0] || {}).map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {e.result.slice(0, 20).map((r, i) => (
                <tr key={i}>
                  {Object.keys(e.result[0]).map((c) => (
                    <td key={c}>{String(r[c] ?? 'NULL')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
export function Sync() {
  const { data, error } = useQuery({
    queryKey: ['workflows'],
    queryFn: () => api<Workflow[]>('/workflows'),
  });
  const schedules = useQuery({
    queryKey: ['schedules'],
    queryFn: () => api<{ key: string; next: number }[]>('/schedules'),
    refetchInterval: 5000,
  });
  const { toast } = useApp();
  const [selected, setSelected] = useState<Workflow | null>(null),
    [saveError, setSaveError] = useState<unknown>(null);
  return (
    <div className="page">
      <PageTitle
        title="Sincronización de datos"
        description="De tu archivo al destino. Mapeo, validación y seguimiento en un mismo proceso."
        actions={
          <Link className="button primary" to="/datos">
            <Upload size={18} />
            Importar origen
          </Link>
        }
      />
      <ErrorBox error={error || saveError} />
      <div className="sync-intro">
        <StepIcon kind="upsert" size={38} />
        <div>
          <h2>Datos consistentes, procesos conectados</h2>
          <p>
            Las escrituras se realizan por lotes transaccionales. Los errores se conservan para su
            revisión.
          </p>
        </div>
        <span className="status good">
          <ShieldCheck size={14} />
          Sin eliminaciones automáticas
        </span>
      </div>
      <div className="sync-grid">
        {data
          ?.filter((w) =>
            w.graph.nodes.some((n) =>
              ['file', 'csv', 'excel', 'upsert', 'insert', 'update'].includes(n.data.kind),
            ),
          )
          .map((w) => (
            <article className="panel sync-card" key={w.id}>
              <div className="section-heading">
                <h2>{w.name}</h2>
                <Status value={w.status} />
              </div>
              <div className="sync-route">
                <div>
                  <StepIcon kind="excel" />
                  <strong>{w.id === 'inventario' ? 'CSV' : 'Excel'}</strong>
                  <small>Archivo local</small>
                </div>
                <ArrowRight size={24} />
                <div>
                  <StepIcon kind="postgresql" />
                  <strong>PostgreSQL</strong>
                  <small>{w.id === 'inventario' ? 'inventario' : 'clientes'}</small>
                </div>
              </div>
              <p>{w.description}</p>
              <dl>
                <div>
                  <dt>Próxima ejecución</dt>
                  <dd>{date(schedules.data?.find((s) => s.key === 'workflow-' + w.id)?.next)}</dd>
                </div>
                <div>
                  <dt>Cursor incremental</dt>
                  <dd>{w.cursor || 'Sin punto de control'}</dd>
                </div>
              </dl>
              <div className="actions">
                <button onClick={() => setSelected(w)}>
                  <Clock3 size={16} />
                  Programación
                </button>
                <Link className="button primary subtle" to={'/sincronizacion/' + w.id}>
                  Configurar mapeo
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </article>
          ))}
      </div>
      {selected && (
        <div className="modal-backdrop">
          <form
            className="modal"
            aria-label="Programar sincronización"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await post('/workflows/' + selected.id + '/schedule', {
                  mode: f.get('mode'),
                  minutes: Number(f.get('minutes')),
                  hour: Number(f.get('hour')),
                  minute: Number(f.get('minute')),
                  day: Number(f.get('day')),
                });
                toast('Programación guardada en Europe/Madrid');
                setSelected(null);
                await schedules.refetch();
              } catch (e) {
                setSaveError(e);
              }
            }}
          >
            <h2>Programar sincronización</h2>
            <p>{selected.name}</p>
            <label>
              Frecuencia
              <select name="mode" defaultValue={String(selected.schedule.mode || 'paused')}>
                <option value="paused">Pausada</option>
                <option value="interval">Por intervalo</option>
                <option value="daily">Diaria</option>
                <option value="weekly">Semanal</option>
              </select>
            </label>
            <label>
              Intervalo en minutos
              <input name="minutes" type="number" min="1" max="10080" defaultValue={60} />
            </label>
            <div className="form-grid">
              <label>
                Hora
                <input name="hour" type="number" min="0" max="23" defaultValue={9} />
              </label>
              <label>
                Minuto
                <input name="minute" type="number" min="0" max="59" defaultValue={0} />
              </label>
            </div>
            <label>
              Día semanal
              <select name="day" defaultValue="1">
                {['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'].map(
                  (d, i) => (
                    <option value={i} key={d}>
                      {d}
                    </option>
                  ),
                )}
              </select>
            </label>
            <p className="muted">
              Zona horaria: Europe/Madrid. El intervalo empieza al guardar. Las ejecuciones diarias
              y semanales siguen la hora local.
            </p>
            <ErrorBox error={saveError} />
            <div className="actions">
              <button type="button" onClick={() => setSelected(null)}>
                Cancelar
              </button>
              <button className="primary">Guardar programación</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export function ThemePicker() {
  const { theme, setTheme } = useApp();
  return (
    <div className="theme-picker">
      {[
        ['light', 'Claro', Sun],
        ['dark', 'Oscuro', Moon],
        ['system', 'Sistema', Monitor],
      ].map(([value, label, Icon]) => (
        <button
          key={String(value)}
          className={theme === value ? 'selected' : ''}
          onClick={() => setTheme(String(value))}
        >
          {typeof Icon !== 'string' && <Icon size={22} />}
          <span>{String(label)}</span>
          <span className="theme-radio" />
        </button>
      ))}
    </div>
  );
}
export function Profile() {
  const { user, refresh, toast } = useApp();
  const [error, setError] = useState<unknown>(null);
  return (
    <div className="page narrow-page">
      <PageTitle title="Mi perfil" description="Tu identidad y tus preferencias de trabajo." />
      <ErrorBox error={error} />
      <section className="panel profile-section">
        <span className="avatar large">NL</span>
        <div>
          <h2>{user?.name}</h2>
          <p>
            {user?.email} · {user?.role}
          </p>
        </div>
      </section>
      <form
        className="panel settings-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            await patch('/profile', { name: f.get('name'), email: f.get('email') });
            await refresh();
            toast('Perfil actualizado');
          } catch (e) {
            setError(e);
          }
        }}
      >
        <h2>Información personal</h2>
        <div className="form-grid">
          <label>
            Nombre visible
            <input name="name" required defaultValue={user?.name} />
          </label>
          <label>
            Correo electrónico
            <input name="email" type="email" required defaultValue={user?.email} />
          </label>
        </div>
        <div className="actions">
          <button className="primary">Guardar perfil</button>
        </div>
      </form>
      <section className="panel settings-form">
        <h2>Apariencia</h2>
        <p className="muted">Elige cómo quieres ver Nexus.</p>
        <ThemePicker />
      </section>
      <form
        className="panel settings-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          try {
            await patch('/profile', {
              currentPassword: f.get('current'),
              newPassword: f.get('new'),
            });
            toast('Contraseña cambiada. Las demás sesiones han sido cerradas.');
            form.reset();
          } catch (e) {
            setError(e);
          }
        }}
      >
        <h2>Seguridad de acceso</h2>
        <div className="form-grid">
          <label>
            Contraseña actual
            <input name="current" type="password" required autoComplete="current-password" />
          </label>
          <label>
            Nueva contraseña
            <input
              name="new"
              type="password"
              minLength={14}
              maxLength={100}
              required
              autoComplete="new-password"
            />
            <small>Mínimo 14 caracteres.</small>
          </label>
        </div>
        <div className="actions">
          <button className="primary">Cambiar contraseña</button>
        </div>
      </form>
    </div>
  );
}
export function Settings() {
  const { user, toast, refresh } = useApp();
  const client = useQueryClient();
  const [workspaceCreating, setWorkspaceCreating] = useState(false);
  const [tab, setTab] = useState('general'),
    [adding, setAdding] = useState(false),
    [error, setError] = useState<unknown>(null);
  const admin = user?.role === 'Administrador';
  const workspace = useQuery({
    queryKey: ['workspace'],
    queryFn: () => api<{ name: string; id: string }>('/workspace'),
  });
  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => api<User[]>('/users'),
    enabled: admin,
  });
  const audits = useQuery({
    queryKey: ['audit'],
    queryFn: () =>
      api<{ id: string; action: string; target: string; actor: string; createdAt: string }[]>(
        '/audit',
      ),
    enabled: admin && tab === 'audit',
  });
  return (
    <div className="page">
      <PageTitle title="Configuración" description="Un espacio de trabajo a tu manera." />
      <div className="settings-layout">
        <aside className="settings-nav">
          {[
            ['general', 'General', Settings2],
            ['appearance', 'Apariencia', Sun],
            ['notifications', 'Notificaciones', Bell],
            ...(admin
              ? [
                  ['users', 'Usuarios y permisos', UserRound],
                  ['audit', 'Auditoría', ShieldCheck],
                ]
              : []),
          ].map(([value, label, Icon]) => (
            <button
              key={String(value)}
              className={tab === value ? 'selected' : ''}
              onClick={() => setTab(String(value))}
            >
              {typeof Icon !== 'string' && <Icon size={18} />}
              <span>{String(label)}</span>
            </button>
          ))}
        </aside>
        <div className="settings-content">
          <ErrorBox error={error} />
          {tab === 'general' && (
            <>
              <form
                className="panel settings-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await patch('/workspace', { name: new FormData(e.currentTarget).get('name') });
                    toast('Espacio actualizado');
                    await workspace.refetch();
                  } catch (e) {
                    setError(e);
                  }
                }}
              >
                <div className="section-heading settings-inline-heading">
                  <h2>Espacio de trabajo</h2>
                  {admin && (
                    <button type="button" onClick={() => setWorkspaceCreating(true)}>
                      <Plus size={15} />
                      Crear espacio
                    </button>
                  )}
                </div>
                <p className="muted">Datos y procesos aislados dentro del espacio actual.</p>
                <label>
                  Nombre
                  <input
                    name="name"
                    key={workspace.data?.name}
                    defaultValue={workspace.data?.name}
                    disabled={!admin}
                    required
                    maxLength={100}
                  />
                </label>
                <label>
                  Zona horaria
                  <select defaultValue="Europe/Madrid">
                    <option>Europe/Madrid</option>
                  </select>
                </label>
                <p className="footnote">
                  Las programaciones utilizan Europe/Madrid, incluidos los cambios de horario.
                </p>
                {admin && (
                  <div className="actions">
                    <button className="primary">Guardar cambios</button>
                  </div>
                )}
              </form>
              <section className="panel settings-form">
                <h2>Entorno operativo</h2>
                <dl>
                  <div>
                    <dt>Despliegue</dt>
                    <dd>Local · Node.js / PostgreSQL / Redis</dd>
                  </div>
                  <div>
                    <dt>Worker</dt>
                    <dd>Un proceso · concurrencia 1</dd>
                  </div>
                  <div>
                    <dt>Límites de entrada</dt>
                    <dd>5 MB · 5000 registros · 50 columnas</dd>
                  </div>
                  <div>
                    <dt>Límites de ejecución</dt>
                    <dd>80 nodos · 120 segundos</dd>
                  </div>
                </dl>
              </section>
            </>
          )}
          {tab === 'appearance' && (
            <section className="panel settings-form">
              <h2>Apariencia de Nexus</h2>
              <p className="muted">La preferencia se guarda en tu perfil.</p>
              <ThemePicker />
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={!!user?.preferences.compact}
                  onChange={(e) =>
                    void patch('/profile', { preferences: { compact: e.target.checked } })
                      .then(() => {
                        toast('Preferencia guardada');
                        return refresh();
                      })
                      .catch(setError)
                  }
                />
                Tablas compactas
              </label>
            </section>
          )}
          {tab === 'notifications' && (
            <section className="panel settings-form">
              <h2>Notificaciones internas</h2>
              <p className="muted">
                Los flujos pueden crear avisos dentro de Nexus. No se envían correos ni mensajes
                externos.
              </p>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={user?.preferences.notifications !== false}
                  onChange={(e) =>
                    void patch('/profile', { preferences: { notifications: e.target.checked } })
                      .then(() => refresh())
                      .catch(setError)
                  }
                />
                Mostrar indicador de avisos sin leer
              </label>
            </section>
          )}
          {tab === 'users' && (
            <section className="panel settings-form">
              <div className="section-heading">
                <h2>Usuarios y permisos</h2>
                <button className="primary" onClick={() => setAdding(true)}>
                  <Plus size={16} />
                  Añadir usuario
                </button>
              </div>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Tabla de datos desplazable"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Correo</th>
                      <th>Rol</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.data?.map((u) => (
                      <tr key={u.id}>
                        <td>{u.name}</td>
                        <td>{u.email}</td>
                        <td>
                          <select
                            aria-label={'Rol de ' + u.name}
                            disabled={u.id === user?.id}
                            value={u.role}
                            onChange={(e) =>
                              void patch('/users/' + u.id, { role: e.target.value })
                                .then(() => {
                                  toast('Permisos actualizados');
                                  return users.refetch();
                                })
                                .catch(setError)
                            }
                          >
                            {['Administrador', 'Editor', 'Operador', 'Consulta'].map((role) => (
                              <option key={role}>{role}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {tab === 'audit' && (
            <section className="panel settings-form">
              <h2>Auditoría del espacio</h2>
              <p className="muted">Operaciones sensibles, separadas del diagnóstico del motor.</p>
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Tabla de datos desplazable"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Acción</th>
                      <th>Autor</th>
                      <th>Referencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audits.data?.map((a) => (
                      <tr key={a.id}>
                        <td>{date(a.createdAt)}</td>
                        <td>{a.action}</td>
                        <td>{a.actor}</td>
                        <td className="mono">{a.target}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
      {workspaceCreating && <CreateWorkspaceDialog onClose={() => setWorkspaceCreating(false)} />}
      {adding && (
        <div className="modal-backdrop">
          <form
            className="modal"
            aria-label="Añadir usuario"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await post('/users', {
                  name: f.get('name'),
                  email: f.get('email'),
                  password: f.get('password'),
                  role: f.get('role'),
                });
                setAdding(false);
                await client.invalidateQueries({ queryKey: ['users'] });
                toast('Usuario creado');
              } catch (e) {
                setError(e);
              }
            }}
          >
            <h2>Añadir usuario local</h2>
            <label>
              Nombre
              <input autoFocus name="name" required />
            </label>
            <label>
              Correo
              <input name="email" type="email" required />
            </label>
            <label>
              Contraseña
              <input
                name="password"
                type="password"
                minLength={14}
                required
                autoComplete="new-password"
              />
            </label>
            <label>
              Rol
              <select name="role">
                {['Consulta', 'Operador', 'Editor', 'Administrador'].map((role) => (
                  <option key={role}>{role}</option>
                ))}
              </select>
            </label>
            <ErrorBox error={error} />
            <div className="actions">
              <button type="button" onClick={() => setAdding(false)}>
                Cancelar
              </button>
              <button className="primary">Crear usuario</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
