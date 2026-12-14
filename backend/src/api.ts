import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Req,
  Res,
  Body,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { type Response } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { openapi } from './openapi';
import { db, json } from './db';
import { digest, token, encrypt, decrypt } from './security';
import { type AuthRequest, requireRoles, editRoles, runRoles } from './auth';
import { queue } from './queue';
import { parseFile } from './files';
import {
  graphSchema,
  numeric,
  isISODate,
  validateGraph,
  configSchema,
  mainGraph,
  toCSV,
  type Row,
} from '../../packages/shared/src/graph';
const text = z.string().trim().min(1).max(100);
const attempts = new Map<string, { count: number; until: number }>();
const audit = (r: AuthRequest, action: string, target: string) =>
  db.audit.create({
    data: { workspaceId: r.identity.workspaceId, actor: r.identity.email, action, target },
  });
async function workflow(r: AuthRequest, id: string) {
  const w = await db.workflow.findFirst({ where: { id, workspaceId: r.identity.workspaceId } });
  if (!w) throw new NotFoundException('Automatización no encontrada.');
  return w;
}
async function execution(r: AuthRequest, id: string) {
  const ex = await db.execution.findFirst({ where: { id, workspaceId: r.identity.workspaceId } });
  if (!ex) throw new NotFoundException('Ejecución no encontrada.');
  return ex;
}
@Controller()
export class ApiController {
  @Get('health') async health() {
    await db.$queryRaw`SELECT 1`;
    await queue.getJobCounts();
    return { status: 'ok' };
  }
  @Post('auth/login') async login(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    const input = z
      .object({ email: z.email().max(254), password: z.string().min(1).max(200) })
      .parse(body);
    const key = req.ip || 'local';
    const now = Date.now();
    if (attempts.size > 1000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    let limit = attempts.get(key);
    if (!limit || limit.until < now) {
      limit = { count: 0, until: now + 600000 };
      attempts.set(key, limit);
    }
    if (limit.count >= 10)
      throw new ForbiddenException('Demasiados intentos. Espera diez minutos.');
    limit.count++;
    const user = await db.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user || !(await argon2.verify(user.password, input.password)))
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    attempts.delete(key);
    const raw = token(),
      csrf = token();
    await db.session.create({
      data: { id: digest(raw), userId: user.id, csrf, expiresAt: new Date(now + 8 * 3600000) },
    });
    res.cookie('nexus_session', raw, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.COOKIE_SECURE === 'true',
      maxAge: 8 * 3600000,
      path: '/api',
    });
    await db.audit.create({
      data: {
        workspaceId: user.workspaceId,
        actor: user.email,
        action: 'Inicio de sesión',
        target: user.id,
      },
    });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      csrf,
      preferences: user.preferences,
    };
  }
  @Get('auth/me') async me(@Req() r: AuthRequest) {
    const user = await db.user.findUniqueOrThrow({ where: { id: r.identity.id } });
    return { ...r.identity, preferences: user.preferences };
  }
  @Post('auth/logout') async logout(
    @Req() r: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await db.session.deleteMany({ where: { id: digest(r.cookies.nexus_session) } });
    res.clearCookie('nexus_session', { path: '/api' });
    await audit(r, 'Cierre de sesión', r.identity.id);
    return { ok: true };
  }
  @Patch('profile') async profile(@Req() r: AuthRequest, @Body() body: unknown) {
    const input = z
      .object({
        name: text.optional(),
        email: z.email().max(254).optional(),
        preferences: z
          .object({
            theme: z.enum(['light', 'dark', 'system']).optional(),
            timezone: z.literal('Europe/Madrid').optional(),
            notifications: z.boolean().optional(),
            compact: z.boolean().optional(),
          })
          .optional(),
        currentPassword: z.string().max(200).optional(),
        newPassword: z.string().min(14).max(100).optional(),
      })
      .parse(body);
    const u = await db.user.findUniqueOrThrow({ where: { id: r.identity.id } });
    let password: string | undefined;
    if (input.newPassword) {
      if (!input.currentPassword || !(await argon2.verify(u.password, input.currentPassword)))
        throw new BadRequestException('La contraseña actual no es correcta.');
      password = await argon2.hash(input.newPassword, { type: argon2.argon2id });
    }
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: u.id },
        data: {
          name: input.name,
          email: input.email?.toLowerCase(),
          preferences: input.preferences
            ? json({ ...(u.preferences as object), ...input.preferences })
            : undefined,
          password,
        },
      });
      if (password)
        await tx.session.deleteMany({
          where: { userId: u.id, id: { not: digest(r.cookies.nexus_session) } },
        });
    });
    await audit(r, 'Actualización de perfil', u.id);
    return { ok: true };
  }
  @Get('overview') async overview(@Req() r: AuthRequest) {
    const where = { workspaceId: r.identity.workspaceId };
    const [workflows, executions, connections, notifications, records, waiting, running] =
      await Promise.all([
        db.workflow.findMany({ where, orderBy: { updatedAt: 'desc' } }),
        db.execution.findMany({ where, orderBy: { createdAt: 'desc' }, take: 500 }),
        db.connection.findMany({ where }),
        db.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 20 }),
        db.dataRecord.count({ where }),
        db.execution.count({ where: { ...where, status: 'pendiente' } }),
        db.execution.count({ where: { ...where, status: 'ejecutando' } }),
      ]);
    return {
      workflows,
      executions,
      connections: connections.map(({ config: _c, ...c }) => c),
      notifications,
      records,
      queue: { wait: waiting, active: running },
      schedules: await this.schedules(r),
    };
  }
  @Get('workflows') async workflows(@Req() r: AuthRequest) {
    const list = await db.workflow.findMany({
      where: { workspaceId: r.identity.workspaceId },
      orderBy: { updatedAt: 'desc' },
    });
    return Promise.all(
      list.map(async (w) => ({
        ...w,
        lastExecution: await db.execution.findFirst({
          where: { workflowId: w.id },
          orderBy: { createdAt: 'desc' },
        }),
      })),
    );
  }
  @Post('workflows') async create(@Req() r: AuthRequest, @Body() body: unknown) {
    requireRoles(r, editRoles);
    const input = z
      .object({
        name: text,
        description: z.string().max(500).default(''),
        duplicateId: z.string().optional(),
      })
      .parse(body);
    const src = input.duplicateId ? await workflow(r, input.duplicateId) : null;
    const g = src?.graph || {
      nodes: [
        {
          id: 'start',
          type: 'step',
          position: { x: 330, y: 20 },
          data: { kind: 'manual', label: 'Inicio manual', config: configSchema.parse({}) },
        },
      ],
      edges: [],
    };
    const w = await db.workflow.create({
      data: {
        workspaceId: r.identity.workspaceId,
        name: input.name,
        description: input.description,
        graph: json(g),
        owner: r.identity.name,
      },
    });
    await audit(r, 'Creación de automatización', w.id);
    return w;
  }
  @Get('workflows/:id') getWorkflow(@Req() r: AuthRequest, @Param('id') id: string) {
    return workflow(r, id);
  }
  @Patch('workflows/:id') async save(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    requireRoles(r, editRoles);
    const current = await workflow(r, id);
    const input = z
      .object({
        name: text.optional(),
        description: z.string().max(500).optional(),
        graph: graphSchema.optional(),
        status: z.enum(['borrador', 'activa', 'pausada', 'archivada']).optional(),
        updatedAt: z.string().optional(),
      })
      .parse(body);
    if (input.updatedAt && current.updatedAt.toISOString() !== input.updatedAt)
      throw new ConflictException('Otra edición ha cambiado este flujo. Recarga antes de guardar.');
    if (input.status === 'activa' && !current.activeVersion)
      throw new BadRequestException('Publica una versión antes de activar.');
    if (input.status === 'borrador' && current.activeVersion)
      throw new BadRequestException('Una automatización publicada debe pausarse.');
    const { updatedAt: _u, graph, ...rest } = input;
    let w = await db.workflow.update({
      where: { id },
      data: { ...rest, graph: graph ? json(graph) : undefined },
    });
    if (input.status === 'archivada' || input.status === 'pausada')
      await queue.removeJobScheduler(`workflow-${id}`);
    const storedSchedule = current.schedule as { mode?: string };
    if (input.status === 'activa' && storedSchedule.mode && storedSchedule.mode !== 'paused') {
      await this.schedule(r, id, current.schedule);
      w = await db.workflow.findUniqueOrThrow({ where: { id } });
    }
    await audit(r, 'Modificación de automatización', id);
    return w;
  }
  @Post('workflows/:id/validate') async validate(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await workflow(r, id);
    const graph = graphSchema.parse(body);
    return { errors: validateGraph(graph) };
  }
  @Post('workflows/:id/publish') async publish(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    requireRoles(r, editRoles);
    const w = await workflow(r, id);
    const input = z.object({ description: z.string().min(1).max(300) }).parse(body);
    const graph = graphSchema.parse(w.graph);
    const errors = validateGraph(graph);
    if (errors.length) throw new BadRequestException(errors.join(' '));
    const version = await db.$transaction(
      async (tx) => {
        const current = await tx.workflow.findUniqueOrThrow({ where: { id } });
        const n = current.activeVersion + 1;
        const v = await tx.version.create({
          data: {
            workflowId: id,
            number: n,
            graph: json(graph),
            author: r.identity.name,
            description: input.description,
          },
        });
        await tx.workflow.update({
          where: { id },
          data: { activeVersion: n, status: current.status === 'activa' ? 'activa' : 'publicada' },
        });
        return v;
      },
      { isolationLevel: 'Serializable' },
    );
    await audit(r, 'Publicación de versión', `${id}:v${version.number}`);
    return version;
  }
  @Get('workflows/:id/versions') async versions(@Req() r: AuthRequest, @Param('id') id: string) {
    await workflow(r, id);
    return db.version.findMany({ where: { workflowId: id }, orderBy: { number: 'desc' } });
  }
  @Post('workflows/:id/restore/:number') async restore(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Param('number') number: string,
  ) {
    requireRoles(r, editRoles);
    await workflow(r, id);
    const version = await db.version.findUnique({
      where: {
        workflowId_number: {
          workflowId: id,
          number: z.coerce.number().int().positive().parse(number),
        },
      },
    });
    if (!version) throw new NotFoundException();
    await db.workflow.update({ where: { id }, data: { graph: json(version.graph) } });
    await audit(r, 'Restauración como borrador', `${id}:v${number}`);
    return { ok: true };
  }
  @Post('workflows/:id/run') async run(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    requireRoles(r, runRoles);
    const w = await workflow(r, id);
    const input = z
      .object({ draft: z.boolean().default(false), idempotencyKey: z.string().min(1).max(100) })
      .parse(body);
    if (w.status === 'archivada') throw new BadRequestException('Automatización archivada.');
    const v = !input.draft
      ? await db.version.findUnique({
          where: { workflowId_number: { workflowId: id, number: w.activeVersion } },
        })
      : null;
    if (!input.draft && !v)
      throw new BadRequestException('Publica el flujo o usa Probar borrador.');
    const graph = graphSchema.parse(input.draft ? w.graph : v!.graph),
      errors = validateGraph(graph);
    if (errors.length) throw new BadRequestException(errors.join(' '));
    const jobKey = `manual:${r.identity.workspaceId}:${input.idempotencyKey}`;
    let ex = await db.execution.findUnique({ where: { jobKey } });
    if (ex && ex.workflowId !== id)
      throw new ConflictException('Identificador reutilizado en otro flujo.');
    if (!ex) {
      ex = await db.execution.create({
        data: {
          workspaceId: r.identity.workspaceId,
          workflowId: id,
          name: w.name,
          version: input.draft ? 0 : w.activeVersion,
          graph: json(graph),
          trigger: input.draft ? 'prueba de borrador' : 'manual',
          actor: r.identity.name,
          jobKey,
        },
      });
      await audit(r, 'Ejecución solicitada', ex.id);
    }
    await queue.add('execute', { executionId: ex.id }, { jobId: ex.id });
    return ex;
  }
  @Post('workflows/:id/schedule') async schedule(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    requireRoles(r, editRoles);
    const w = await workflow(r, id);
    const input = z
      .object({
        mode: z.enum(['paused', 'interval', 'daily', 'weekly']),
        minutes: z.number().int().min(1).max(10080).default(60),
        hour: z.number().int().min(0).max(23).default(9),
        minute: z.number().int().min(0).max(59).default(0),
        day: z.number().int().min(0).max(6).default(1),
      })
      .parse(body);
    if (input.mode !== 'paused' && !w.activeVersion)
      throw new BadRequestException('Publica una versión antes de programar.');
    await queue.removeJobScheduler(`workflow-${id}`);
    if (input.mode !== 'paused') {
      await queue.upsertJobScheduler(
        `workflow-${id}`,
        input.mode === 'interval'
          ? { every: input.minutes * 60000 }
          : {
              pattern: `${input.minute} ${input.hour} * * ${input.mode === 'weekly' ? input.day : '*'}`,
              tz: 'Europe/Madrid',
            },
        {
          name: 'scheduled',
          data: { workflowId: id },
          opts: { attempts: 3, backoff: { type: 'exponential', delay: 1000 } },
        },
      );
    }
    await db.workflow.update({
      where: { id },
      data: {
        schedule: json({ ...input, timezone: 'Europe/Madrid' }),
        status: input.mode === 'paused' ? 'pausada' : 'activa',
      },
    });
    await audit(r, 'Programación modificada', id);
    return { ok: true };
  }
  @Get('schedules') async schedules(@Req() r: AuthRequest) {
    const ids = new Set(
      (
        await db.workflow.findMany({
          where: { workspaceId: r.identity.workspaceId },
          select: { id: true },
        })
      ).map((w) => `workflow-${w.id}`),
    );
    return (await queue.getJobSchedulers()).filter((s) => ids.has(s.key));
  }
  @Get('executions') executions(@Req() r: AuthRequest) {
    return db.execution.findMany({
      where: { workspaceId: r.identity.workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
  }
  @Get('executions/:id') async execution(@Req() r: AuthRequest, @Param('id') id: string) {
    return {
      ...(await execution(r, id)),
      logs: await db.nodeLog.findMany({
        where: { executionId: id },
        orderBy: { createdAt: 'asc' },
      }),
    };
  }
  @Post('executions/:id/cancel') async cancel(@Req() r: AuthRequest, @Param('id') id: string) {
    requireRoles(r, runRoles);
    const ex = await execution(r, id);
    if (!['pendiente', 'ejecutando'].includes(ex.status))
      throw new BadRequestException('La ejecución ya ha terminado.');
    await db.execution.update({ where: { id }, data: { cancelRequested: true } });
    await audit(r, 'Cancelación solicitada', id);
    return { ok: true };
  }
  @Get('executions/:id/export') async exportExecution(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const ex = await execution(r, id);
    res.setHeader('Content-Disposition', 'attachment; filename="nexus-resultados.csv"');
    res.type('text/csv').send(toCSV(ex.result as Row[]));
  }
  @Get('files') files(@Req() r: AuthRequest) {
    return db.sourceFile.findMany({
      where: { workspaceId: r.identity.workspaceId },
      select: { id: true, name: true, columns: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Get('files/:id') async file(@Req() r: AuthRequest, @Param('id') id: string) {
    const f = await db.sourceFile.findFirst({ where: { id, workspaceId: r.identity.workspaceId } });
    if (!f) throw new NotFoundException();
    const { content: _content, ...safe } = f;
    return { ...safe, rows: (f.rows as Row[]).slice(0, 100) };
  }
  @Post('files')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async upload(@Req() r: AuthRequest, @UploadedFile() f: { originalname: string; buffer: Buffer }) {
    requireRoles(r, editRoles);
    if (!f) throw new BadRequestException('Selecciona un archivo.');
    let rows: Row[];
    try {
      rows = await parseFile(f.originalname, f.buffer);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const name = f.originalname.split(/[\\/]/).pop()!.slice(0, 150);
    const file = await db.sourceFile.create({
      data: {
        workspaceId: r.identity.workspaceId,
        name,
        content: new Uint8Array(f.buffer),
        columns: Object.keys(rows[0]),
        rows: json(rows),
      },
    });
    await audit(r, 'Importación de archivo', file.id);
    const { content: _content, ...safe } = file;
    return safe;
  }
  @Get('connections') async connections(@Req() r: AuthRequest) {
    return (await db.connection.findMany({ where: { workspaceId: r.identity.workspaceId } })).map(
      ({ config: _c, ...c }) => c,
    );
  }
  @Post('connections') async connection(@Req() r: AuthRequest, @Body() body: unknown) {
    requireRoles(r, editRoles);
    const input = z
      .object({ name: text, kind: z.enum(['postgresql', 'excel', 'csv', 'internal']) })
      .parse(body);
    const c = await db.connection.create({
      data: {
        workspaceId: r.identity.workspaceId,
        ...input,
        config: encrypt({ adapter: 'local', workspace: r.identity.workspaceId }),
      },
    });
    await audit(r, 'Creación de conexión', c.id);
    return { id: c.id };
  }
  @Post('connections/:id/test') async testConnection(
    @Req() r: AuthRequest,
    @Param('id') id: string,
  ) {
    requireRoles(r, runRoles);
    const c = await db.connection.findFirst({ where: { id, workspaceId: r.identity.workspaceId } });
    if (!c) throw new NotFoundException();
    const config = decrypt(c.config);
    if (config.workspace !== r.identity.workspaceId) throw new ForbiddenException();
    if (c.kind === 'postgresql') await db.$queryRaw`SELECT 1`;
    else if (c.kind === 'internal')
      await db.notification.count({ where: { workspaceId: r.identity.workspaceId } });
    else await db.sourceFile.count({ where: { workspaceId: r.identity.workspaceId } });
    await db.connection.update({
      where: { id },
      data: { status: 'disponible', checkedAt: new Date() },
    });
    await audit(r, 'Prueba de conexión', id);
    return {
      ok: true,
      message: 'Adaptador local disponible. No se ha contactado con servicios externos.',
    };
  }
  @Get('data') async data(@Req() r: AuthRequest, @Query() query: Record<string, string>) {
    const q = z
      .object({
        table: z.enum(['clientes', 'inventario']).default('clientes'),
        search: z.string().max(100).default(''),
        page: z.coerce.number().int().min(1).max(1000).default(1),
        sort: z.enum(['key', 'updatedAt']).default('key'),
        direction: z.enum(['asc', 'desc']).default('asc'),
      })
      .parse(query);
    const where = {
      workspaceId: r.identity.workspaceId,
      table: q.table,
      ...(q.search
        ? {
            OR: [
              { key: { contains: q.search, mode: 'insensitive' as const } },
              { data: { path: ['nombre'], string_contains: q.search } },
            ],
          }
        : {}),
    };
    const [records, total] = await Promise.all([
      db.dataRecord.findMany({
        where,
        skip: (q.page - 1) * 25,
        take: 25,
        orderBy: { [q.sort]: q.direction },
      }),
      db.dataRecord.count({ where }),
    ]);
    return {
      records,
      total,
      page: q.page,
      columns:
        q.table === 'clientes'
          ? ['nif', 'nombre', 'apellidos', 'email', 'telefono', 'fecha_alta']
          : ['sku', 'nombre', 'cantidad', 'precio', 'modificado'],
    };
  }
  @Get('data/export') async exportData(
    @Req() r: AuthRequest,
    @Query('table') table: string,
    @Res() res: Response,
  ) {
    const t = z.enum(['clientes', 'inventario']).parse(table);
    const rows = await db.dataRecord.findMany({
      where: { workspaceId: r.identity.workspaceId, table: t },
      take: 5000,
      orderBy: { key: 'asc' },
    });
    res.setHeader('Content-Disposition', `attachment; filename="nexus-${t}.csv"`);
    res.type('text/csv').send(toCSV(rows.map((r) => r.data as Row)));
  }
  @Get('notifications') notifications(@Req() r: AuthRequest) {
    return db.notification.findMany({
      where: { workspaceId: r.identity.workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
  @Post('notifications/read') async readNotifications(@Req() r: AuthRequest) {
    await db.notification.updateMany({
      where: { workspaceId: r.identity.workspaceId },
      data: { read: true },
    });
    return { ok: true };
  }
  @Get('audit') audit(@Req() r: AuthRequest) {
    requireRoles(r, ['Administrador']);
    return db.audit.findMany({
      where: { workspaceId: r.identity.workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  @Get('users') async users(@Req() r: AuthRequest) {
    requireRoles(r, ['Administrador']);
    return db.user.findMany({
      where: { workspaceId: r.identity.workspaceId },
      select: { id: true, name: true, email: true, role: true },
    });
  }
  @Post('users') async createUser(@Req() r: AuthRequest, @Body() body: unknown) {
    requireRoles(r, ['Administrador']);
    const input = z
      .object({
        name: text,
        email: z.email(),
        password: z.string().min(14).max(100),
        role: z.enum(['Administrador', 'Editor', 'Operador', 'Consulta']),
      })
      .parse(body);
    const user = await db.user.create({
      data: {
        ...input,
        workspaceId: r.identity.workspaceId,
        email: input.email.toLowerCase(),
        password: await argon2.hash(input.password, { type: argon2.argon2id }),
      },
    });
    await audit(r, 'Usuario creado', user.id);
    return { id: user.id };
  }
  @Patch('users/:id') async role(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    requireRoles(r, ['Administrador']);
    if (id === r.identity.id) throw new BadRequestException('No puedes cambiar tu propio rol.');
    const input = z
      .object({ role: z.enum(['Administrador', 'Editor', 'Operador', 'Consulta']) })
      .parse(body);
    const u = await db.user.findFirst({ where: { id, workspaceId: r.identity.workspaceId } });
    if (!u) throw new NotFoundException();
    await db.user.update({ where: { id }, data: input });
    await db.session.deleteMany({ where: { userId: id } });
    await audit(r, 'Permisos modificados', id);
    return { ok: true };
  }
  @Get('workspace') async workspace(@Req() r: AuthRequest) {
    return db.workspace.findUniqueOrThrow({ where: { id: r.identity.workspaceId } });
  }
  @Patch('workspace') async renameWorkspace(@Req() r: AuthRequest, @Body() body: unknown) {
    requireRoles(r, ['Administrador']);
    const { name } = z.object({ name: text }).parse(body);
    await db.workspace.update({ where: { id: r.identity.workspaceId }, data: { name } });
    await audit(r, 'Espacio renombrado', r.identity.workspaceId);
    return { ok: true };
  }
  @Post('mapping/validate') async validateMapping(@Req() r: AuthRequest, @Body() body: unknown) {
    const { sourceId, config: c } = z
      .object({ sourceId: z.string(), config: configSchema })
      .parse(body);
    const file = await db.sourceFile.findFirst({
      where: { id: sourceId, workspaceId: r.identity.workspaceId },
    });
    if (!file) throw new NotFoundException('Archivo no encontrado.');
    const errors: string[] = [];
    const columns = file.columns as string[];
    const allowed =
      c.table === 'clientes'
        ? ['nif', 'nombre', 'apellidos', 'email', 'telefono', 'fecha_alta']
        : ['sku', 'nombre', 'cantidad', 'precio', 'modificado'];
    if (!Object.keys(c.mapping).length)
      errors.push('Añade correspondencias entre origen y destino.');
    if (!Object.values(c.mapping).includes(c.key))
      errors.push('El mapeo debe incluir la clave de coincidencia.');
    if (new Set(Object.values(c.mapping)).size !== Object.values(c.mapping).length)
      errors.push('No puedes asignar varias columnas al mismo destino.');
    for (const [from, to] of Object.entries(c.mapping)) {
      if (!columns.includes(from)) errors.push(`La columna ${from} no existe en el origen.`);
      if (!allowed.includes(to)) errors.push(`La columna ${to} no está autorizada en el destino.`);
      if (
        ['cantidad', 'precio'].includes(to) &&
        (file.rows as Row[]).some((row) => {
          try {
            numeric(row[from]);
            return false;
          } catch {
            return true;
          }
        })
      )
        errors.push(`Tipo numérico incompatible en ${from}.`);
      if (
        to === 'fecha_alta' &&
        (file.rows as Row[]).some((row) => row[from] && !isISODate(row[from]))
      )
        errors.push(`Formato de fecha incompatible en ${from}.`);
    }
    return { errors: [...new Set(errors)], records: (file.rows as Row[]).length };
  }
  @Get('openapi.json') spec() {
    const methods = ['get', 'post', 'put', 'delete', 'patch', 'all', 'options', 'head'];
    const routes = Object.getOwnPropertyNames(ApiController.prototype).flatMap((name) => {
      const method = Object.getOwnPropertyDescriptor(ApiController.prototype, name)?.value;
      if (typeof method !== 'function') return [];
      const path = Reflect.getMetadata(PATH_METADATA, method) as string | undefined;
      const type = Reflect.getMetadata(METHOD_METADATA, method) as number | undefined;
      return path !== undefined && type !== undefined
        ? [{ name, path, method: methods[type] }]
        : [];
    });
    return openapi(routes);
  }
  @Post('workspaces') async createWorkspace(@Req() r: AuthRequest, @Body() body: unknown) {
    requireRoles(r, ['Administrador']);
    const input = z
      .object({ name: text, email: z.email(), password: z.string().min(14).max(100) })
      .parse(body);
    const password = await argon2.hash(input.password, { type: argon2.argon2id });
    const workspace = await db.$transaction(async (tx) => {
      const w = await tx.workspace.create({ data: { name: input.name } });
      await tx.user.create({
        data: {
          workspaceId: w.id,
          name: 'Administración local',
          email: input.email.toLowerCase(),
          password,
          role: 'Administrador',
        },
      });
      return w;
    });
    await audit(r, 'Espacio independiente creado', workspace.id);
    return workspace;
  }
  @Get('demo-graph') async demo(@Req() r: AuthRequest) {
    const f = await db.sourceFile.findFirst({
      where: { workspaceId: r.identity.workspaceId },
      orderBy: { createdAt: 'asc' },
    });
    return mainGraph(f?.id || '');
  }
}
