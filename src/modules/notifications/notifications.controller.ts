import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import service from './notifications.service.ts';

function queryString(value: unknown, name: string) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw ApiError.badRequest(`${name} must be a single value.`);
  return value;
}

function pageValue(value: unknown, fallback: number, max?: number) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw ApiError.badRequest('Choose a valid page and limit.');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || (max !== undefined && parsed > max)) throw ApiError.badRequest('Choose a valid page and limit.');
  return parsed;
}

const list = asyncHandler(async (req: Request, res: Response) => {
  const unreadParam = queryString(req.query.unread, 'unread');
  if (unreadParam !== undefined && unreadParam !== 'true' && unreadParam !== 'false') throw ApiError.badRequest('unread must be true or false.');
  const result = await service.list(
    getAuthenticatedUser(req),
    unreadParam === undefined ? undefined : unreadParam === 'true',
    pageValue(req.query.page, 1),
    pageValue(req.query.limit, 20, 50),
  );
  res.json(result);
});

const markRead = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params.id;
  if (typeof id !== 'string') throw ApiError.badRequest('Invalid notification id.');
  await service.markRead(getAuthenticatedUser(req), id);
  res.json({ data: true });
});

const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  const modified = await service.markAllRead(getAuthenticatedUser(req));
  res.json({ data: { modified } });
});

export default { list, markRead, markAllRead };
