import type { ObjectId } from 'mongodb';

export type SellerApplicationStatus = 'pending' | 'approved' | 'rejected';

export type PrivateDocument = {
  url: string;
  publicId: string;
};

export type SellerApplication = {
  _id?: ObjectId;
  userId: string;
  businessName: string;
  businessDescription: string;
  nidOrDocument: PrivateDocument;
  status: SellerApplicationStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt: Date;
};

export type SellerApplicationInput = {
  businessName: string;
  businessDescription: string;
  nidOrDocument: PrivateDocument;
};

export type PublicSellerApplication = Omit<
  SellerApplication,
  'nidOrDocument' | 'userId'
> & {
  id: string;
};
