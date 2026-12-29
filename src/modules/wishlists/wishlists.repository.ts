import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { Listing } from '../listings/listings.model.ts';
import type { WishlistListing, WishlistUser } from './wishlists.model.ts';

const usersCollection = db.collection<WishlistUser>('users');
const listingsCollection = db.collection<Listing>('listings');

function databaseUserId(userId: string): ObjectId | string {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}

function listingObjectId(listingId: string): ObjectId {
  return new ObjectId(listingId);
}

async function findMine(userId: string): Promise<WishlistListing[]> {
  const user = await usersCollection.findOne(
    { _id: databaseUserId(userId) },
    { projection: { wishlist: 1 } },
  );
  if (!user) {
    throw ApiError.notFound('User was not found.');
  }

  const ids = user.wishlist ?? [];
  if (ids.length === 0) {
    return [];
  }

  const listings = await listingsCollection
    .find({
      _id: { $in: ids },
      status: 'approved',
      deletedAt: null,
    })
    .toArray();
  const listingsById = new Map(
    listings.flatMap((listing) =>
      listing._id ? [[listing._id.toHexString(), listing] as const] : [],
    ),
  );

  return ids.flatMap((id) => {
    const listing = listingsById.get(id.toHexString());
    if (!listing) {
      return [];
    }
    if (!listing._id) {
      throw new ApiError(500, 'INTERNAL', 'Listing details are incomplete.');
    }
    return [
      {
        id: listing._id.toHexString(),
        title: listing.title,
        image: listing.images[0]?.url ?? null,
        price: listing.price,
        condition: listing.condition,
        location: listing.location,
      },
    ];
  });
}

async function isPublicListing(listingId: string): Promise<boolean> {
  const listing = await listingsCollection.findOne(
    {
      _id: listingObjectId(listingId),
      status: 'approved',
      deletedAt: null,
    },
    { projection: { _id: 1 } },
  );
  return listing !== null;
}

async function add(userId: string, listingId: string): Promise<void> {
  const result = await usersCollection.updateOne(
    { _id: databaseUserId(userId) },
    { $addToSet: { wishlist: listingObjectId(listingId) } },
  );
  if (result.matchedCount === 0) {
    throw ApiError.notFound('User was not found.');
  }
}

async function remove(userId: string, listingId: string): Promise<void> {
  const result = await usersCollection.updateOne(
    { _id: databaseUserId(userId) },
    { $pull: { wishlist: listingObjectId(listingId) } },
  );
  if (result.matchedCount === 0) {
    throw ApiError.notFound('User was not found.');
  }
}

export default { findMine, isPublicListing, add, remove };
