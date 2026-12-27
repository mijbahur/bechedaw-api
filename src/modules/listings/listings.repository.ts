import { ObjectId, type Filter } from 'mongodb';
import { db } from '../../config/db.ts';
import { categoryCollection } from '../categories/categories.model.ts';
import { ApiError } from '../../shared/api-error.ts';
import {
  listingCollection,
  type CreatedListing,
  type Listing,
  type ListingSearchFilters,
  type ListingSort,
  type ListingsPage,
  type PublicListingDetails,
} from './listings.model.ts';

type SellerRecord = {
  _id: ObjectId | string;
  name: string;
  businessName?: string | null;
  role: string;
  sellerStatus: string | null;
  ratingAvg?: number;
  ratingCount?: number;
};

const create = async (listing: Listing): Promise<CreatedListing> => {
  const result = await listingCollection.insertOne(listing);
  return {
    id: result.insertedId.toHexString(),
    title: listing.title,
    status: 'pending',
    createdAt: listing.createdAt,
  };
};

const findApprovedById = async (
  id: string,
): Promise<PublicListingDetails | null> => {
  const listing = await listingCollection.findOne({
    _id: new ObjectId(id),
    status: 'approved',
    deletedAt: null,
  });
  if (!listing) {
    return null;
  }

  const category = await categoryCollection.findOne({
    _id: listing.categoryId,
  });
  if (!category) {
    return null;
  }

  const sellerId = /^[a-f\d]{24}$/i.test(listing.sellerId)
    ? new ObjectId(listing.sellerId)
    : listing.sellerId;
  const seller = await db.collection<SellerRecord>('users').findOne({
    _id: sellerId,
    role: 'seller',
    sellerStatus: 'approved',
  });
  if (!seller) {
    return null;
  }

  return {
    id: listing._id.toHexString(),
    title: listing.title,
    description: listing.description,
    images: listing.images,
    price: listing.price,
    categoryName: category.name,
    condition: listing.condition,
    location: listing.location,
    views: listing.views ?? 0,
    createdAt: listing.createdAt,
    seller: {
      name: seller.name,
      ...(seller.businessName ? { businessName: seller.businessName } : {}),
      ratingAvg: seller.ratingAvg ?? 0,
      ratingCount: seller.ratingCount ?? 0,
    },
  };
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const findMany = async (
  filters: ListingSearchFilters,
): Promise<ListingsPage> => {
  const query: Filter<Listing> = { status: 'approved', deletedAt: null };
  if (filters.category) {
    const category = await categoryCollection.findOne({
      slug: filters.category,
      isActive: true,
    });
    if (!category) {
      return {
        data: [],
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total: 0,
          totalPages: 0,
        },
      };
    }
    query.categoryId = category._id;
  }
  if (filters.q) {
    query.$text = { $search: filters.q };
  }
  if (filters.condition) {
    query.condition = filters.condition;
  }
  if (filters.location) {
    query.location = {
      $regex: escapeRegExp(filters.location),
      $options: 'i',
    };
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    query.price = {
      ...(filters.minPrice === undefined ? {} : { $gte: filters.minPrice }),
      ...(filters.maxPrice === undefined ? {} : { $lte: filters.maxPrice }),
    };
  }

  const sorts: Record<ListingSort, Record<string, 1 | -1>> = {
    newest: { createdAt: -1 },
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    popular: { views: -1, createdAt: -1 },
  };
  const [total, listings] = await Promise.all([
    listingCollection.countDocuments(query),
    listingCollection
      .find(query)
      .sort(sorts[filters.sort])
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .toArray(),
  ]);
  const categories = await categoryCollection
    .find({ _id: { $in: listings.map((listing) => listing.categoryId) } })
    .toArray();
  const categoryNames = new Map(
    categories.map((category) => [category._id?.toHexString(), category.name]),
  );

  const data = listings.map((listing) => {
    const image = listing.images[0]?.url;
    const categoryName = categoryNames.get(listing.categoryId.toHexString());
    if (!image || !categoryName) {
      throw new ApiError(
        500,
        'INTERNAL',
        'Listing details are incomplete in the database.',
      );
    }
    return {
      id: listing._id.toHexString(),
      title: listing.title,
      description: listing.description,
      image,
      price: listing.price,
      categoryName,
      condition: listing.condition,
      location: listing.location,
    };
  });

  return {
    data,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
};

export default { create, findApprovedById, findMany };