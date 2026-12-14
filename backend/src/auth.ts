import { type Request, type Response, type NextFunction } from 'express';
import { db } from './db';
import { digest, equal } from './security';
export type Identity = {
  id: string;
  workspaceId: string;
  email: string;
  name: string;
  role: string;
  csrf: string;
};
export type AuthRequest = Request & { identity: Identity };
export const readRoles = ['Administrador', 'Editor', 'Operador', 'Consulta'];
export const editRoles = ['Administrador', 'Editor'];
export const runRoles = ['Administrador', 'Editor', 'Operador'];
export function requireRoles(req: AuthRequest, roles: string[]) {
  if (!roles.includes(req.identity.role)) {
    const err = new Error('No tienes permiso para esta operación.') as Error & { status: number };
    err.status = 403;
    throw err;
  }
}
export async function authentication(req: Request, res: Response, next: NextFunction) {
  if (req.path === '/health' || req.path === '/auth/login') return next();
  const raw = req.cookies?.nexus_session;
  if (!raw) return res.status(401).json({ message: 'Inicia sesión para continuar.' });
  const session = await db.session.findUnique({ where: { id: digest(raw) } });
  if (!session || session.expiresAt < new Date())
    return res.status(401).json({ message: 'La sesión ha caducado.' });
  const user = await db.user.findUnique({ where: { id: session.userId } });
  if (!user) return res.status(401).json({ message: 'Sesión no válida.' });
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    !equal(String(req.headers['x-csrf-token'] || ''), session.csrf)
  )
    return res.status(403).json({ message: 'Validación CSRF incorrecta. Recarga la página.' });
  (req as AuthRequest).identity = {
    id: user.id,
    workspaceId: user.workspaceId,
    email: user.email,
    name: user.name,
    role: user.role,
    csrf: session.csrf,
  };
  next();
}
