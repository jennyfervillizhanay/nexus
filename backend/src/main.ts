import 'reflect-metadata';
import { Module, type ExceptionFilter, Catch, ArgumentsHost, HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { ZodError } from 'zod';
import { ApiController } from './api';
import { authentication } from './auth';
import { db } from './db';
import { queue } from './queue';
@Catch()
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500,
      message = 'No se ha podido completar la operación.';
    if (error instanceof ZodError) {
      status = 400;
      message = error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join(' ')
        .slice(0, 500);
    } else if (error instanceof HttpException) {
      status = error.getStatus();
      const body = error.getResponse();
      message = typeof body === 'string' ? body : (body as { message: string }).message;
    } else if (error instanceof Error && 'status' in error) {
      status = Number(error.status);
      message = error.message;
    } else if (error instanceof Error && 'code' in error && error.code === 'P2002') {
      status = 409;
      message = 'Ya existe un registro con esta clave.';
    }
    res.status(status).json({ message });
  }
}
@Module({ controllers: [ApiController] })
class AppModule {}
async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers.origin !== process.env.WEB_ORIGIN
    )
      return res.status(403).json({ message: 'Origen no autorizado.' });
    next();
  });
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    Promise.resolve(authentication(req, res, next)).catch(next);
  });
  app.useGlobalFilters(new Errors());
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT || 8095), process.env.BIND_HOST || '127.0.0.1');
  console.log(`Nexus API · 127.0.0.1:${process.env.PORT || 8095}`);
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, async () => {
      await app.close();
      await queue.close();
      await db.$disconnect();
      process.exit(0);
    });
}
bootstrap().catch(() => {
  console.error('No se puede iniciar la API. Comprueba PostgreSQL, Redis y .env.');
  process.exit(1);
});
