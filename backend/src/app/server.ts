import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import type { NextFunction, Request, Response } from 'express';

import apiRoutes from './routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));

app.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok', service: 'fedhub-crm-api' }));

app.use('/api', apiRoutes);

// 404
app.use((_req: Request, res: Response) => res.status(404).json({ message: 'Route not found' }));

// Central error handler
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`FedHub CRM API running on http://0.0.0.0:${PORT}`);
});
