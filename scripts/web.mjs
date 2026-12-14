import express from 'express';
import http from 'node:http';
import path from 'node:path';
const app = express();
const target = new URL(process.env.API_TARGET || 'http://127.0.0.1:8095');
app.use('/api', (req, res) => {
  const proxy = http.request(
    {
      hostname: target.hostname,
      port: target.port,
      path: '/api' + req.url,
      method: req.method,
      headers: req.headers,
    },
    (upstream) => {
      res.writeHead(upstream.statusCode || 502, upstream.headers);
      upstream.pipe(res);
    },
  );
  proxy.on('error', () => {
    if (!res.headersSent) res.status(502).json({ message: 'La API no está disponible.' });
    else res.end();
  });
  req.pipe(proxy);
});
app.use(express.static(path.resolve('dist/frontend')));
app.get('/{*path}', (_req, res) => res.sendFile(path.resolve('dist/frontend/index.html')));
app.listen(Number(process.env.WEB_PORT || 5195), process.env.BIND_HOST || '127.0.0.1');
