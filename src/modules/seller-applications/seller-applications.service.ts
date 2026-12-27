import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { verifyPrivateDocument } from '../../config/cloudinary.ts';
import type { SellerApplicationInput } from './seller-applications.model.ts';
import repository from './seller-applications.repository.ts';

const mayApply = (user: AuthenticatedUser) =>
  user.role === 'user' ||
  (user.role === 'seller' &&
    (user.sellerStatus === 'pending' || user.sellerStatus === 'rejected'));

function isDuplicatePendingApplication(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

const getMyApplication = (user: AuthenticatedUser) =>
  repository.findLatestForUser(user.id);

const createApplication = async (
  user: AuthenticatedUser,
  input: SellerApplicationInput,
) => {
  if (!mayApply(user)) {
    throw ApiError.forbidden('Your account cannot submit a seller application.');
  }

  const nidOrDocument = await verifyPrivateDocument(user.id, input.nidOrDocument);

  try {
    return await repository.create({
      userId: user.id,
      businessName: input.businessName,
      businessDescription: input.businessDescription,
      nidOrDocument,
      status: 'pending',
      createdAt: new Date(),
    });
  } catch (error) {
    if (isDuplicatePendingApplication(error)) {
      throw ApiError.conflict('You already have a pending seller application.');
    }
    throw error;
  }
};

export default { getMyApplication, createApplication };
