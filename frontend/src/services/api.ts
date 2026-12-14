import type { Graph, Row } from '../../../packages/shared/src/graph';
let csrf = '';
export const setCSRF = (value: string) => {
  csrf = value;
};
export async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const upload = options.body instanceof FormData;
  const res = await fetch('/api' + url, {
    ...options,
    headers: {
      ...(upload ? {} : { 'Content-Type': 'application/json' }),
      'X-CSRF-Token': csrf,
      ...options.headers,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ message: 'No se puede conectar con Nexus.' }));
    throw new Error(data.message || 'La operación ha fallado.');
  }
  return res.json() as Promise<T>;
}
export const post = <T>(url: string, body: unknown = {}) =>
  api<T>(url, { method: 'POST', body: JSON.stringify(body) });
export const patch = <T>(url: string, body: unknown) =>
  api<T>(url, { method: 'PATCH', body: JSON.stringify(body) });
export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  csrf: string;
  preferences: { theme?: string; timezone?: string; notifications?: boolean; compact?: boolean };
};
export type Workflow = {
  id: string;
  name: string;
  description: string;
  status: string;
  graph: Graph;
  activeVersion: number;
  owner: string;
  updatedAt: string;
  createdAt: string;
  schedule: Record<string, string | number>;
  cursor: string | null;
  lastExecution?: Execution;
};
export type Execution = {
  id: string;
  workflowId: string;
  name: string;
  version: number;
  trigger: string;
  status: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  processed: number;
  inserted: number;
  updated: number;
  rejected: number;
  actor: string;
  errors: { node: string; row: number; field: string; message: string }[];
  result: Row[];
  logs?: {
    id: string;
    nodeId: string;
    name: string;
    status: string;
    count: number;
    duration: number;
    attempt: number;
    message: string;
    createdAt: string;
  }[];
};
export type Source = { id: string; name: string; columns: string[]; rows?: Row[] };
export type Connection = {
  id: string;
  name: string;
  kind: string;
  status: string;
  checkedAt: string | null;
};
export type Notice = { id: string; message: string; read: boolean; createdAt: string };
export type Overview = {
  workflows: Workflow[];
  executions: Execution[];
  connections: Connection[];
  notifications: Notice[];
  records: number;
  queue: Record<string, number>;
  schedules: { key: string; next: number }[];
};
export const date = (v: string | number | null | undefined) =>
  v
    ? new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Europe/Madrid',
      }).format(new Date(v))
    : '—';
export const duration = (e: Execution) =>
  e.startedAt && e.finishedAt
    ? `${((new Date(e.finishedAt).getTime() - new Date(e.startedAt).getTime()) / 1000).toFixed(2)} s`
    : '—';
