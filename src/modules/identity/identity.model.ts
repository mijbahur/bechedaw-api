import type { ObjectId } from 'mongodb';

export type IdentityRole = 'admin' | 'user' | 'seller';
export type IdentitySellerStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended';

export type IdentityProfile = {
  _id: ObjectId | string;
  name: string;
  email: string;
  profileImage?: string | null;
  phone?: string | null;
  address?: string | null;
  role: IdentityRole;
  sellerStatus?: IdentitySellerStatus | null;
  businessName?: string | null;
  businessDescription?: string | null;
};

export type IdentityProfileResponse = {
  id: string;
  name: string;
  email: string;
  profileImage: string | null;
  phone: string | null;
  address: string | null;
  role: IdentityRole;
  sellerStatus: IdentitySellerStatus | null;
  businessName: string | null;
  businessDescription: string | null;
};

export type IdentityProfileUpdate = Partial<
  Pick<
    IdentityProfile,
    'name' | 'profileImage' | 'phone' | 'address' | 'businessName' | 'businessDescription'
  >
>;
