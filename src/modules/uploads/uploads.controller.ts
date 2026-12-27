import type { Request, Response } from 'express';
import type { UploadKind } from '../../config/cloudinary.ts';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import uploadsService from './uploads.service.ts';

function isUploadKind(value: unknown): value is UploadKind {
  return value === 'document' || value === 'listing' || value === 'profile';
}

const sign = asyncHandler(async (req: Request, res: Response) => {
  const kind = req.body?.kind;
  if (!isUploadKind(kind)) {
    throw ApiError.badRequest('kind must be document, listing, or profile.');
  }

  const upload = uploadsService.signUpload(
    getAuthenticatedUser(req).id,
    kind,
  );
  res.json({ data: upload });
});

export default { sign };
