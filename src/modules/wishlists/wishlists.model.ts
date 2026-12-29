import type { ObjectId } from 'mongodb';
import type { ListingCondition } from '../listings/listings.model.ts';

export type WishlistListing = {
  id: string;
  title: string;
  image: string | null;
  price: number;
  condition: ListingCondition;
  location: string;
};

export type WishlistUser = {
  _id: ObjectId | string;
  wishlist?: ObjectId[];
};
