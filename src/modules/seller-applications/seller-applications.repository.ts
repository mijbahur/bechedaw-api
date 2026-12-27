import { db } from '../../config/db.ts';
import type {
  PublicSellerApplication,
  SellerApplication,
} from './seller-applications.model.ts';

const collection = db.collection<SellerApplication>('sellerApplications');

const toPublicApplication = (
  application: SellerApplication,
): PublicSellerApplication => {
  const { _id, userId: _userId, nidOrDocument: _document, ...publicFields } =
    application;
  return {
    ...publicFields,
    id: _id?.toHexString() ?? '',
  };
};

const findLatestForUser = async (userId: string) => {
  const application = await collection.findOne(
    { userId },
    { sort: { createdAt: -1 } },
  );
  return application ? toPublicApplication(application) : null;
};

const create = async (
  application: SellerApplication,
): Promise<PublicSellerApplication> => {
  const result = await collection.insertOne(application);
  return toPublicApplication({ ...application, _id: result.insertedId });
};

export default { findLatestForUser, create };
