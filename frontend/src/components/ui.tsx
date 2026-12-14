import type { ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Database,
  FileSpreadsheet,
  FileText,
  Bell,
  GitBranch,
  Check,
  SlidersHorizontal,
  Play,
  Timer,
  GitMerge,
  Split,
  Filter,
  Download,
  SquareTerminal,
  Flag,
  Upload,
} from 'lucide-react';
import type { Kind } from '../../../packages/shared/src/graph';
export function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={'brand ' + (small ? 'small' : '')}>
      <img className="logo-light" src="/brand/logo-horizontal.svg" alt="Nexus" />
      <img className="logo-dark" src="/brand/logo-horizontal-dark.svg" alt="Nexus" />
    </span>
  );
}
export function Status({ value }: { value: string }) {
  const good = ['activa', 'publicada', 'completada', 'disponible'].includes(value),
    bad = ['fallida', 'archivada'].includes(value);
  return (
    <span
      className={`status ${good ? 'good' : bad ? 'bad' : value === 'incidencias' ? 'warning' : ''}`}
    >
      {good ? (
        <CheckCircle2 size={13} />
      ) : bad ? (
        <AlertCircle size={13} />
      ) : value === 'ejecutando' ? (
        <LoaderCircle className="spin" size={13} />
      ) : (
        <Clock3 size={13} />
      )}
      {{
        borrador: 'Borrador',
        activa: 'Activa',
        publicada: 'Publicada',
        pausada: 'Pausada',
        archivada: 'Archivada',
        pendiente: 'Pendiente',
        ejecutando: 'En ejecución',
        completada: 'Completada',
        incidencias: 'Con incidencias',
        fallida: 'Fallida',
        cancelada: 'Cancelada',
        omitida: 'Omitida',
        disponible: 'Disponible',
        'sin verificar': 'Sin verificar',
      }[value] || value}
    </span>
  );
}
export function StepIcon({ kind, size = 25 }: { kind: Kind | string; size?: number }) {
  const postgres = ['postgresql', 'read', 'insert', 'update', 'upsert'].includes(kind);
  if (postgres || kind === 'excel')
    return (
      <span
        className={`step-icon integration-icon icon-${kind}`}
        style={{ minWidth: size + 10, minHeight: size + 10 }}
      >
        <img
          src={postgres ? '/integrations/postgresql.svg' : '/integrations/xlsx.svg'}
          alt=""
          aria-hidden="true"
          style={{ width: size, height: size }}
        />
      </span>
    );

  const Icon =
    (
      {
        manual: Play,
        schedule: Clock3,
        file: FileSpreadsheet,
        csv: FileText,
        excel: FileSpreadsheet,
        read: Database,
        insert: Database,
        update: Database,
        upsert: Database,
        validate: Check,
        transform: SlidersHorizontal,
        condition: GitBranch,
        filter: Filter,
        parallel: Split,
        join: GitMerge,
        delay: Timer,
        export: Download,
        notify: Bell,
        log: SquareTerminal,
        end: Flag,
        postgresql: Database,
        internal: Bell,
        upload: Upload,
      } as Record<string, typeof Database>
    )[kind] || Database;
  return (
    <span className={`step-icon icon-${kind}`}>
      <Icon size={size} strokeWidth={1.8} />
    </span>
  );
}
export function PageTitle({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <div className="eyebrow">ESPACIO DE TRABAJO / NEXUS</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="page-actions">{actions}</div>
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Database size={30} />
      <h3>{title}</h3>
      <p>{children || 'Los resultados aparecerán aquí cuando se ejecute un proceso.'}</p>
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading">
      <LoaderCircle className="spin" />
      Cargando Nexus…
    </div>
  );
}
export function ErrorBox({ error }: { error: unknown }) {
  return error ? (
    <div className="error" role="alert">
      <AlertCircle size={18} />
      {error instanceof Error ? error.message : String(error)}
    </div>
  ) : null;
}
export function Confirm({
  title,
  children,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="actions">
          <button autoFocus onClick={onClose}>
            Cancelar
          </button>
          <button className="primary" onClick={onConfirm}>
            Confirmar
          </button>
        </div>
      </section>
    </div>
  );
}
