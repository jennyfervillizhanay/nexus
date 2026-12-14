import { Link } from 'react-router-dom';
import {
  X,
  Plus,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  ArrowUpRight,
  Copy,
  Trash2,
} from 'lucide-react';
import { StepIcon } from '../components/ui';
import { labels, fields, type Config } from '../../../packages/shared/src/graph';
import type { Source } from '../services/api';
import type { FlowNode } from './WorkflowNode';
type Props = {
  selectedNode?: FlowNode;
  tab: string;
  setTab: (tab: string) => void;
  sourceId?: string;
  source?: Source;
  sources?: Source[];
  mappingValid: boolean;
  validation: string[] | null;
  changeConfig: (config: Partial<Config>) => void;
  onSourceChange: (id: string) => void;
  onChangeLabel: (label: string) => void;
  onValidateMapping: () => void;
  onValidateStructure: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
};
export function NodeInspector({
  selectedNode,
  tab,
  setTab,
  sourceId,
  source,
  sources,
  mappingValid,
  validation,
  changeConfig,
  onSourceChange,
  onChangeLabel,
  onValidateMapping,
  onValidateStructure,
  onDuplicate,
  onDelete,
  onClose,
}: Props) {
  const config = selectedNode?.data.config;
  const isWrite = !!selectedNode && ['insert', 'update', 'upsert'].includes(selectedNode.data.kind);
  const destFields =
    config?.table === 'inventario' ? ['sku', 'nombre', 'cantidad', 'precio', 'modificado'] : fields;
  return (
    <aside className="node-inspector">
      {selectedNode && config ? (
        <>
          <div className="inspector-heading">
            <StepIcon kind={isWrite ? 'postgresql' : selectedNode.data.kind} size={33} />
            <div>
              <h2>{isWrite ? 'PostgreSQL' : labels[selectedNode.data.kind]}</h2>
              <p>{selectedNode.data.label}</p>
            </div>
            <button className="icon-button" aria-label="Cerrar inspector" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
          <div className="inspector-tabs" role="tablist" aria-label="Opciones del nodo">
            <button
              role="tab"
              aria-selected={tab === 'config'}
              className={tab === 'config' ? 'selected' : ''}
              onClick={() => setTab('config')}
            >
              Configuración
            </button>
            {isWrite && (
              <button
                role="tab"
                aria-selected={tab === 'mapping'}
                className={tab === 'mapping' ? 'selected' : ''}
                onClick={() => setTab('mapping')}
              >
                Mapeo de datos
              </button>
            )}
            <button
              role="tab"
              aria-selected={tab === 'validation'}
              className={tab === 'validation' ? 'selected' : ''}
              onClick={() => setTab('validation')}
            >
              Validación
            </button>
          </div>
          <div className="inspector-content">
            {tab === 'mapping' && isWrite ? (
              <>
                <label>
                  Origen de datos
                  <div className="select-with-icon">
                    <StepIcon kind="excel" size={20} />
                    <select
                      aria-label="Origen de datos"
                      value={sourceId || ''}
                      onChange={(e) => onSourceChange(e.target.value)}
                    >
                      <option value="">Seleccionar archivo</option>
                      {sources?.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
                <label>
                  Destino
                  <div className="select-with-icon">
                    <StepIcon kind="postgresql" size={21} />
                    <select
                      aria-label="Tabla de destino"
                      value={config.table}
                      onChange={(e) =>
                        changeConfig({ table: e.target.value as Config['table'], mapping: {} })
                      }
                    >
                      <option value="clientes">PostgreSQL – Tabla: clientes</option>
                      <option value="inventario">PostgreSQL – Tabla: inventario</option>
                    </select>
                  </div>
                </label>
                <div className="mapping-heading">
                  <h3>Mapeo de campos</h3>
                  <button
                    onClick={() => {
                      const mapping: Record<string, string> = {};
                      source?.columns.forEach((c) => {
                        const match = destFields.find(
                          (f) =>
                            f.replace(/_/g, '').toLowerCase() === c.replace(/_/g, '').toLowerCase(),
                        );
                        if (match) mapping[c] = match;
                      });
                      changeConfig({ mapping });
                    }}
                  >
                    <RefreshCw size={13} />
                    Autocompletar
                  </button>
                </div>
                <div className="mapping-table">
                  <div className="mapping-header">
                    <span>Columna de origen</span>
                    <span>Columna de destino</span>
                    <span />
                  </div>
                  {Object.entries(config.mapping)
                    .sort(
                      ([a], [b]) =>
                        (source?.columns.indexOf(a) ?? 0) - (source?.columns.indexOf(b) ?? 0),
                    )
                    .map(([from, to]) => (
                      <div className="mapping-row" key={from}>
                        <select
                          aria-label={'Origen ' + from}
                          value={from}
                          onChange={(e) => {
                            const mapping = { ...config.mapping };
                            delete mapping[from];
                            mapping[e.target.value] = to;
                            changeConfig({ mapping });
                          }}
                        >
                          {[...new Set([...(source?.columns || []), from])].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                        <select
                          aria-label={'Destino de ' + from}
                          value={to}
                          onChange={(e) =>
                            changeConfig({ mapping: { ...config.mapping, [from]: e.target.value } })
                          }
                        >
                          {destFields.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                        <button
                          className="icon-button"
                          aria-label={'Eliminar mapeo ' + from}
                          onClick={() => {
                            const mapping = { ...config.mapping };
                            delete mapping[from];
                            changeConfig({ mapping });
                          }}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                </div>
                <button
                  className="add-mapping"
                  onClick={() => {
                    const from = source?.columns.find((c) => !(c in config.mapping));
                    if (from)
                      changeConfig({ mapping: { ...config.mapping, [from]: destFields[0] } });
                  }}
                >
                  <Plus size={17} />
                  Añadir mapeo
                </button>
                <label>
                  Clave de coincidencia
                  <select
                    value={config.key}
                    aria-label="Clave de coincidencia"
                    onChange={(e) => changeConfig({ key: e.target.value })}
                  >
                    {destFields.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <button className="validate-mapping" onClick={onValidateMapping}>
                  <CheckCircle2 size={17} />
                  Validar mapeo y tipos
                </button>
                {mappingValid && (
                  <div className="mapping-valid">
                    <CheckCircle2 size={29} />
                    <div>
                      <strong>Mapeo válido</strong>
                      <small>
                        {Object.keys(config.mapping).length} campos. Tipos comprobados con el
                        archivo de origen.
                      </small>
                    </div>
                  </div>
                )}
                <details className="advanced">
                  <summary>Avanzado</summary>
                  <p>
                    Procesamiento en lotes de 100 registros. Sin eliminaciones. Los registros
                    rechazados se conservan en el historial.
                  </p>
                </details>
              </>
            ) : tab === 'validation' ? (
              <>
                <h3>Validación del flujo</h3>
                <p className="muted">
                  Comprueba las conexiones, las ramas, los ciclos y la configuración obligatoria.
                </p>
                <button onClick={onValidateStructure}>
                  <CheckCircle2 size={16} />
                  Validar estructura
                </button>
                {validation && validation.length === 0 && (
                  <div className="mapping-valid">
                    <CheckCircle2 size={23} />
                    <strong>Estructura válida</strong>
                  </div>
                )}
                <label>
                  Reintentos del nodo
                  <input
                    type="number"
                    min="0"
                    max="3"
                    value={config.retries}
                    onChange={(e) => changeConfig({ retries: Number(e.target.value) })}
                  />
                </label>
                <p className="footnote">
                  Hasta 3 reintentos, con espera progresiva. La ejecución completa está limitada a
                  120 segundos.
                </p>
              </>
            ) : (
              <>
                <label>
                  Nombre del paso
                  <input
                    value={selectedNode.data.label}
                    onChange={(e) => onChangeLabel(e.target.value)}
                    maxLength={100}
                  />
                </label>
                {['file', 'csv', 'excel'].includes(selectedNode.data.kind) && (
                  <>
                    <label>
                      Archivo de origen
                      <select
                        value={config.sourceId || ''}
                        onChange={(e) => changeConfig({ sourceId: e.target.value })}
                      >
                        <option value="">Selecciona un archivo</option>
                        {sources?.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Columna incremental (opcional)
                      <input
                        value={config.incrementalField || ''}
                        onChange={(e) =>
                          changeConfig({ incrementalField: e.target.value || undefined })
                        }
                        placeholder="Por ejemplo, modificado"
                      />
                    </label>
                    <Link className="button" to="/datos">
                      Importar otro archivo
                      <ArrowUpRight size={16} />
                    </Link>
                  </>
                )}
                {selectedNode.data.kind === 'validate' && (
                  <>
                    <label>
                      Campos obligatorios
                      <input
                        value={config.required.join(',')}
                        onChange={(e) => changeConfig({ required: e.target.value.split(',') })}
                      />
                      <small>Separados por comas. Respeta las mayúsculas del archivo.</small>
                    </label>
                    <label>
                      Campo para detectar duplicados
                      <input
                        value={config.key}
                        onChange={(e) => changeConfig({ key: e.target.value })}
                      />
                    </label>
                  </>
                )}
                {['condition', 'filter'].includes(selectedNode.data.kind) && (
                  <>
                    <label>
                      Campo de origen
                      <input
                        value={config.field}
                        onChange={(e) => changeConfig({ field: e.target.value })}
                      />
                    </label>
                    <label>
                      Operador
                      <select
                        value={config.operator}
                        onChange={(e) =>
                          changeConfig({ operator: e.target.value as Config['operator'] })
                        }
                      >
                        <option value="exists">Existe en el destino (condición)</option>
                        <option value="equals">Es igual a</option>
                        <option value="contains">Contiene</option>
                        <option value="gt">Es mayor que</option>
                      </select>
                    </label>
                    {config.operator !== 'exists' && (
                      <label>
                        Valor
                        <input
                          value={config.value}
                          onChange={(e) => changeConfig({ value: e.target.value })}
                        />
                      </label>
                    )}
                    <p className="footnote">
                      Conecta cada salida del nodo: izquierda Sí, derecha No. La existencia se
                      comprueba por la clave de la tabla.
                    </p>
                  </>
                )}
                {selectedNode.data.kind === 'transform' && (
                  <>
                    <h3>Transformaciones declarativas</h3>
                    {config.transforms.map((t, i) => (
                      <div className="transform-row" key={i}>
                        <input
                          aria-label={'Campo de transformación ' + (i + 1)}
                          value={t.field}
                          onChange={(e) =>
                            changeConfig({
                              transforms: config.transforms.map((v, j) =>
                                j === i ? { ...v, field: e.target.value } : v,
                              ),
                            })
                          }
                          placeholder="Campo"
                        />
                        <select
                          aria-label={'Operación de transformación ' + (i + 1)}
                          value={t.op}
                          onChange={(e) =>
                            changeConfig({
                              transforms: config.transforms.map((v, j) =>
                                j === i ? { ...v, op: e.target.value as typeof t.op } : v,
                              ),
                            })
                          }
                        >
                          {[
                            ['trim', 'Normalizar espacios'],
                            ['lower', 'Minúsculas'],
                            ['upper', 'Mayúsculas'],
                            ['number', 'Convertir a número'],
                            ['date', 'Normalizar fecha'],
                            ['default', 'Valor predeterminado'],
                          ].map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        {t.op === 'default' && (
                          <input
                            aria-label="Valor predeterminado"
                            value={t.value || ''}
                            onChange={(e) =>
                              changeConfig({
                                transforms: config.transforms.map((v, j) =>
                                  j === i ? { ...v, value: e.target.value } : v,
                                ),
                              })
                            }
                          />
                        )}
                        <button
                          className="icon-button"
                          aria-label={'Eliminar transformación ' + (i + 1)}
                          onClick={() =>
                            changeConfig({
                              transforms: config.transforms.filter((_, j) => j !== i),
                            })
                          }
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() =>
                        changeConfig({
                          transforms: [...config.transforms, { field: 'Nombre', op: 'trim' }],
                        })
                      }
                    >
                      <Plus size={16} />
                      Añadir transformación
                    </button>
                  </>
                )}
                {selectedNode.data.kind === 'delay' && (
                  <label>
                    Espera en milisegundos
                    <input
                      type="number"
                      min="0"
                      max="5000"
                      value={config.delayMs}
                      onChange={(e) => changeConfig({ delayMs: Number(e.target.value) })}
                    />
                  </label>
                )}
                {selectedNode.data.kind === 'notify' && (
                  <label>
                    Mensaje interno
                    <textarea
                      value={config.message}
                      maxLength={300}
                      onChange={(e) => changeConfig({ message: e.target.value })}
                    />
                  </label>
                )}
                {['read', 'condition', 'filter'].includes(selectedNode.data.kind) && (
                  <label>
                    Tabla autorizada
                    <select
                      value={config.table}
                      onChange={(e) => changeConfig({ table: e.target.value as Config['table'] })}
                    >
                      <option>clientes</option>
                      <option>inventario</option>
                    </select>
                  </label>
                )}
                {isWrite && (
                  <button onClick={() => setTab('mapping')}>
                    Configurar mapeo
                    <ChevronRight size={16} />
                  </button>
                )}
                {selectedNode.data.kind === 'schedule' && (
                  <Link className="button" to="/sincronizacion">
                    Configurar frecuencia
                    <ArrowUpRight size={16} />
                  </Link>
                )}
                <details className="advanced">
                  <summary>Configuración completa</summary>
                  <pre>{JSON.stringify(config, null, 2)}</pre>
                </details>
                <div className="node-actions">
                  <button onClick={onDuplicate}>
                    <Copy size={16} />
                    Duplicar
                  </button>
                  <button onClick={onDelete}>
                    <Trash2 size={16} />
                    Eliminar
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="muted">Selecciona un paso del flujo.</p>
      )}
    </aside>
  );
}
