import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import type { NextFunction, Request, Response } from 'express';

import { env } from '../shared/config/env';
import apiRoutes from './routes';

const app = express();

app.use(
  cors({
    origin: env.clientOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan(env.isProduction ? 'combined' : 'dev'));

app.get('/health', (_req: Request, res: Response) =>
  res.json({
    status: 'ok',
    service: 'fedhub-crm-api',
    env: env.isProduction ? 'production' : 'development',
  })
);

app.use('/api', apiRoutes);

app.use((_req: Request, res: Response) => res.status(404).json({ message: 'Route not found' }));

app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`FedHub CRM API running on http://0.0.0.0:${env.port}`);
  console.log(
    `DB ${env.pg.user}@${env.pg.host}:${env.pg.port}/${env.pg.database} ssl=${env.pg.useSsl ? 'on' : 'off'}`
  );
});

const shutdown = (signal: string) => {
  console.log(`Received ${signal}, shutting down`);
  server.close(() => process.exit(0));
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});
