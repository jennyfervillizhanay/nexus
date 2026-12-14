import { Handle, Position, useStore, type Node, type NodeProps } from '@xyflow/react';
import type { CSSProperties } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { StepIcon } from '../components/ui';
import { labels, type Step } from '../../../packages/shared/src/graph';
import { STEP_HEIGHT } from './editor-layout';
export type FlowNode = Node<Step['data'], 'step'>;
export function FlowStep({ id, data, selected }: NodeProps<FlowNode>) {
  const write = ['update', 'insert'].includes(data.kind);
  const groupHeight = useStore((state) => {
    if (!write) return 0;
    const own = state.nodeLookup.get(id);
    const nextEdge = state.edges.find(
      (e) => e.source === id && state.nodeLookup.get(e.target)?.data.kind === 'notify',
    );
    const next = nextEdge ? state.nodeLookup.get(nextEdge.target) : undefined;
    if (
      !own ||
      !next ||
      Math.abs(own.position.x - next.position.x) > 30 ||
      next.position.y <= own.position.y
    )
      return 0;
    return next.position.y - own.position.y + (next.measured.height || STEP_HEIGHT) + 39;
  });
  const grouped = groupHeight > 0;
  return (
    <div
      data-branch-label={grouped ? data.label : undefined}
      style={grouped ? ({ '--branch-height': `${groupHeight}px` } as CSSProperties) : undefined}
      className={`flow-step ${selected ? 'is-selected' : ''} ${grouped ? 'branch-step branch-' + data.kind : ''}`}
    >
      <Handle type="target" position={Position.Top} />
      <StepIcon kind={data.kind} size={32} />
      <div className="flow-step-text">
        {data.kind === 'file' && <small>Disparador · Archivo local</small>}
        <strong title={grouped ? 'PostgreSQL' : data.label}>
          {grouped ? 'PostgreSQL' : data.label}
        </strong>
        <span>
          {data.kind === 'file'
            ? 'Importar registros del origen'
            : data.kind === 'condition'
              ? 'Buscar por clave de coincidencia'
              : data.kind === 'update'
                ? `Actualizar datos · ${data.config.table}`
                : data.kind === 'insert'
                  ? `Insertar registros · ${data.config.table}`
                  : data.kind === 'validate'
                    ? 'Comprobar campos obligatorios y formato'
                    : data.kind === 'end'
                      ? 'Proceso finalizado'
                      : data.kind === 'notify'
                        ? 'Notificación interna · Nexus'
                        : labels[data.kind]}
        </span>
      </div>
      <MoreHorizontal size={19} />
      {data.kind === 'condition' ? (
        <>
          <Handle type="source" position={Position.Bottom} id="yes" style={{ left: '26%' }} />
          <Handle type="source" position={Position.Bottom} id="no" style={{ left: '74%' }} />
        </>
      ) : (
        <Handle type="source" position={Position.Bottom} />
      )}
    </div>
  );
}
