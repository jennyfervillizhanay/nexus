# Estrategia de verificación

`npm run test:e2e` provisiona un esquema PostgreSQL `nexus_test_<timestamp>`, una cola Redis con el mismo nombre y credenciales aleatorias privadas. Aplica las migraciones, carga la semilla aislada, ejecuta Vitest y levanta API/worker/web en 8096/5196 para Playwright. Las pruebas utilizan Chromium y un solo worker. El bloque `finally` termina esos procesos, elimina el esquema y la cola y borra sus secretos temporales, también cuando falla una prueba. La demostración no se utiliza para pruebas destructivas.

- `npm test`: pruebas unitarias; las integraciones se omiten cuando falta el entorno aislado.
- `npm run test:integration`: crea el entorno temporal y ejecuta Vitest con PostgreSQL.
- `npm run test:e2e`: unidad, integración y navegador con worker independiente y Redis.
- `npm run typecheck`: TypeScript estricto de servidor e interfaz.
- `npm run lint`: ESLint sin avisos permitidos.
- `npm run build`: Prisma, servidor y frontend de producción.
- `npm audit`: auditoría sobre el lockfile instalado.

Los escenarios de navegador comprueban login/logout, guardado, publicación, sincronización, creación y conexión de nodos, mapeo, historial, importación de XLSX, permisos, CSRF, origen, aislamiento de espacios y programación. Las comprobaciones de accesibilidad usan axe-core con etiquetas WCAG 2 A/AA, 2.1 AA y 2.2 AA. El editor cuenta con una vista estructurada consultable por teclado; los diálogos contienen el foco y permiten cancelar con Escape.

La revisión automatizada de accesibilidad no equivale a conformidad completa. Quedan pendientes una auditoría experta con lector de pantalla, pruebas manuales exhaustivas de contraste en todos los estados, reflow a zoom 200/400 % y manejo completo del editor sin ratón. El informe de validación distingue los resultados realmente ejecutados.

Los informes de Playwright están en `playwright-report/` y `test-results/` (ignorados por Git). Los logs temporales están en `.local/test-runs/`; no se exportan sus credenciales. GitHub Actions prepara los mismos servicios y llama al mismo comando. El estado de las ejecuciones remotas se consulta en GitHub Actions.
