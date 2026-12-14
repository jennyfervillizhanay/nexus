import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
const access = JSON.parse(
  readFileSync((process.env.LOCAL_DIR || '.local') + '/access.json', 'utf8'),
) as { email: string; password: string };
async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(access.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(access.password);
  await page.getByRole('button', { name: 'Entrar en Nexus' }).click();
  await expect(page.getByRole('heading', { name: 'Panel', exact: true })).toBeVisible();
}
async function csrf(page: Page) {
  return page.evaluate(async () => {
    const r = await fetch('/api/auth/me');
    return (await r.json()).csrf as string;
  });
}
async function post(page: Page, url: string, body: unknown) {
  const token = await csrf(page);
  return page.request.post('/api' + url, {
    headers: { Origin: process.env.WEB_ORIGIN!, 'X-CSRF-Token': token },
    data: body,
  });
}
test('Acceso real, editor, worker, datos, historial, versiones y persistencia', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  await page.getByRole('link', { name: 'Abrir flujo de clientes' }).click();
  await expect(page.getByLabel('Nombre de la automatización')).toHaveValue(
    'Sincronización de clientes',
  );
  await page.getByRole('button', { name: 'Validar mapeo y tipos' }).click();
  await expect(page.getByText('Mapeo válido', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Probar', exact: true }).click();
  await expect(page.getByText('Con incidencias', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Ver detalles' }).click();
  await expect(page.getByRole('heading', { name: 'Recorrido de ejecución' })).toBeVisible();
  await expect(page.getByText('Clave duplicada: nif')).toBeVisible();
  const result = await page.request.get('/api/executions');
  const ex = (await result.json())[0];
  expect(ex.processed).toBe(26);
  expect(ex.inserted).toBe(19);
  expect(ex.updated).toBe(5);
  expect(ex.rejected).toBe(2);
  await page.getByRole('link', { name: 'Datos', exact: true }).click();
  await expect(page.getByText('24 registros · clave única por espacio y tabla')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Cliente sintético 01', exact: true })).toBeVisible();
  await page.goto('/automatizaciones/clientes/editor');
  await page
    .getByLabel('Nombre de la automatización')
    .fill('Sincronización de clientes · revisada');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Cambios guardados', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Nombre de la automatización')).toHaveValue(
    'Sincronización de clientes · revisada',
  );
  await page.getByRole('button', { name: 'Más acciones del flujo' }).click();
  await page.getByRole('button', { name: 'Publicar nueva versión' }).click();
  await expect(page.getByText('Versión publicada e inmutable', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Versión v2' }).click();
  await expect(page.getByRole('heading', { name: 'Versión 2' })).toBeVisible();
  expect(errors).toEqual([]);
});
test('Crear flujo, añadir pasos, configurar, guardar y navegar', async ({ page }) => {
  await login(page);
  await page.goto('/automatizaciones/nueva');
  await page.getByLabel('Nombre', { exact: true }).fill('Flujo de prueba E2E');
  await page.getByLabel('Descripción').fill('Proceso creado mediante interfaz');
  await page.getByRole('button', { name: 'Crear y abrir editor' }).click();
  await expect(page.getByLabel('Nombre de la automatización')).toHaveValue('Flujo de prueba E2E');
  await page.getByRole('button', { name: 'Notificación interna Crear un aviso en Nexus' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.reload();
  await expect(page.getByText('2 pasos · 0 conexiones')).toBeVisible();
  await page.getByRole('button', { name: 'Alternativa estructurada' }).click();
  await expect(
    page.getByRole('heading', { name: 'Secuencia y configuración del flujo' }),
  ).toBeVisible();
});
test('Seguridad: sesión, CSRF, origen, roles, aislamiento y archivos', async ({
  page,
  request,
}) => {
  const anonymous = await request.get('/api/workflows');
  expect(anonymous.status()).toBe(401);
  await page.goto('/login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill(access.email);
  await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta');
  await page.getByRole('button', { name: 'Entrar en Nexus' }).click();
  await expect(page.getByRole('alert')).toContainText('Correo o contraseña incorrectos');
  await login(page);
  const missing = await page.request.post('/api/workflows', {
    headers: { Origin: process.env.WEB_ORIGIN! },
    data: { name: 'sin csrf' },
  });
  expect(missing.status()).toBe(403);
  const wrongOrigin = await page.request.post('/api/workflows', {
    headers: { Origin: 'https://example.invalid', 'X-CSRF-Token': await csrf(page) },
    data: { name: 'mal origen' },
  });
  expect(wrongOrigin.status()).toBe(403);
  expect((await page.request.get('/api/workflows/no-existe')).status()).toBe(404);
  const badUpload = await page.request.post('/api/files', {
    headers: { Origin: process.env.WEB_ORIGIN!, 'X-CSRF-Token': await csrf(page) },
    multipart: {
      file: {
        name: 'malware.exe',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('no'),
      },
    },
  });
  expect(badUpload.status()).toBe(400);
  const secret = 'Consulta-Temporal-2026!';
  expect(
    (
      await post(page, '/users', {
        name: 'Consulta temporal',
        email: 'consulta@example.invalid',
        password: secret,
        role: 'Consulta',
      })
    ).status(),
  ).toBe(201);
  for (const role of ['Editor', 'Operador']) {
    expect(
      (
        await post(page, '/users', {
          name: role + ' temporal',
          email: role.toLowerCase() + '@example.invalid',
          password: secret,
          role,
        })
      ).status(),
    ).toBe(201);
  }
  await post(page, '/auth/logout', {});
  await page.goto('/login');
  await page.getByLabel('Correo electrónico', { exact: true }).fill('consulta@example.invalid');
  await page.getByLabel('Contraseña', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Entrar en Nexus' }).click();
  await expect(page.getByRole('heading', { name: 'Panel', exact: true })).toBeVisible();
  expect((await post(page, '/workflows', { name: 'No autorizado' })).status()).toBe(403);
  expect(
    (
      await post(page, '/workflows/clientes/run', { draft: true, idempotencyKey: 'forbidden' })
    ).status(),
  ).toBe(403);

  for (const role of ['Editor', 'Operador']) {
    await post(page, '/auth/logout', {});
    expect(
      (
        await page.request.post('/api/auth/login', {
          headers: { Origin: process.env.WEB_ORIGIN! },
          data: { email: role.toLowerCase() + '@example.invalid', password: secret },
        })
      ).ok(),
    ).toBe(true);
    const created = await post(page, '/workflows', { name: 'Permiso ' + role });
    expect(created.status()).toBe(role === 'Editor' ? 201 : 403);
    expect(
      (
        await post(page, '/users', {
          name: 'No permitido',
          email: 'no@example.invalid',
          password: secret,
          role: 'Administrador',
        })
      ).status(),
    ).toBe(403);
    const run = await post(page, '/workflows/informe/run', {
      draft: false,
      idempotencyKey: 'role-' + role,
    });
    expect(run.status()).toBe(201);
  }
});
test('Importación XLSX real y conexión comprobada', async ({ page }) => {
  await login(page);
  const response = await page.request.post('/api/files', {
    headers: { Origin: process.env.WEB_ORIGIN!, 'X-CSRF-Token': await csrf(page) },
    multipart: {
      file: {
        name: 'clientes-e2e.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: readFileSync('examples/clientes-sinteticos.xlsx'),
      },
    },
  });
  expect(response.status()).toBe(201);
  const file = await response.json();
  expect(file.rows).toHaveLength(26);
  await page.goto('/conexiones');
  await page.getByRole('button', { name: 'Probar conexión' }).first().click();
  await expect(page.getByText('Disponible', { exact: true })).toBeVisible();
});
test('Tema persistente, rutas, accesibilidad y resoluciones', async ({ page }) => {
  await login(page);
  await page.goto('/configuracion');
  await page.getByRole('button', { name: 'Apariencia', exact: true }).click();
  await page.getByRole('button', { name: 'Oscuro', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  for (const theme of ['Claro', 'Oscuro']) {
    await page.getByRole('button', { name: 'Apariencia', exact: true }).click();
    await page.getByRole('button', { name: theme, exact: true }).click();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  }
  await page.getByRole('button', { name: 'Claro', exact: true }).click();
  for (const route of [
    '/',
    '/automatizaciones',
    '/conexiones',
    '/sincronizacion',
    '/datos',
    '/historial',
    '/configuracion',
    '/perfil',
  ]) {
    await page.goto(route);
    await expect(page.locator('h1')).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  }
  for (const width of [1920, 1440, 1280, 1024, 768, 390]) {
    await page.setViewportSize({
      width,
      height: width === 390 ? 844 : width === 1920 ? 1200 : width === 1280 ? 800 : 900,
    });
    await page.goto('/automatizaciones/clientes/editor');
    await expect(page.getByLabel('Nombre de la automatización')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await page.goto('/perfil');
  await page.getByRole('button', { name: 'Menú de usuario' }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
});

test('Aislamiento real entre espacios y programación persistente', async ({ page, browser }) => {
  await login(page);
  const created = await post(page, '/workspaces', {
    name: 'Espacio aislado',
    email: 'aislado@example.invalid',
    password: 'Acceso-Aislado-Temporal-2026!',
  });
  expect(created.status()).toBe(201);
  const hold = await (
    await post(page, '/workflows', { name: 'Espera para probar aislamiento' })
  ).json();
  const starter = hold.graph.nodes[0];
  const graph = {
    nodes: [
      starter,
      {
        id: 'hold',
        type: 'step',
        position: { x: 330, y: 140 },
        data: {
          kind: 'delay',
          label: 'Espera controlada',
          config: { ...starter.data.config, delayMs: 5000 },
        },
      },
      {
        id: 'end',
        type: 'step',
        position: { x: 330, y: 260 },
        data: { kind: 'end', label: 'Fin', config: starter.data.config },
      },
    ],
    edges: [
      { id: 'one', source: starter.id, target: 'hold' },
      { id: 'two', source: 'hold', target: 'end' },
    ],
  };
  await page.request.patch('/api/workflows/' + hold.id, {
    headers: { Origin: process.env.WEB_ORIGIN!, 'X-CSRF-Token': await csrf(page) },
    data: { graph },
  });
  const running = await (
    await post(page, '/workflows/' + hold.id + '/run', {
      draft: true,
      idempotencyKey: 'isolation-counter',
    })
  ).json();
  await expect
    .poll(
      async () => (await (await page.request.get('/api/executions/' + running.id)).json()).status,
    )
    .toBe('ejecutando');
  const context = await browser.newContext({ baseURL: process.env.WEB_ORIGIN });
  try {
    const other = await context.newPage();
    await other.goto('/login');
    await other.getByLabel('Correo electrónico', { exact: true }).fill('aislado@example.invalid');
    await other.getByLabel('Contraseña', { exact: true }).fill('Acceso-Aislado-Temporal-2026!');
    await other.getByRole('button', { name: 'Entrar en Nexus' }).click();
    await expect(other.getByRole('heading', { name: 'Panel', exact: true })).toBeVisible();
    expect((await other.request.get('/api/workflows/clientes')).status()).toBe(404);
    expect(await (await other.request.get('/api/workflows')).json()).toEqual([]);
    const records = await (await other.request.get('/api/data')).json();
    expect(records.total).toBe(0);
    const ownOverview = await (await other.request.get('/api/overview')).json();
    expect(ownOverview.queue).toEqual({ wait: 0, active: 0 });
    const firstOverview = await (await page.request.get('/api/overview')).json();
    expect(firstOverview.queue.active).toBeGreaterThanOrEqual(1);
  } finally {
    await context.close();
    await post(page, '/executions/' + running.id + '/cancel', {});
  }
  const cancellation = await (
    await post(page, '/workflows/' + hold.id + '/run', {
      draft: true,
      idempotencyKey: 'cancel-immediately',
    })
  ).json();
  await expect
    .poll(
      async () =>
        (await (await page.request.get('/api/executions/' + cancellation.id)).json()).status,
    )
    .toBe('ejecutando');
  await post(page, '/executions/' + cancellation.id + '/cancel', {});
  await expect
    .poll(
      async () =>
        (await (await page.request.get('/api/executions/' + cancellation.id)).json()).status,
    )
    .toBe('cancelada');
  expect(
    (
      await post(page, '/workflows/informe/schedule', {
        mode: 'daily',
        hour: 9,
        minute: 15,
        day: 1,
        minutes: 60,
      })
    ).status(),
  ).toBe(201);
  const schedules = await (await page.request.get('/api/schedules')).json();
  expect(schedules.filter((s: { key: string }) => s.key === 'workflow-informe')).toHaveLength(1);
  expect(schedules[0].next).toBeGreaterThan(Date.now());
  const headers = { Origin: process.env.WEB_ORIGIN!, 'X-CSRF-Token': await csrf(page) };
  expect(
    (
      await page.request.patch('/api/workflows/informe', { headers, data: { status: 'pausada' } })
    ).status(),
  ).toBe(200);
  expect(await (await page.request.get('/api/schedules')).json()).toEqual([]);
  expect(
    (
      await page.request.patch('/api/workflows/informe', { headers, data: { status: 'activa' } })
    ).status(),
  ).toBe(200);
  expect(
    (await (await page.request.get('/api/schedules')).json()).filter(
      (s: { key: string }) => s.key === 'workflow-informe',
    ),
  ).toHaveLength(1);

  expect((await post(page, '/workflows/informe/schedule', { mode: 'paused' })).status()).toBe(201);
  expect(await (await page.request.get('/api/schedules')).json()).toEqual([]);
});
test('Conexión de nodos y ejecución de un flujo creado desde cero', async ({ page }) => {
  await login(page);
  await page.goto('/automatizaciones/nueva');
  await page.getByLabel('Nombre', { exact: true }).fill('Informe construido en el editor');
  await page.getByRole('button', { name: 'Crear y abrir editor' }).click();
  await page
    .getByRole('button', { name: 'Consulta PostgreSQL Consultar tablas autorizadas' })
    .click();
  await page.getByRole('button', { name: 'Exportación CSV Generar un informe CSV' }).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await page.getByRole('button', { name: 'Ajustar contenido', exact: true }).click();
  const ids = await page
    .locator('.react-flow__node')
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-id')));
  for (let i = 0; i < 2; i++) {
    const source = page.locator(`[data-id="${ids[i]}"] .react-flow__handle.source`);
    const target = page.locator(`[data-id="${ids[i + 1]}"] .react-flow__handle.target`);
    await source.dragTo(target);
    await expect(page.getByText(`3 pasos · ${i + 1} conexiones`, { exact: false })).toBeVisible();
  }
  await expect(page.getByText('3 pasos · 2 conexiones', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.reload();
  await expect(page.getByText('3 pasos · 2 conexiones', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Probar', exact: true }).click();
  await expect(page.getByText('Completada', { exact: true })).toBeVisible();
});

test('Condición, posición, zoom, deshacer y restauración de versiones', async ({ page }) => {
  await login(page);
  await page.goto('/automatizaciones/nueva');
  await page.getByLabel('Nombre', { exact: true }).fill('Condición revisada');
  await page.getByRole('button', { name: 'Crear y abrir editor' }).click();
  await page.getByRole('button', { name: /Separar registros por una regla/, exact: true }).click();
  await page.getByLabel('Campo de origen', { exact: true }).fill('cantidad');
  await page.getByRole('combobox', { name: 'Operador', exact: true }).selectOption('gt');
  await page.getByLabel('Valor', { exact: true }).fill('10');
  {
    const saved = page.waitForResponse(
      (r) => r.url().includes('/api/workflows/') && r.request().method() === 'PATCH' && r.ok(),
    );
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await saved;
  }
  await page.reload();
  const id = page.url().split('/')[4];
  const graph = (await (await page.request.get('/api/workflows/' + id)).json()).graph;
  const condition = graph.nodes.find(
    (n: { data: { kind: string } }) => n.data.kind === 'condition',
  );
  expect(condition.data.config).toMatchObject({ field: 'cantidad', operator: 'gt', value: '10' });
  await page.getByRole('button', { name: 'Ajustar contenido', exact: true }).click();
  const viewport = page.locator('.react-flow__viewport');
  const before = await viewport.getAttribute('style');
  await page.getByRole('button', { name: 'Alejar', exact: true }).click();
  await expect(viewport).not.toHaveAttribute('style', before!);
  await page.getByRole('button', { name: 'Acercar', exact: true }).click();
  const node = page.locator(`[data-id="${condition.id}"]`);
  // Los controles de React Flow animan el zoom durante 200 ms.
  await page.waitForTimeout(300);
  const box = await node.boundingBox();
  await page.mouse.move(box!.x + 100, box!.y + 25);
  await page.mouse.down();
  await page.mouse.move(box!.x + 150, box!.y + 65, { steps: 10 });
  await page.mouse.up();
  {
    const saved = page.waitForResponse(
      (r) => r.url().includes('/api/workflows/') && r.request().method() === 'PATCH' && r.ok(),
    );
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await saved;
  }
  const moved = (await (await page.request.get('/api/workflows/' + id)).json()).graph.nodes.find(
    (n: { id: string }) => n.id === condition.id,
  );
  expect(moved.position).not.toEqual(condition.position);
  await page.getByRole('button', { name: 'Organizar verticalmente' }).click();
  await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await page.getByRole('button', { name: 'Rehacer', exact: true }).click();
  // La restauración sólo afecta al borrador del espacio temporal de pruebas.
  const restored = await post(page, '/workflows/clientes/restore/1', {});
  expect(restored.status()).toBe(201);
  expect((await (await page.request.get('/api/workflows/clientes')).json()).activeVersion).toBe(2);
});
test('Tema sistema sigue el dispositivo y persiste tras recargar', async ({ page }) => {
  await login(page);
  await page.goto('/configuracion');
  await page.getByRole('button', { name: 'Apariencia', exact: true }).click();
  const persisted = page.waitForResponse(
    (r) => r.url().endsWith('/api/profile') && r.request().method() === 'PATCH' && r.ok(),
  );
  await page.getByRole('button', { name: 'Sistema', exact: true }).click();
  await persisted;
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect((await (await page.request.get('/api/auth/me')).json()).preferences.theme).toBe('system');
});
