import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import sellerApplicationsService from './seller-applications.service.ts';
import type {
  PrivateDocument,
  SellerApplicationInput,
} from './seller-applications.model.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseApplicationInput(body: unknown): SellerApplicationInput {
  if (
    !isRecord(body) ||
    typeof body.businessName !== 'string' ||
    typeof body.businessDescription !== 'string' ||
    !isRecord(body.nidOrDocument) ||
    typeof body.nidOrDocument.url !== 'string' ||
    typeof body.nidOrDocument.publicId !== 'string'
  ) {
    throw ApiError.badRequest(
      'businessName, businessDescription, and nidOrDocument are required.',
    );
  }

  const businessName = body.businessName.trim();
  const businessDescription = body.businessDescription.trim();
  const nidOrDocument: PrivateDocument = {
    url: body.nidOrDocument.url.trim(),
    publicId: body.nidOrDocument.publicId.trim(),
  };

  if (
    !businessName ||
    businessName.length > 100 ||
    !businessDescription ||
    businessDescription.length > 1000 ||
    !nidOrDocument.url ||
    !nidOrDocument.publicId
  ) {
    throw ApiError.badRequest(
      'Business name (1-100 characters), description (1-1000 characters), and a document are required.',
    );
  }

  return { businessName, businessDescription, nidOrDocument };
}

const getMine = asyncHandler(async (req: Request, res: Response) => {
  const application = await sellerApplicationsService.getMyApplication(
    getAuthenticatedUser(req),
  );
  res.json({ data: application });
});

const create = asyncHandler(async (req: Request, res: Response) => {
  const application = await sellerApplicationsService.createApplication(
    getAuthenticatedUser(req),
    parseApplicationInput(req.body),
  );
  res.status(201).json({ data: application });
});

export default { getMine, create };
