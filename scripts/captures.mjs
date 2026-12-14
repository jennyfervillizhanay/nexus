import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const base = process.env.WEB_ORIGIN || 'http://127.0.0.1:5195';
if (process.env.NEXUS_TEST_MODE !== 'true' || !process.env.LOCAL_DIR) {
  throw new Error('Las capturas requieren un entorno aislado.');
}
const access = JSON.parse(readFileSync(process.env.LOCAL_DIR + '/access.json', 'utf8'));
const output = process.env.NEXUS_CAPTURE_DIR || '.local/captures-final';
mkdirSync(output + '/examples', { recursive: true });

const browser = await chromium.launch();
const report = { captures: [], violations: [], errors: [], overflow: [] };
let originalTheme = 'system';
try {
  for (const [size, viewport] of [
    ['desktop', { width: 1920, height: 1200 }],
    ['mobile', { width: 390, height: 844 }],
  ]) {
    for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({
        baseURL: base,
        viewport,
        colorScheme: theme,
      });
      const page = await context.newPage();
      page.on('pageerror', (e) => report.errors.push({ size, theme, message: e.message }));
      await page.addInitScript((t) => localStorage.setItem('nexus-theme', t), theme);
      await page.goto('/login');
      await page.getByRole('heading', { name: 'Iniciar sesión' }).waitFor();
      await page.screenshot({ path: `${output}/${size}-${theme}-login.png` });
      report.captures.push(`${size}-${theme}-login.png`);
      const loginScan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      if (loginScan.violations.length)
        report.violations.push({ size, theme, name: 'login', violations: loginScan.violations });
      await page.getByLabel('Correo electrónico', { exact: true }).fill(access.email);
      await page.getByLabel('Contraseña', { exact: true }).fill(access.password);
      await page.getByRole('button', { name: 'Entrar en Nexus' }).click();
      await page.getByRole('heading', { name: 'Panel', exact: true }).waitFor();
      const me = await (await page.request.get('/api/auth/me')).json();
      if (size === 'desktop' && theme === 'light') originalTheme = me.preferences.theme || 'system';
      const headers = { Origin: base, 'X-CSRF-Token': me.csrf };
      await page.request.patch('/api/profile', { headers, data: { preferences: { theme } } });
      const post = (path, data = {}) => page.request.post('/api' + path, { headers, data });
      let executions = await (await page.request.get('/api/executions')).json();
      if (!executions.some((e) => e.workflowId === 'clientes')) {
        const r = await post('/workflows/clientes/run', {
          draft: false,
          idempotencyKey: 'review-' + Date.now(),
        });
        if (!r.ok()) throw new Error('No se puede ejecutar la demostración');
        const ex = await r.json();
        for (let i = 0; i < 100; i++) {
          const result = await (await page.request.get('/api/executions/' + ex.id)).json();
          if (!['pendiente', 'ejecutando'].includes(result.status)) {
            if (!['completada', 'incidencias'].includes(result.status))
              throw new Error('La demostración ha fallado');
            writeFileSync(
              output + '/examples/resumen-ejecucion.json',
              JSON.stringify(result, null, 2),
            );
            break;
          }
          await new Promise((r) => setTimeout(r, 200));
        }
        executions = await (await page.request.get('/api/executions')).json();
        const csv = await page.request.get('/api/executions/' + ex.id + '/export');
        writeFileSync(output + '/examples/informe-sincronizacion.csv', await csv.text());
      }
      for (const c of await (await page.request.get('/api/connections')).json())
        await post('/connections/' + c.id + '/test');
      if (size === 'desktop' && theme === 'light') {
        const spec = await (await page.request.get('/api/openapi.json')).json();
        writeFileSync(output + '/openapi.json', JSON.stringify(spec, null, 2));
      }
      const ex = executions.find((e) => e.workflowId === 'clientes');
      const routes = [
        ['inicio', '/'],
        ['automatizaciones', '/automatizaciones'],
        ['editor', '/automatizaciones/clientes/editor'],
        ['conexiones', '/conexiones'],
        ['sincronizacion', '/sincronizacion'],
        ['datos', '/datos'],
        ['historial', '/historial'],
        ['detalle-ejecucion', '/historial/' + ex.id],
        ['versiones', '/automatizaciones/clientes/versiones'],
        ['configuracion', '/configuracion'],
        ['perfil', '/perfil'],
      ];
      for (const [name, url] of routes) {
        await page.goto(url);
        await page.locator(name === 'editor' ? '.react-flow' : 'h1').waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(200);
        if (name === 'editor' && size === 'desktop') {
          await page.getByRole('button', { name: 'Validar mapeo y tipos' }).click();
          await page.getByText('Mapeo válido', { exact: true }).waitFor();
        }
        const file = `${size}-${theme}-${name}.png`;
        await page.screenshot({ path: output + '/' + file });
        report.captures.push(file);
        if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
          report.overflow.push({ size, theme, name });
        {
          const result = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze();
          if (result.violations.length)
            report.violations.push({ size, theme, name, violations: result.violations });
        }
        if (name === 'editor') {
          if (size === 'mobile')
            await page.getByRole('button', { name: 'Contraer o ampliar inspector' }).click();
          await page.getByRole('button', { name: 'Validar mapeo y tipos' }).click();
          await page.getByText('Mapeo válido', { exact: true }).waitFor();
          await page.screenshot({ path: `${output}/${size}-${theme}-mapeo.png` });
          report.captures.push(`${size}-${theme}-mapeo.png`);
          await page.getByRole('tab', { name: 'Configuración', exact: true }).click();
          await page.screenshot({ path: `${output}/${size}-${theme}-configuracion-nodo.png` });
          report.captures.push(`${size}-${theme}-configuracion-nodo.png`);
        }
      }
      if (theme === 'dark') {
        await page.request.patch('/api/profile', {
          headers,
          data: { preferences: { theme: originalTheme } },
        });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(output + '/visual-validation.json', JSON.stringify(report, null, 2));
}
console.log(
  JSON.stringify({
    captures: report.captures.length,
    violations: report.violations.map((v) => ({
      theme: v.theme,
      name: v.name,
      rules: v.violations.map((x) => x.id),
    })),
    errors: report.errors,
    overflow: report.overflow,
  }),
);
