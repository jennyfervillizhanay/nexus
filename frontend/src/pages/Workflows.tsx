import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  ArrowUpRight,
  ArrowRight,
  Workflow as WorkflowIcon,
  CheckCircle2,
  Database,
  Clock3,
  Play,
  Copy,
  Search,
  Pause,
  Archive,
  History,
  GitBranch,
  RotateCcw,
  Download,
} from 'lucide-react';
import {
  api,
  post,
  patch,
  date,
  duration,
  type Workflow,
  type Overview,
  type Execution,
} from '../services/api';
import { useApp } from '../app/context';
import { PageTitle, Status, StepIcon, Empty, ErrorBox, Loading, Confirm } from '../components/ui';
export function Home() {
  const { data, error, isLoading } = useQuery({
    queryKey: ['overview'],
    queryFn: () => api<Overview>('/overview'),
    refetchInterval: 5000,
  });
  if (isLoading) return <Loading />;
  if (!data) return <ErrorBox error={error} />;
  const complete = data.executions.filter((e) => ['completada', 'incidencias'].includes(e.status));
  const incidents = data.executions.filter((e) => e.status === 'incidencias').length;
  const failed = data.executions.filter((e) => e.status === 'fallida').length;
  const cancelled = data.executions.filter((e) => e.status === 'cancelada').length;
  const finished = complete.length + failed;
  const available = data.workflows.filter((w) => w.status !== 'archivada');
  const schedules = [...data.schedules].sort((a, b) => a.next - b.next);
  const stats = [
    [
      'Automatizaciones activas',
      data.workflows.filter((w) => w.status === 'activa').length,
      WorkflowIcon,
      `${available.length} ${available.length === 1 ? 'flujo disponible' : 'flujos disponibles'}`,
    ],
    ['Ejecuciones completadas', complete.length, CheckCircle2, `${incidents} con incidencias`],
    [
      'Registros sincronizados',
      complete.reduce((sum, e) => sum + e.inserted + e.updated, 0),
      Database,
      'Insertados + actualizados',
    ],
    [
      'Tasa de éxito',
      finished ? Math.round((complete.length / finished) * 100) + ' %' : '—',
      GitBranch,
      finished
        ? `${finished} ${finished === 1 ? 'ejecución finalizada' : 'ejecuciones finalizadas'}`
        : 'Sin ejecuciones finalizadas',
    ],
  ] as const;
  return (
    <div className="page home-page">
      <header className="home-heading">
        <h1>Panel</h1>
        <nav className="home-shortcuts" aria-label="Accesos rápidos">
          <Link to="/historial">
            <History size={15} />
            Ver historial
          </Link>
          {data.workflows.some((w) => w.id === 'clientes') && (
            <Link to="/automatizaciones/clientes/editor">
              <ArrowUpRight size={15} />
              Abrir flujo de clientes
            </Link>
          )}
        </nav>
        <Link className="button primary home-create" to="/automatizaciones/nueva">
          <Plus size={17} />
          Crear automatización
        </Link>
      </header>
      <div className="stats-grid" aria-label="Indicadores operativos">
        {stats.map(([label, value, Icon, hint]) => (
          <article className="stat-card" key={label} aria-label={label}>
            <span>{label}</span>
            <Icon size={18} />
            <strong>{value}</strong>
            <small>{hint}</small>
          </article>
        ))}
      </div>
      <div className="home-columns">
        <section className="panel" aria-labelledby="home-activity-title">
          <div className="section-heading">
            <h2 id="home-activity-title">Actividad reciente</h2>
            <Link to="/historial">
              Ver todas
              <ArrowRight size={15} />
            </Link>
          </div>
          {data.executions.length ? (
            <div className="activity-list">
              {data.executions.slice(0, 5).map((e) => (
                <Link className="activity-row" to={'/historial/' + e.id} key={e.id}>
                  <StepIcon kind="upsert" size={21} />
                  <div>
                    <strong>{e.name}</strong>
                    <small>
                      {date(e.createdAt)} · {e.processed} registros · {duration(e)}
                    </small>
                  </div>
                  <Status value={e.status} />
                  <ArrowUpRight size={16} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="home-empty">
              <History size={20} />
              <div>
                <strong>Sin ejecuciones registradas</strong>
                <Link to="/automatizaciones">
                  Abrir automatizaciones
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
          <div className="home-activity-summary">
            <span>{incidents} con incidencias</span>
            <span>{failed} fallidas</span>
            <span>{cancelled} canceladas</span>
          </div>
        </section>
        <section className="panel upcoming" aria-labelledby="home-schedule-title">
          <div className="section-heading">
            <h2 id="home-schedule-title">Próximas ejecuciones</h2>
            <small>Europe/Madrid</small>
          </div>
          {schedules.length ? (
            <div className="home-schedules">
              {schedules.slice(0, 4).map((s) => (
                <Link className="schedule-row" to="/sincronizacion" key={s.key}>
                  <Clock3 size={18} />
                  <div>
                    <strong>
                      {data.workflows.find((w) => 'workflow-' + w.id === s.key)?.name ||
                        'Automatización'}
                    </strong>
                    <small>{date(s.next)}</small>
                  </div>
                  <ArrowUpRight size={15} />
                </Link>
              ))}
              {schedules.length > 4 && (
                <Link className="home-more-schedules" to="/sincronizacion">
                  Ver las {schedules.length} programaciones
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          ) : (
            <div className="home-empty">
              <Clock3 size={20} />
              <div>
                <strong>Sin ejecuciones programadas</strong>
                <Link to="/sincronizacion">
                  Configurar programación
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
          <div className="queue-summary">
            <span>
              En cola<strong>{data.queue.wait || 0}</strong>
            </span>
            <span>
              En ejecución<strong>{data.queue.active || 0}</strong>
            </span>
            <span>
              Fallidas<strong>{failed}</strong>
            </span>
          </div>
        </section>
      </div>
      <section className="panel home-workflows" aria-labelledby="home-workflows-title">
        <div className="section-heading">
          <h2 id="home-workflows-title">Automatizaciones</h2>
          <Link to="/automatizaciones">
            Ver catálogo
            <ArrowRight size={15} />
          </Link>
        </div>
        {available.length ? (
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Automatizaciones recientes"
          >
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Estado</th>
                  <th>Pasos</th>
                  <th>Versión</th>
                  <th>Modificada</th>
                  <th aria-label="Abrir editor" />
                </tr>
              </thead>
              <tbody>
                {available.slice(0, 4).map((w) => (
                  <tr key={w.id}>
                    <td>
                      <Link
                        className="home-workflow-name"
                        to={'/automatizaciones/' + w.id + '/editor'}
                      >
                        {w.name}
                      </Link>
                    </td>
                    <td>
                      <Status value={w.status} />
                    </td>
                    <td>{w.graph.nodes.length}</td>
                    <td>{w.activeVersion ? 'v' + w.activeVersion : 'Borrador'}</td>
                    <td>{date(w.updatedAt)}</td>
                    <td>
                      <Link
                        className="button icon-button"
                        aria-label={'Abrir ' + w.name}
                        to={'/automatizaciones/' + w.id + '/editor'}
                      >
                        <ArrowUpRight size={16} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="home-empty">
            <WorkflowIcon size={20} />
            <div>
              <strong>Sin automatizaciones</strong>
              <Link to="/automatizaciones/nueva">
                Crear automatización
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        )}
      </section>
      <div className="home-data-scope">
        <span>
          Métricas de ejecución:{' '}
          {data.executions.length
            ? data.executions.length === 1
              ? 'última ejecución registrada'
              : `últimas ${data.executions.length} ejecuciones registradas`
            : 'sin actividad'}
        </span>
        <span>
          {data.connections.length} conexiones · {data.records} registros almacenados
        </span>
      </div>
    </div>
  );
}
export function Workflows({ create = false }: { create?: boolean }) {
  const navigate = useNavigate(),
    client = useQueryClient(),
    { toast } = useApp();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || ''),
    [filter, setFilter] = useState('todos'),
    [creating, setCreating] = useState(create),
    [error, setError] = useState<unknown>(null),
    [confirming, setConfirming] = useState<Workflow | null>(null);
  const {
    data,
    isLoading,
    error: loadError,
  } = useQuery({ queryKey: ['workflows'], queryFn: () => api<Workflow[]>('/workflows') });
  const action = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      await client.invalidateQueries({ queryKey: ['workflows'] });
      toast(message);
    } catch (e) {
      setError(e);
    }
  };
  return (
    <div className="page">
      <PageTitle
        title="Automatizaciones"
        description="Diseña, organiza y ejecuta los procesos de tu equipo."
        actions={
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={18} />
            Nueva automatización
          </button>
        }
      />
      <ErrorBox error={error || loadError} />
      <div className="catalog-toolbar">
        <div className="segmented">
          <button
            className={filter === 'todos' ? 'selected' : ''}
            onClick={() => setFilter('todos')}
          >
            Todas <span>{data?.length || 0}</span>
          </button>
          <button
            className={filter === 'activa' ? 'selected' : ''}
            onClick={() => setFilter('activa')}
          >
            Activas
          </button>
          <button
            className={filter === 'borrador' ? 'selected' : ''}
            onClick={() => setFilter('borrador')}
          >
            Borradores
          </button>
          <button
            className={filter === 'archivada' ? 'selected' : ''}
            onClick={() => setFilter('archivada')}
          >
            Archivadas
          </button>
        </div>
        <div className="search-input">
          <Search size={17} />
          <input
            aria-label="Buscar automatizaciones"
            placeholder="Buscar automatizaciones…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      {isLoading ? (
        <Loading />
      ) : (
        <div className="workflow-grid">
          {data
            ?.filter(
              (w) =>
                (filter === 'todos' || w.status === filter) &&
                w.name.toLowerCase().includes(search.toLowerCase()),
            )
            .map((w) => (
              <article className="workflow-card" key={w.id}>
                <div className="card-top">
                  <StepIcon kind={w.id === 'inventario' ? 'csv' : 'upsert'} />
                  <Status value={w.status} />
                </div>
                <Link to={'/automatizaciones/' + w.id + '/editor'}>
                  <h2>{w.name}</h2>
                </Link>
                <p>{w.description}</p>
                <div className="workflow-meta">
                  <span>
                    <GitBranch size={15} />
                    {w.graph.nodes.length} nodos
                  </span>
                  <span>v{w.activeVersion || 'borrador'}</span>
                  <span>{w.graph.nodes[0]?.data.kind === 'file' ? 'Archivo' : 'Manual'}</span>
                </div>
                <dl>
                  <div>
                    <dt>Modificado</dt>
                    <dd>{date(w.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt>Última ejecución</dt>
                    <dd>{date(w.lastExecution?.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Responsable</dt>
                    <dd>{w.owner}</dd>
                  </div>
                </dl>
                <div className="card-actions">
                  <Link
                    className="button primary subtle"
                    to={'/automatizaciones/' + w.id + '/editor'}
                  >
                    Abrir editor
                    <ArrowUpRight size={15} />
                  </Link>
                  <button
                    className="icon-button"
                    title="Duplicar"
                    aria-label={'Duplicar ' + w.name}
                    onClick={() =>
                      void action(
                        () =>
                          post('/workflows', {
                            name: w.name + ' · copia',
                            description: w.description,
                            duplicateId: w.id,
                          }),
                        'Automatización duplicada',
                      )
                    }
                  >
                    <Copy size={17} />
                  </button>
                  <button
                    className="icon-button"
                    title={w.status === 'activa' ? 'Pausar' : 'Activar'}
                    aria-label={(w.status === 'activa' ? 'Pausar ' : 'Activar ') + w.name}
                    onClick={() =>
                      void action(
                        () =>
                          patch('/workflows/' + w.id, {
                            status: w.status === 'activa' ? 'pausada' : 'activa',
                          }),
                        'Estado actualizado',
                      )
                    }
                  >
                    {w.status === 'activa' ? <Pause size={17} /> : <Play size={17} />}
                  </button>
                  <button
                    className="icon-button"
                    title="Archivar"
                    aria-label={'Archivar ' + w.name}
                    onClick={() => setConfirming(w)}
                  >
                    <Archive size={17} />
                  </button>
                </div>
              </article>
            ))}
        </div>
      )}
      {creating && (
        <div className="modal-backdrop">
          <form
            className="modal"
            aria-label="Nueva automatización"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                const w = await post<Workflow>('/workflows', {
                  name: f.get('name'),
                  description: f.get('description'),
                });
                setCreating(false);
                await client.invalidateQueries({ queryKey: ['workflows'] });
                navigate('/automatizaciones/' + w.id + '/editor');
              } catch (e) {
                setError(e);
              }
            }}
          >
            <span className="eyebrow">UN NUEVO PROCESO</span>
            <h2>Nueva automatización</h2>
            <label>
              Nombre
              <input
                autoFocus
                name="name"
                required
                maxLength={100}
                placeholder="Por ejemplo, sincronización de productos"
              />
            </label>
            <label>
              Descripción
              <textarea name="description" maxLength={500} placeholder="¿Qué hará este flujo?" />
            </label>
            <ErrorBox error={error} />
            <div className="actions">
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  if (create) navigate('/automatizaciones');
                }}
              >
                Cancelar
              </button>
              <button className="primary">
                Crear y abrir editor
                <ArrowRight size={17} />
              </button>
            </div>
          </form>
        </div>
      )}
      {confirming && (
        <Confirm
          title="Archivar automatización"
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            void action(
              () => patch('/workflows/' + confirming.id, { status: 'archivada' }),
              'Automatización archivada',
            );
            setConfirming(null);
          }}
        >
          Se archivará «{confirming.name}» y se detendrá su programación. Los datos y el historial
          se conservarán.
        </Confirm>
      )}
    </div>
  );
}
export function Versions() {
  const { id } = useParams(),
    client = useQueryClient(),
    { toast } = useApp();
  const [confirming, setConfirming] = useState<number | null>(null),
    [error, setError] = useState<unknown>(null);
  const { data } = useQuery({
    queryKey: ['versions', id],
    queryFn: () =>
      api<
        {
          id: string;
          number: number;
          graph: Workflow['graph'];
          description: string;
          author: string;
          createdAt: string;
        }[]
      >(`/workflows/${id}/versions`),
  });
  const { data: w } = useQuery({
    queryKey: ['workflow', id],
    queryFn: () => api<Workflow>('/workflows/' + id),
  });
  return (
    <div className="page">
      <PageTitle
        title="Versiones del flujo"
        description={w?.name || 'Publicaciones inmutables y trazabilidad de cambios.'}
        actions={
          <Link className="button" to={'/automatizaciones/' + id + '/editor'}>
            <ArrowRight size={17} />
            Volver al editor
          </Link>
        }
      />
      <ErrorBox error={error} />
      <div className="panel versions-panel">
        {data?.length ? (
          data.map((v) => (
            <article className="version-row" key={v.id}>
              <span className="version-icon">
                <History size={22} />
              </span>
              <div>
                <h3>
                  Versión {v.number}
                  {v.number === w?.activeVersion && <Status value="publicada" />}
                </h3>
                <p>{v.description}</p>
                <small>
                  {date(v.createdAt)} · {v.author} · {v.graph.nodes.length} nodos
                </small>
              </div>
              <button
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(v.graph, null, 2)], { type: 'application/json' }),
                  );
                  a.download = `nexus-v${v.number}.json`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                <Download size={16} />
                JSON
              </button>
              <button onClick={() => setConfirming(v.number)}>
                <RotateCcw size={16} />
                Restaurar
              </button>
            </article>
          ))
        ) : (
          <Empty title="Sin versiones publicadas">Guarda y publica un flujo desde el editor.</Empty>
        )}
      </div>
      {confirming !== null && (
        <Confirm
          title="Restaurar como borrador"
          onClose={() => setConfirming(null)}
          onConfirm={() =>
            void post(`/workflows/${id}/restore/${confirming}`)
              .then(async () => {
                await client.invalidateQueries({ queryKey: ['workflow', id] });
                toast('Versión restaurada como nuevo borrador');
                setConfirming(null);
              })
              .catch(setError)
          }
        >
          Se sustituirá el borrador por la versión {confirming}. La versión publicada y su historial
          permanecerán guardados.
        </Confirm>
      )}
    </div>
  );
}
export function ExecutionRows({ data }: { data: Execution[] }) {
  return (
    <div
      className="table-scroll"
      tabIndex={0}
      role="region"
      aria-label="Tabla de datos desplazable"
    >
      <table>
        <thead>
          <tr>
            <th>Automatización</th>
            <th>Estado</th>
            <th>Inicio</th>
            <th>Registros</th>
            <th>Duración</th>
            <th>Versión</th>
            <th aria-label="Detalle" />
          </tr>
        </thead>
        <tbody>
          {data.map((e) => (
            <tr key={e.id}>
              <td>
                <Link to={'/historial/' + e.id}>
                  <strong>{e.name}</strong>
                  <small className="block">{e.trigger}</small>
                </Link>
              </td>
              <td>
                <Status value={e.status} />
              </td>
              <td>{date(e.createdAt)}</td>
              <td>
                {e.processed}
                <small className="block">{e.rejected} rechazados</small>
              </td>
              <td>{duration(e)}</td>
              <td>{e.version ? 'v' + e.version : 'Borrador'}</td>
              <td>
                <Link
                  className="button icon-button"
                  aria-label={'Ver ejecución ' + e.id}
                  to={'/historial/' + e.id}
                >
                  <ArrowUpRight size={18} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
