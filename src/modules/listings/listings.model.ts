import type { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';

export const listingConditions = [
  'new',
  'like-new',
  'used',
  'refurbished',
] as const;

export type ListingCondition = (typeof listingConditions)[number];

export const listingStatuses = [
  'pending',
  'approved',
  'rejected',
  'sold',
  'suspended',
] as const;

export type ListingStatus = (typeof listingStatuses)[number];

export type ListingImage = {
  url: string;
  publicId: string;
};

export type Listing = {
  _id?: ObjectId;
  title: string;
  description: string;
  images: ListingImage[];
  price: number;
  categoryId: ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: string;
  status: ListingStatus;
  rejectionReason?: string | null;
  approvedAt?: Date;
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date | null;
};

export type CreateListingInput = Pick<
  Listing,
  'title' | 'description' | 'images' | 'price' | 'condition' | 'location'
> & {
  categoryId: string;
};

export type CreatedListing = {
  id: string;
  title: string;
  status: 'pending';
  createdAt: Date;
};

export type PublicListingDetails = {
  id: string;
  title: string;
  description: string;
  images: ListingImage[];
  price: number;
  categoryName: string;
  condition: ListingCondition;
  location: string;
  views: number;
  createdAt: Date;
  seller: {
    name: string;
    businessName?: string;
    ratingAvg: number;
    ratingCount: number;
  };
};

export type ListingSort = 'newest' | 'price_asc' | 'price_desc' | 'popular';

export type ListingSearchFilters = {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
  location?: string;
  sort: ListingSort;
  page: number;
  limit: number;
};

export type PublicListingCard = {
  id: string;
  title: string;
  description: string;
  image: string;
  price: number;
  categoryName: string;
  condition: ListingCondition;
  location: string;
};

export type ListingsPage = {
  data: PublicListingCard[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type SellerListing = {
  id: string;
  title: string;
  image: string | null;
  categoryName: string;
  condition: ListingCondition;
  price: number;
  status: ListingStatus;
  views: number;
  createdAt: Date;
  isDeleted: boolean;
};

export type SellerListingsPage = {
  data: SellerListing[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type SellerListingDetails = {
  id: string;
  title: string;
  description: string;
  images: ListingImage[];
  price: number;
  categoryId: string;
  condition: ListingCondition;
  location: string;
  status: ListingStatus;
};

export type AdminListing = {
  id: string;
  title: string;
  image: string | null;
  price: number;
  categoryName: string;
  sellerName: string;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  rejectionReason: string | null;
  createdAt: Date;
  isDeleted: boolean;
};

export type AdminListingsFilter = {
  q?: string;
  status?: ListingStatus;
  categoryId?: string;
  sellerId?: string;
  page: number;
  limit: number;
};

export type AdminListingsPage = {
  data: AdminListing[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export const listingCollection = db.collection<Listing>('listings');