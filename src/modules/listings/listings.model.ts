import type { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';

export const listingConditions = [
  'new',
  'like-new',
  'used',
  'refurbished',
] as const;

export type ListingCondition = (typeof listingConditions)[number];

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
  status: 'pending' | 'approved' | 'rejected' | 'sold' | 'suspended';
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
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

export const listingCollection = db.collection<Listing>('listings');