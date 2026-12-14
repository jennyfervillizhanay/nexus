import { z } from 'zod';
import { graphSchema, configSchema } from '../../packages/shared/src/graph';
type Operation = {
  operationId: string;
  summary: string;
  security: object[];
  parameters: object[];
  requestBody?: object;
  responses: Record<string, object>;
};
export function openapi(routes: { path: string; method: string; name: string }[]) {
  const inputs: Record<string, object> = {
    login: z.toJSONSchema(z.object({ email: z.email(), password: z.string() })),
    create: z.toJSONSchema(
      z.object({
        name: z.string(),
        description: z.string().optional(),
        duplicateId: z.string().optional(),
      }),
    ),
    save: z.toJSONSchema(
      z.object({
        name: z.string().optional(),
        description: z.string().optional(),
        graph: graphSchema.optional(),
        status: z.enum(['borrador', 'activa', 'pausada', 'archivada']).optional(),
        updatedAt: z.string().optional(),
      }),
    ),
    publish: z.toJSONSchema(z.object({ description: z.string() })),
    run: z.toJSONSchema(z.object({ draft: z.boolean(), idempotencyKey: z.string() })),
    validate: z.toJSONSchema(graphSchema),
    validateMapping: z.toJSONSchema(z.object({ sourceId: z.string(), config: configSchema })),
    schedule: z.toJSONSchema(
      z.object({
        mode: z.enum(['paused', 'interval', 'daily', 'weekly']),
        minutes: z.number().optional(),
        hour: z.number().optional(),
        minute: z.number().optional(),
        day: z.number().optional(),
      }),
    ),
    connection: z.toJSONSchema(
      z.object({ name: z.string(), kind: z.enum(['postgresql', 'csv', 'excel', 'internal']) }),
    ),
    role: z.toJSONSchema(
      z.object({ role: z.enum(['Administrador', 'Editor', 'Operador', 'Consulta']) }),
    ),
    renameWorkspace: z.toJSONSchema(z.object({ name: z.string() })),
    createUser: z.toJSONSchema(
      z.object({
        name: z.string(),
        email: z.email(),
        password: z.string().min(14),
        role: z.enum(['Administrador', 'Editor', 'Operador', 'Consulta']),
      }),
    ),
    createWorkspace: z.toJSONSchema(
      z.object({ name: z.string(), email: z.email(), password: z.string().min(14) }),
    ),
    profile: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        email: { type: 'string', format: 'email' },
        currentPassword: { type: 'string' },
        newPassword: { type: 'string', minLength: 14 },
        preferences: {
          type: 'object',
          properties: {
            theme: { enum: ['light', 'dark', 'system'] },
            timezone: { const: 'Europe/Madrid' },
            notifications: { type: 'boolean' },
            compact: { type: 'boolean' },
          },
        },
      },
    },
  };
  const paths: Record<string, Record<string, Operation>> = {};
  for (const route of routes) {
    const path = '/api/' + route.path.replace(/:([^/]+)/g, '{$1}');
    const mutates = ['post', 'patch', 'delete'].includes(route.method);
    const parameters: object[] = [...route.path.matchAll(/:([^/]+)/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
    if (mutates) {
      parameters.push({
        name: 'Origin',
        in: 'header',
        required: true,
        schema: { type: 'string' },
        description: 'Origen exacto de la interfaz configurado en WEB_ORIGIN.',
      });
      if (route.name !== 'login')
        parameters.push({
          name: 'X-CSRF-Token',
          in: 'header',
          required: true,
          schema: { type: 'string' },
          description: 'Token devuelto por /api/auth/me.',
        });
    }
    const operation: Operation = {
      operationId: route.name,
      summary: route.name,
      security: ['login', 'health'].includes(route.name) ? [] : [{ sessionCookie: [] }],
      parameters,
      responses: {
        '200': { description: 'Operación completada. Los POST devuelven 201 por defecto.' },
        '400': { description: 'Validación incorrecta.' },
        '401': { description: 'Sesión ausente o caducada.' },
        '403': { description: 'Permisos, origen o CSRF incorrectos.' },
        '404': { description: 'Recurso no disponible en el espacio de trabajo.' },
        '409': { description: 'Conflicto de edición o clave duplicada.' },
      },
    };
    if (route.method === 'post')
      operation.responses['201'] = { description: 'Recurso creado u operación procesada.' };
    if (mutates)
      operation.requestBody = {
        required: !!inputs[route.name],
        content:
          route.name === 'upload'
            ? {
                'multipart/form-data': {
                  schema: {
                    type: 'object',
                    properties: { file: { type: 'string', format: 'binary' } },
                    required: ['file'],
                  },
                },
              }
            : { 'application/json': { schema: inputs[route.name] || { type: 'object' } } },
      };
    if (route.name === 'data')
      operation.parameters.push(
        ...['table', 'search', 'page', 'sort', 'direction'].map((name) => ({
          name,
          in: 'query',
          schema: { type: 'string' },
        })),
      );
    paths[path] ??= {};
    paths[path][route.method] = operation;
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'Nexus API local',
      version: '1.0.0',
      description:
        'Sesiones HttpOnly, CSRF, permisos e aislamiento por espacio. Listados limitados a 500 ejecuciones y exportaciones a 5000 filas.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: { sessionCookie: { type: 'apiKey', in: 'cookie', name: 'nexus_session' } },
    },
    paths,
  };
}
