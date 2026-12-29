import type { ObjectId } from 'mongodb';
import type { OrderStatus, PaymentStatus } from '../orders/orders.model.ts';

export const userRoles = ['admin', 'user', 'seller'] as const;
export type UserRole = (typeof userRoles)[number];

export const sellerStatuses = [
  'pending',
  'approved',
  'rejected',
  'suspended',
] as const;
export type AdminSellerStatus = (typeof sellerStatuses)[number];

export type AdminUser = {
  _id: ObjectId | string;
  name: string;
  email: string;
  profileImage?: string | null;
  phone?: string | null;
  address?: string | null;
  role: UserRole;
  sellerStatus?: AdminSellerStatus | null;
  businessName?: string | null;
  businessDescription?: string | null;
  isBanned?: boolean;
  createdAt: Date;
  updatedAt?: Date;
};

export type AdminUserListItem = {
  id: string;
  name: string;
  email: string;
  profileImage: string | null;
  role: UserRole;
  sellerStatus: AdminSellerStatus | null;
  isBanned: boolean;
  createdAt: Date;
};

export type AdminUserOrder = {
  id: string;
  orderNumber: string;
  listingTitle: string;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
};

export type AdminUserDetails = AdminUserListItem & {
  phone: string | null;
  address: string | null;
  businessName: string | null;
  businessDescription: string | null;
  orders: AdminUserOrder[];
};

export type AdminUsersFilter = {
  search?: string;
  role?: UserRole;
  banned?: boolean;
  page: number;
  limit: number;
};

export type AdminUsersPage = {
  data: AdminUserListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type AdminSellerListItem = {
  id: string;
  name: string;
  email: string;
  businessName: string | null;
  phone: string | null;
  sellerStatus: AdminSellerStatus | null;
  isBanned: boolean;
  createdAt: Date;
};

export type AdminSellersPage = {
  data: AdminSellerListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type AdminApplicationStatus = 'pending' | 'approved' | 'rejected';

export type AdminApplicationListItem = {
  id: string;
  userId: string;
  applicantName: string;
  applicantEmail: string;
  businessName: string;
  businessDescription: string;
  status: AdminApplicationStatus;
  rejectionReason: string | null;
  createdAt: Date;
};

export type AdminApplicationsPage = {
  data: AdminApplicationListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type AdminApplicationDetails = AdminApplicationListItem & {
  applicantRole: UserRole;
  applicantSellerStatus: AdminSellerStatus | null;
  applicantIsBanned: boolean;
  document: {
    url: string;
    publicId: string;
  };
};

export type AdminSellerListing = {
  id: string;
  title: string;
  image: string | null;
  price: number;
  status: string;
  views: number;
  createdAt: Date;
};

export type AdminSellerSale = {
  id: string;
  orderNumber: string;
  listingTitle: string;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
};
