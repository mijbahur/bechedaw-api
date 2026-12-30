import type { RequestHandler } from 'express';
import { ApiError } from '../shared/api-error.ts';

type RateEntry = { count: number; resetAt: number };

export function createRateLimiter(limit: number, windowMs: number): RequestHandler {
  const requests = new Map<string, RateEntry>();
  return (req, _res, next) => {
    const now = Date.now();
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    let entry = requests.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      requests.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > limit) {
      next(ApiError.tooMany('The assistant is receiving too many requests. Try again in a minute.'));
      return;
    }
    if (requests.size > 5000) {
      for (const [address, value] of requests) if (value.resetAt <= now) requests.delete(address);
    }
    next();
  };
}
