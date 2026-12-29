import { ObjectId, type Document } from 'mongodb';
import type { Request, RequestHandler } from 'express';
import { auth } from '../auth.ts';
import { db } from '../config/db.ts';
import { asyncHandler } from '../shared/async-handler.ts';
import { ApiError } from '../shared/api-error.ts';

export type AuthenticatedUser = {
  id: string;
  role: 'admin' | 'user' | 'seller';
  sellerStatus?: 'pending' | 'approved' | 'rejected' | 'suspended' | null;
  isBanned: boolean;
};

interface UserRecord extends Document {
  _id: ObjectId | string;
  role?: unknown;
  sellerStatus?: unknown;
  isBanned?: unknown;
  banned?: unknown;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

function isRole(value: unknown): value is AuthenticatedUser['role'] {
  return value === 'admin' || value === 'user' || value === 'seller';
}

export const getAuthenticatedUser = (req: Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw ApiError.unauthenticated();
  }
  return req.authUser;
};

export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const authorization = req.header('authorization');
  const bearerMatch = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch) {
    throw ApiError.unauthenticated();
  }

  const verification = await auth.api.verifyJWT({
    body: { token: bearerMatch[1] },
  });
  const userId = verification.payload?.sub;
  if (typeof userId !== 'string') {
    throw ApiError.unauthenticated('Invalid or expired access token.');
  }

  const databaseId: ObjectId | string = /^[a-f\d]{24}$/i.test(userId)
    ? new ObjectId(userId)
    : userId;
  const user = await db
    .collection<UserRecord>('users')
    .findOne({ _id: databaseId });
  if (!user || !isRole(user.role)) {
    throw ApiError.unauthenticated();
  }
  if (user.isBanned === true || user.banned === true) {
    throw ApiError.forbidden('This account is blocked.');
  }

  const sellerStatus =
    user.sellerStatus === 'pending' ||
    user.sellerStatus === 'approved' ||
    user.sellerStatus === 'rejected' ||
    user.sellerStatus === 'suspended'
      ? user.sellerStatus
      : null;

  req.authUser = {
    id: userId,
    role: user.role,
    sellerStatus,
    isBanned: false,
  };
  next();
});

export const requireApprovedSeller: RequestHandler = (req, _res, next) => {
  const user = getAuthenticatedUser(req);
  if (user.role !== 'seller' || user.sellerStatus !== 'approved') {
    next(ApiError.forbidden('Approved seller access is required.'));
    return;
  }
  next();
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  const user = getAuthenticatedUser(req);
  if (user.role !== 'admin') {
    next(ApiError.forbidden('Admin access is required.'));
    return;
  }
  next();
};
