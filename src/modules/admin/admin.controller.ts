import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import {
  sellerStatuses,
  userRoles,
  type AdminApplicationStatus,
  type AdminSellerStatus,
  type UserRole,
} from './admin.model.ts';
import adminService from './admin.service.ts';

const applicationStatuses: AdminApplicationStatus[] = [
  'pending',
  'approved',
  'rejected',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readQueryString(value: unknown, name: string) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw ApiError.badRequest(`${name} must be a single string value.`);
  }
  return value.trim() || undefined;
}

function readInteger(
  value: string | undefined,
  name: string,
  defaultValue: number,
  minimum: number,
  maximum?: number,
) {
  if (value === undefined) {
    return defaultValue;
  }
  if (!/^\d+$/.test(value)) {
    throw ApiError.badRequest(`${name} must be a whole number.`);
  }
  const number = Number(value);
  if (
    !Number.isSafeInteger(number) ||
    number < minimum ||
    (maximum !== undefined && number > maximum)
  ) {
    throw ApiError.badRequest(`${name} is outside the allowed range.`);
  }
  return number;
}

function isUserRole(value: string): value is UserRole {
  return userRoles.some((role) => role === value);
}

function isSellerStatus(value: string): value is AdminSellerStatus {
  return sellerStatuses.some((status) => status === value);
}

function isApplicationStatus(value: string): value is AdminApplicationStatus {
  return applicationStatuses.some((status) => status === value);
}

function readUserId(req: Request): string {
  const { id } = req.params;
  if (typeof id !== 'string') {
    throw ApiError.badRequest('Invalid user id.');
  }
  return id;
}

const getUsers = asyncHandler(async (req: Request, res: Response) => {
  const search = readQueryString(req.query.search, 'search');
  const role = readQueryString(req.query.role, 'role');
  const banned = readQueryString(req.query.banned, 'banned');
  if (search && search.length > 100) {
    throw ApiError.badRequest('Search text cannot exceed 100 characters.');
  }
  if (role && !isUserRole(role)) {
    throw ApiError.badRequest('Choose a valid user role.');
  }
  if (banned && banned !== 'true' && banned !== 'false') {
    throw ApiError.badRequest('banned must be true or false.');
  }

  const users = await adminService.list(getAuthenticatedUser(req), {
    ...(search ? { search } : {}),
    ...(role && isUserRole(role) ? { role } : {}),
    ...(banned ? { banned: banned === 'true' } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
    limit: readInteger(
      readQueryString(req.query.limit, 'limit'),
      'limit',
      12,
      1,
      50,
    ),
  });
  res.json(users);
});

const getUserById = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.getById(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: user });
});

const banUser = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.isBanned !== 'boolean') {
    throw ApiError.badRequest('isBanned must be a boolean.');
  }
  const user = await adminService.setBanned(
    getAuthenticatedUser(req),
    readUserId(req),
    req.body.isBanned,
  );
  res.json({ data: user });
});

const promoteUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminService.promote(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: user });
});

const getSellers = asyncHandler(async (req: Request, res: Response) => {
  const status = readQueryString(req.query.status, 'status');
  if (status && !isSellerStatus(status)) {
    throw ApiError.badRequest('Choose a valid seller status.');
  }
  const sellers = await adminService.listSellers(getAuthenticatedUser(req), {
    ...(status && isSellerStatus(status) ? { status } : {}),
    page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
    limit: readInteger(
      readQueryString(req.query.limit, 'limit'),
      'limit',
      12,
      1,
      50,
    ),
  });
  res.json(sellers);
});

const suspendSeller = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body) || typeof req.body.suspended !== 'boolean') {
    throw ApiError.badRequest('suspended must be a boolean.');
  }
  const seller = await adminService.setSellerSuspended(
    getAuthenticatedUser(req),
    readUserId(req),
    req.body.suspended,
  );
  res.json({ data: seller });
});

const getSellerListings = asyncHandler(async (req: Request, res: Response) => {
  const listings = await adminService.getSellerListings(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: listings });
});

const getSellerSales = asyncHandler(async (req: Request, res: Response) => {
  const sales = await adminService.getSellerSales(
    getAuthenticatedUser(req),
    readUserId(req),
  );
  res.json({ data: sales });
});

const getApplications = asyncHandler(async (req: Request, res: Response) => {
  const status = readQueryString(req.query.status, 'status');
  if (status && !isApplicationStatus(status)) {
    throw ApiError.badRequest('Choose a valid application status.');
  }
  const applications = await adminService.listApplications(
    getAuthenticatedUser(req),
    {
      ...(status && isApplicationStatus(status) ? { status } : {}),
      page: readInteger(readQueryString(req.query.page, 'page'), 'page', 1, 1),
      limit: readInteger(
        readQueryString(req.query.limit, 'limit'),
        'limit',
        12,
        1,
        50,
      ),
    },
  );
  res.json(applications);
});

const getApplicationById = asyncHandler(
  async (req: Request, res: Response) => {
    const application = await adminService.getApplicationById(
      getAuthenticatedUser(req),
      readUserId(req),
    );
    res.json({ data: application });
  },
);

const approveApplication = asyncHandler(
  async (req: Request, res: Response) => {
    const application = await adminService.approveApplication(
      getAuthenticatedUser(req),
      readUserId(req),
    );
    res.json({ data: application });
  },
);

const rejectApplication = asyncHandler(
  async (req: Request, res: Response) => {
    if (!isRecord(req.body) || typeof req.body.reason !== 'string') {
      throw ApiError.badRequest('A rejection reason is required.');
    }
    const application = await adminService.rejectApplication(
      getAuthenticatedUser(req),
      readUserId(req),
      req.body.reason,
    );
    res.json({ data: application });
  },
);

export default {
  getUsers,
  getUserById,
  banUser,
  promoteUser,
  getSellers,
  suspendSeller,
  getSellerListings,
  getSellerSales,
  getApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
};
