import type { NextFunction, Request, RequestHandler, Response } from 'express';

// Wraps async route handlers so rejected promises reach the error middleware.
export const asyncHandler =
  <Req extends Request = Request>(fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) =>
    Promise.resolve(fn(req as Req, res, next)).catch(next);
