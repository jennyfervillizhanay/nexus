import { useState, useRef, useEffect, useCallback, type DragEvent } from 'react';
import { Link, useParams, useNavigate, useBlocker } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  useReactFlow,
  useNodesInitialized,
  type Edge,
  type Connection as FlowConnection,
} from '@xyflow/react';
import {
  Search,
  ChevronDown,
  ChevronRight,
  Play,
  MoreHorizontal,
  CheckCircle2,
  Undo2,
  Redo2,
  ListTree,
  PanelLeftClose,
  PanelRightClose,
  ArrowDownWideNarrow,
  Save,
  History,
  Send,
  Download,
} from 'lucide-react';
import {
  configSchema,
  labels,
  type Graph,
  type Step,
  type Kind,
  type Config,
} from '../../../packages/shared/src/graph';
import {
  api,
  patch,
  post,
  date,
  type Workflow,
  type Source,
  type Execution,
} from '../services/api';
import { useApp } from '../app/context';
import { Status, StepIcon, ErrorBox, Loading } from '../components/ui';
import { FlowStep, type FlowNode } from './WorkflowNode';
import { arrangeSteps, initialFocus, STEP_HEIGHT } from './editor-layout';
import { NodeInspector } from './NodeInspector';
import { SyncDataIllustration } from '../components/SyncDataIllustration';
const categories: { name: string; items: { kind: Kind; description: string }[] }[] = [
  {
    name: 'Disparadores',
    items: [
      { kind: 'manual', description: 'Iniciar con un clic' },
      { kind: 'schedule', description: 'Frecuencia configurable' },
      { kind: 'file', description: 'Leer un archivo local' },
    ],
  },
  {
    name: 'Acciones de datos',
    items: [
      { kind: 'csv', description: 'Importar registros CSV' },
      { kind: 'excel', description: 'Leer una hoja de cálculo' },
      { kind: 'read', description: 'Consultar tablas autorizadas' },
      { kind: 'insert', description: 'Insertar registros nuevos' },
      { kind: 'update', description: 'Actualizar registros existentes' },
      { kind: 'upsert', description: 'Insertar o actualizar' },
      { kind: 'transform', description: 'Normalizar y convertir campos' },
      { kind: 'validate', description: 'Comprobar campos y duplicados' },
      { kind: 'export', description: 'Generar un informe CSV' },
    ],
  },
  {
    name: 'Control de flujo',
    items: [
      { kind: 'condition', description: 'Separar registros por una regla' },
      { kind: 'filter', description: 'Seleccionar registros' },
      { kind: 'parallel', description: 'Distribuir a varias ramas' },
      { kind: 'join', description: 'Unir resultados de ramas' },
      { kind: 'delay', description: 'Esperar un tiempo limitado' },
      { kind: 'end', description: 'Completar el proceso' },
    ],
  },
  {
    name: 'Utilidades',
    items: [
      { kind: 'log', description: 'Registrar recuento y duración' },
      { kind: 'notify', description: 'Crear un aviso en Nexus' },
    ],
  },
];
const serialize = (value: unknown) =>
  JSON.stringify(value, (_key, val) =>
    val && typeof val === 'object' && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val).sort(([a], [b]) => a.localeCompare(b)))
      : val,
  );
const nodeTypes = { step: FlowStep };
export function Editor() {
  const { id } = useParams();
  const { data, error, isLoading } = useQuery({
    queryKey: ['workflow', id],
    queryFn: () => api<Workflow>('/workflows/' + id),
  });
  if (isLoading) return <Loading />;
  if (!data) return <ErrorBox error={error} />;
  return (
    <ReactFlowProvider key={id}>
      <EditorBody workflow={data} />
    </ReactFlowProvider>
  );
}
function EditorBody({ workflow: w }: { workflow: Workflow }) {
  const navigate = useNavigate(),
    client = useQueryClient(),
    { toast } = useApp();
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(w.graph.nodes as FlowNode[]),
    [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(w.graph.edges);
  const [selected, setSelected] = useState<string | undefined>(
      w.graph.nodes.find((n) => n.data.kind === 'update')?.id || w.graph.nodes[0]?.id,
    ),
    [search, setSearch] = useState(''),
    [library, setLibrary] = useState(window.innerWidth > 850),
    [inspector, setInspector] = useState(window.innerWidth > 600),
    [structured, setStructured] = useState(false),
    [tab, setTab] = useState('mapping'),
    [menu, setMenu] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null),
    [validation, setValidation] = useState<string[] | null>(null),
    [mappingValid, setMappingValid] = useState(false),
    [name, setName] = useState(w.name),
    [savedName, setSavedName] = useState(w.name),
    [stamp, setStamp] = useState(w.updatedAt),
    [saved, setSaved] = useState(serialize(w.graph)),
    [version, setVersion] = useState(w.activeVersion),
    [status, setStatus] = useState(w.status);
  const { screenToFlowPosition, fitView, getViewport, setViewport } = useReactFlow();
  const initialized = useNodesInitialized();
  const focused = useRef(false);
  useEffect(() => {
    if (!initialized || focused.current) return;
    focused.current = true;
    const focus = initialFocus(w.graph);
    void fitView({
      nodes: focus,
      padding: 0.1,
      minZoom: window.innerWidth > 1370 ? 0.85 : window.innerWidth > 850 ? 0.75 : 0.65,
      maxZoom: 1.05,
    }).then(() => {
      const viewport = getViewport();
      const top = Math.min(
        ...w.graph.nodes.filter((n) => focus.some((f) => f.id === n.id)).map((n) => n.position.y),
      );
      // Mantiene el disparador visible cuando el grafo necesita desplazamiento vertical.
      if (Number.isFinite(top) && top * viewport.zoom + viewport.y < 24)
        void setViewport({ ...viewport, y: 24 - top * viewport.zoom });
    });
  }, [initialized, fitView, getViewport, setViewport, w.graph]);
  const undoStack = useRef<Graph[]>([]),
    redoStack = useRef<Graph[]>([]),
    [historyTick, tick] = useState(0);
  const flowRef = useRef<HTMLDivElement>(null);
  const sources = useQuery({ queryKey: ['files'], queryFn: () => api<Source[]>('/files') });
  const runs = useQuery({
    queryKey: ['executions'],
    queryFn: () => api<Execution[]>('/executions'),
    refetchInterval: 2000,
  });
  const last = runs.data?.find((e) => e.workflowId === w.id);
  const selectedNode = nodes.find((n) => n.id === selected),
    graph = useCallback(
      (): Graph => ({
        nodes: nodes.map((n) => ({ id: n.id, type: 'step', position: n.position, data: n.data })),
        edges: edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle,
          label: typeof e.label === 'string' ? e.label : undefined,
          type: 'smoothstep',
        })),
      }),
      [nodes, edges],
    );
  const dirty = serialize(graph()) !== saved || name !== savedName;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (window.confirm('Tienes cambios sin guardar. ¿Quieres salir del editor?'))
        blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
  }, [dirty]);
  const remember = () => {
    undoStack.current.push(structuredClone(graph()));
    if (undoStack.current.length > 40) undoStack.current.shift();
    redoStack.current = [];
    tick(historyTick + 1);
    setMappingValid(false);
    setValidation(null);
  };
  const change = (id: string, data: Partial<Step['data']>) => {
    remember();
    setNodes((list) => list.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...data } } : n)));
  };
  const changeConfig = (data: Partial<Config>) => {
    if (selectedNode) change(selectedNode.id, { config: { ...selectedNode.data.config, ...data } });
  };
  const add = (kind: Kind, position?: { x: number; y: number }) => {
    remember();
    const id = crypto.randomUUID();
    const newNode: FlowNode = {
      id,
      type: 'step',
      position: position || {
        x: 330,
        y: Math.max(...nodes.map((n) => n.position.y), 0) + STEP_HEIGHT + 48,
      },
      data: {
        kind,
        label: labels[kind],
        config: configSchema.parse({
          sourceId: ['file', 'csv', 'excel'].includes(kind) ? sources.data?.[0]?.id : undefined,
        }),
      },
    };
    setNodes((n) => [...n, newNode]);
    setSelected(id);
    setTab(['insert', 'update', 'upsert'].includes(kind) ? 'mapping' : 'config');
    setInspector(true);
    toast('Paso añadido. Conecta sus puntos de entrada y salida.');
  };
  const onConnect = (connection: FlowConnection) => {
    remember();
    setEdges((list) =>
      addEdge(
        {
          ...connection,
          id: crypto.randomUUID(),
          type: 'smoothstep',
          label:
            connection.sourceHandle === 'yes'
              ? 'Sí (Existe)'
              : connection.sourceHandle === 'no'
                ? 'No (Nuevo)'
                : undefined,
        },
        list,
      ),
    );
  };
  const restoreHistory = (redo: boolean) => {
    const stack = redo ? redoStack : undoStack;
    const next = stack.current.pop();
    if (!next) return;
    (redo ? undoStack : redoStack).current.push(graph());
    setNodes(next.nodes as FlowNode[]);
    setEdges(next.edges);
    tick(historyTick + 1);
  };
  const save = async () => {
    const g = graph();
    const result = await patch<Workflow>('/workflows/' + w.id, {
      name,
      graph: g,
      updatedAt: stamp,
    });
    setStamp(result.updatedAt);
    setSavedName(name);
    setSaved(serialize(g));
    await client.invalidateQueries({ queryKey: ['workflows'] });
    return result;
  };
  const perform = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const run = async (draft: boolean) => {
    await save();
    const ex = await post<Execution>('/workflows/' + w.id + '/run', {
      draft,
      idempotencyKey: crypto.randomUUID(),
    });
    await client.invalidateQueries({ queryKey: ['executions'] });
    toast('Ejecución enviada al worker · ' + ex.id.slice(0, 8));
  };
  const sourceId =
    selectedNode?.data.config.sourceId ||
    nodes.find((n) => ['file', 'csv', 'excel'].includes(n.data.kind))?.data.config.sourceId;
  const source = sources.data?.find((s) => s.id === sourceId);
  const config = selectedNode?.data.config;
  const validateMapping = async () => {
    if (!config || !selectedNode) return;
    const response = await post<{ errors: string[] }>('/mapping/validate', { sourceId, config });
    setMappingValid(response.errors.length === 0);
    setValidation(response.errors);
  };
  return (
    <div
      className={`editor-layout ${!library ? 'library-hidden' : ''} ${!inspector ? 'inspector-hidden' : ''}`}
    >
      {library && (
        <aside className="step-library">
          <h2>Biblioteca de pasos</h2>
          <div className="search-input">
            <Search size={17} />
            <input
              aria-label="Buscar pasos"
              placeholder="Buscar pasos…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {categories.map((category) => (
            <details open key={category.name}>
              <summary>{category.name}</summary>
              <div>
                {category.items
                  .filter((i) =>
                    (labels[i.kind] + ' ' + i.description)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((i) => (
                    <button
                      key={i.kind}
                      className="library-item"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/nexus', i.kind);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => add(i.kind)}
                    >
                      <StepIcon kind={i.kind} size={24} />
                      <span>
                        <strong>{labels[i.kind]}</strong>
                        <small>{i.description}</small>
                      </span>
                    </button>
                  ))}
              </div>
            </details>
          ))}
          <p className="library-hint">Arrastra un paso al lienzo o pulsa para añadirlo.</p>
        </aside>
      )}
      <section className="editor-main">
        <div className="editor-heading">
          <div className="breadcrumb">
            <Link to="/automatizaciones">Automatizaciones</Link>
            <ChevronRight size={16} />
            <span>{name}</span>
          </div>
          <div className="editor-title-row">
            <input
              aria-label="Nombre de la automatización"
              className="title-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
            />
            <Status value={status} />
            <div className="editor-actions">
              <button
                className="text-button version-button"
                onClick={() => navigate('/automatizaciones/' + w.id + '/versiones')}
              >
                Versión {version ? 'v' + version : 'borrador'}
                <ChevronDown size={16} />
              </button>
              <button disabled={busy} onClick={() => void perform(() => run(true))}>
                <Play size={16} />
                Probar
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    await save();
                    toast('Cambios guardados');
                  })
                }
              >
                <Save size={16} />
                Guardar cambios{dirty && <span className="unsaved-dot" />}
              </button>
              <button
                className="icon-button"
                aria-label="Más acciones del flujo"
                onClick={() => setMenu(!menu)}
              >
                <MoreHorizontal size={20} />
              </button>
            </div>
          </div>
          <p>{w.description}</p>
          {menu && (
            <div className="dropdown editor-menu">
              <button
                onClick={() =>
                  void perform(async () => {
                    await save();
                    await post('/workflows/' + w.id + '/publish', {
                      description: 'Publicación desde el editor',
                    });
                    const updated = await api<Workflow>('/workflows/' + w.id);
                    setStamp(updated.updatedAt);
                    setVersion(updated.activeVersion);
                    setStatus(updated.status);
                    setMenu(false);
                    toast('Versión publicada e inmutable');
                  })
                }
              >
                <Send size={17} />
                Publicar nueva versión
              </button>
              <button onClick={() => void perform(() => run(false))}>
                <Play size={17} />
                Ejecutar versión publicada
              </button>
              <button onClick={() => navigate('/automatizaciones/' + w.id + '/versiones')}>
                <History size={17} />
                Historial de versiones
              </button>
              <button
                onClick={() =>
                  void perform(async () => {
                    const response = await post<{ errors: string[] }>(
                      '/workflows/' + w.id + '/validate',
                      graph(),
                    );
                    setValidation(response.errors);
                    setMenu(false);
                    toast(
                      response.errors.length
                        ? 'Revisa los errores del flujo'
                        : 'Estructura del flujo válida',
                    );
                  })
                }
              >
                <CheckCircle2 size={17} />
                Validar estructura
              </button>
              <button
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(graph(), null, 2)], { type: 'application/json' }),
                  );
                  a.download = 'nexus-flujo.json';
                  a.click();
                  URL.revokeObjectURL(a.href);
                  setMenu(false);
                }}
              >
                <Download size={17} />
                Exportar flujo JSON
              </button>
            </div>
          )}
          <ErrorBox error={error} />
          {validation && validation.length > 0 && (
            <div className="error" role="alert">
              <div>
                {validation.map((v) => (
                  <p key={v}>{v}</p>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="canvas-toolbar">
          <div>
            <button
              className="icon-button"
              aria-label="Contraer o ampliar biblioteca"
              onClick={() => setLibrary(!library)}
            >
              <PanelLeftClose size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="Deshacer"
              disabled={!undoStack.current.length}
              onClick={() => restoreHistory(false)}
            >
              <Undo2 size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="Rehacer"
              disabled={!redoStack.current.length}
              onClick={() => restoreHistory(true)}
            >
              <Redo2 size={17} />
            </button>
            <span className="toolbar-divider" />
            <button
              className="icon-button"
              aria-label="Organizar verticalmente"
              onClick={() => {
                remember();
                setNodes(arrangeSteps(graph()) as FlowNode[]);
                setTimeout(() => void fitView({ padding: 0.15 }), 50);
              }}
            >
              <ArrowDownWideNarrow size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="Alternativa estructurada"
              aria-pressed={structured}
              onClick={() => setStructured(!structured)}
            >
              <ListTree size={17} />
            </button>
          </div>
          <small>
            {nodes.length} pasos · {edges.length} conexiones{dirty ? ' · Cambios sin guardar' : ''}
          </small>
          <button
            className="icon-button"
            aria-label="Contraer o ampliar inspector"
            onClick={() => setInspector(!inspector)}
          >
            <PanelRightClose size={17} />
          </button>
        </div>
        <div
          className="flow-canvas"
          ref={flowRef}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(e: DragEvent) => {
            e.preventDefault();
            const kind = e.dataTransfer.getData('application/nexus') as Kind;
            if (categories.some((c) => c.items.some((i) => i.kind === kind)))
              add(kind, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
          }}
        >
          {!structured ? (
            <>
              {source &&
                nodes.some((n) => ['file', 'csv', 'excel'].includes(n.data.kind)) &&
                nodes.some((n) => ['insert', 'update', 'upsert'].includes(n.data.kind)) && (
                  <div className="sync-context-card">
                    <SyncDataIllustration />
                    <div>
                      <strong>
                        Sincronización
                        <br />
                        de datos
                      </strong>
                      <small>{source?.name.endsWith('.csv') ? 'CSV' : 'Excel'} ⇄ PostgreSQL</small>
                    </div>
                  </div>
                )}
              <ReactFlow<FlowNode>
                nodes={nodes}
                edges={edges.map((e) => ({
                  ...e,
                  style: {
                    stroke:
                      e.sourceHandle === 'no'
                        ? '#d18b76'
                        : e.sourceHandle === 'yes'
                          ? '#217346'
                          : 'var(--connector)',
                    strokeWidth: 1.6,
                  },
                  labelStyle: {
                    fill: e.sourceHandle === 'no' ? '#6a3021' : '#155b36',
                    fontWeight: 600,
                    fontSize: 13,
                  },
                  labelBgStyle: { fill: e.sourceHandle === 'no' ? '#f4c1b2' : '#d7ebdc' },
                  labelBgPadding: [12, 7] as [number, number],
                  labelBgBorderRadius: 14,
                }))}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeDragStart={remember}
                onNodeDragStop={() => setMappingValid(false)}
                onNodeClick={(_e, n) => {
                  setSelected(n.id);
                  setInspector(true);
                  setMappingValid(false);
                  setTab(
                    ['insert', 'update', 'upsert'].includes(n.data.kind) ? 'mapping' : 'config',
                  );
                }}
                onNodesDelete={remember}
                onEdgesDelete={remember}
                connectionRadius={24}
                minZoom={0.25}
                maxZoom={1.6}
                defaultEdgeOptions={{ type: 'smoothstep' }}
                deleteKeyCode={['Backspace', 'Delete']}
                ariaLabelConfig={{
                  'controls.zoomIn.ariaLabel': 'Acercar',
                  'controls.zoomOut.ariaLabel': 'Alejar',
                  'controls.fitView.ariaLabel': 'Ajustar contenido',
                  'controls.interactive.ariaLabel': 'Alternar interacción',
                }}
              >
                <Background gap={24} size={0.5} color="var(--grid-dot)" />
                <Controls showInteractive={false} />
              </ReactFlow>
            </>
          ) : (
            <div className="structured-view">
              <h2>Secuencia y configuración del flujo</h2>
              {nodes.map((n, i) => (
                <button
                  key={n.id}
                  onClick={() => {
                    setSelected(n.id);
                    setInspector(true);
                  }}
                >
                  <span>{i + 1}</span>
                  <StepIcon kind={n.data.kind} />
                  <div>
                    <strong>{n.data.label}</strong>
                    <small>
                      {edges
                        .filter((e) => e.source === n.id)
                        .map(
                          (e) =>
                            '→ ' +
                            nodes.find((n) => n.id === e.target)?.data.label +
                            (e.sourceHandle ? ' (' + e.sourceHandle + ')' : ''),
                        )
                        .join(' · ') || 'Sin salida'}
                    </small>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="execution-summary">
          <span className="summary-icon">
            <ListTree size={23} />
          </span>
          <div>
            <div className="summary-title">
              <strong>Última ejecución</strong>
              <ChevronDown size={15} />
              {last ? <Status value={last.status} /> : <span className="muted">Sin ejecutar</span>}
            </div>
            <div className="summary-details">
              {last ? (
                <>
                  <span>{date(last.createdAt)}</span>
                  <span>{last.processed} registros procesados</span>
                  <span>{last.updated} actualizados</span>
                  <span>{last.inserted} nuevos</span>
                  <span>{last.rejected} rechazados</span>
                </>
              ) : (
                <span>Prueba el flujo para obtener resultados reales.</span>
              )}
            </div>
          </div>
          {last && (
            <Link to={'/historial/' + last.id}>
              Ver detalles
              <ChevronRight size={17} />
            </Link>
          )}
        </div>
      </section>
      {inspector && (
        <NodeInspector
          selectedNode={selectedNode}
          tab={tab}
          setTab={setTab}
          sourceId={sourceId}
          source={source}
          sources={sources.data}
          mappingValid={mappingValid}
          validation={validation}
          changeConfig={changeConfig}
          onSourceChange={(id) => {
            const start = nodes.find((n) => ['file', 'csv', 'excel'].includes(n.data.kind));
            if (start) change(start.id, { config: { ...start.data.config, sourceId: id } });
          }}
          onChangeLabel={(label) => {
            if (selectedNode) change(selectedNode.id, { label });
          }}
          onValidateMapping={() => void perform(validateMapping)}
          onValidateStructure={() =>
            void perform(async () => {
              const response = await post<{ errors: string[] }>(
                '/workflows/' + w.id + '/validate',
                graph(),
              );
              setValidation(response.errors);
            })
          }
          onDuplicate={() => {
            if (!selectedNode) return;
            remember();
            const id = crypto.randomUUID();
            setNodes((n) => [
              ...n,
              {
                ...structuredClone(selectedNode),
                id,
                position: { x: selectedNode.position.x + 40, y: selectedNode.position.y + 100 },
                data: { ...selectedNode.data, label: selectedNode.data.label + ' · copia' },
              },
            ]);
            setSelected(id);
          }}
          onDelete={() => {
            if (!selectedNode || !window.confirm('¿Eliminar este paso y sus conexiones?')) return;
            remember();
            setNodes((n) => n.filter((n) => n.id !== selectedNode.id));
            setEdges((e) =>
              e.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id),
            );
            setSelected(nodes.find((n) => n.id !== selectedNode.id)?.id);
          }}
          onClose={() => setInspector(false)}
        />
      )}
    </div>
  );
}
