import { ObjectId, type Filter, type WithId } from 'mongodb';
import { db } from '../../config/db.ts';
import { categoryCollection } from '../categories/categories.model.ts';
import { ApiError } from '../../shared/api-error.ts';
import { notify } from '../../shared/notify.ts';
import type { NotificationType } from '../notifications/notifications.model.ts';
import {
  listingCollection,
  type AdminListing,
  type AdminListingsFilter,
  type AdminListingsPage,
  type CreatedListing,
  type Listing,
  type ListingSearchFilters,
  type ListingSort,
  type ListingsPage,
  type PublicListingCard,
  type PublicListingDetails,
  type ListingStatus,
  type SellerListingsPage,
} from './listings.model.ts';

type ListingOrderRecord = {
  listingId: ObjectId | string;
  status: string;
};

const orderCollection = db.collection<ListingOrderRecord>('orders');

type AdminUserRecord = {
  _id: ObjectId | string;
  name: string;
};

const adminUsersCollection = db.collection<AdminUserRecord>('users');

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

const mapPublicListingCards = async (
  listings: WithId<Listing>[],
): Promise<PublicListingCard[]> => {
  const categories = await categoryCollection
    .find({ _id: { $in: listings.map((listing) => listing.categoryId) } })
    .toArray();
  const categoryNames = new Map(
    categories.map((category) => [category._id?.toHexString(), category.name]),
  );

  return listings.map((listing) => {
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
};

const findFeatured = async (limit: number): Promise<PublicListingCard[]> => {
  const listings = await listingCollection
    .find({ status: 'approved', deletedAt: null, isFeatured: true })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return mapPublicListingCards(listings);
};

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
  const data = await mapPublicListingCards(listings);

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

const findForSeller = async (
  sellerId: string,
  filters: { status?: ListingStatus; page: number; limit: number },
): Promise<SellerListingsPage> => {
  const query: Filter<Listing> = { sellerId };
  if (filters.status) {
    query.status = filters.status;
  }

  const [total, listings] = await Promise.all([
    listingCollection.countDocuments(query),
    listingCollection
      .find(query)
      .sort({ createdAt: -1 })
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
    const id = listing._id?.toHexString();
    const categoryName = categoryNames.get(listing.categoryId.toHexString());
    if (!id || !categoryName) {
      throw new ApiError(
        500,
        'INTERNAL',
        'Listing details are incomplete in the database.',
      );
    }
    return {
      id,
      title: listing.title,
      image: listing.images[0]?.url ?? null,
      categoryName,
      condition: listing.condition,
      price: listing.price,
      status: listing.status,
      views: listing.views ?? 0,
      createdAt: listing.createdAt,
      isDeleted: Boolean(listing.deletedAt),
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

const findOwnedById = (sellerId: string, id: string) =>
  listingCollection.findOne({
    _id: new ObjectId(id),
    sellerId,
  });

const updateOwnedById = async (
  sellerId: string,
  id: string,
  expectedStatus: ListingStatus,
  input: Pick<
    Listing,
    | 'title'
    | 'description'
    | 'images'
    | 'price'
    | 'categoryId'
    | 'condition'
    | 'location'
    | 'status'
    | 'updatedAt'
  >,
) => {
  const result = await listingCollection.updateOne(
    {
      _id: new ObjectId(id),
      sellerId,
      status: expectedStatus,
      deletedAt: null,
    },
    { $set: input },
  );
  return result.matchedCount > 0;
};

const hasListingOrders = async (id: string) =>
  Boolean(
    await orderCollection.findOne({
      listingId: { $in: [new ObjectId(id), id] },
    }),
  );

const hasBlockingListingOrders = async (id: string) =>
  Boolean(
    await orderCollection.findOne({
      listingId: { $in: [new ObjectId(id), id] },
      status: { $in: ['confirmed', 'shipped'] },
    }),
  );

const hardDeleteOwnedById = async (
  sellerId: string,
  id: string,
  expectedStatus: ListingStatus,
) => {
  const result = await listingCollection.deleteOne({
    _id: new ObjectId(id),
    sellerId,
    status: expectedStatus,
    deletedAt: null,
  });
  return result.deletedCount > 0;
};

const softDeleteOwnedById = async (
  sellerId: string,
  id: string,
  expectedStatus: ListingStatus,
  deletedAt: Date,
) => {
  const result = await listingCollection.updateOne(
    {
      _id: new ObjectId(id),
      sellerId,
      status: expectedStatus,
      deletedAt: null,
    },
    { $set: { deletedAt, updatedAt: deletedAt } },
  );
  return result.matchedCount > 0;
};

function userIdKey(id: ObjectId | string) {
  return typeof id === 'string' ? id : id.toHexString();
}

function userReferenceValues(id: string): (string | ObjectId)[] {
  return ObjectId.isValid(id) ? [id, new ObjectId(id)] : [id];
}

const findForAdmin = async (
  filters: AdminListingsFilter,
): Promise<AdminListingsPage> => {
  const query: Filter<Listing> = {};
  if (filters.q) {
    query.title = { $regex: escapeRegExp(filters.q), $options: 'i' };
  }
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.categoryId) {
    query.categoryId = new ObjectId(filters.categoryId);
  }
  if (filters.sellerId) {
    query.sellerId = { $in: [filters.sellerId] };
  }

  const [total, listings] = await Promise.all([
    listingCollection.countDocuments(query),
    listingCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .toArray(),
  ]);

  if (listings.length === 0) {
    return {
      data: [],
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit),
      },
    };
  }

  const [categories, sellers] = await Promise.all([
    categoryCollection
      .find({ _id: { $in: listings.map((listing) => listing.categoryId) } })
      .toArray(),
    adminUsersCollection
      .find({
        _id: {
          $in: listings.flatMap((listing) =>
            userReferenceValues(listing.sellerId),
          ),
        },
      })
      .toArray(),
  ]);
  const categoryNames = new Map(
    categories.map((category) => [category._id?.toHexString(), category.name]),
  );
  const sellerNames = new Map(
    sellers.map((seller) => [userIdKey(seller._id), seller.name]),
  );

  const data: AdminListing[] = listings.map((listing) => {
    const id = listing._id?.toHexString();
    if (!id) {
      throw new ApiError(
        500,
        'INTERNAL',
        'Listing details are incomplete in the database.',
      );
    }
    return {
      id,
      title: listing.title,
      image: listing.images[0]?.url ?? null,
      price: listing.price,
      categoryName:
        categoryNames.get(listing.categoryId.toHexString()) ??
        'Unknown category',
      sellerName: sellerNames.get(listing.sellerId) ?? 'Unknown user',
      status: listing.status,
      isFeatured: listing.isFeatured === true,
      views: listing.views ?? 0,
      rejectionReason: listing.rejectionReason ?? null,
      createdAt: listing.createdAt,
      isDeleted: Boolean(listing.deletedAt),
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

const findAdminById = (id: string) =>
  listingCollection.findOne({ _id: new ObjectId(id) });

const approveById = async (id: string, now: Date) => {
  const result = await listingCollection.updateOne(
    { _id: new ObjectId(id), status: 'pending', deletedAt: null },
    {
      $set: { status: 'approved', approvedAt: now, updatedAt: now },
      $unset: { rejectionReason: '' },
    },
  );
  return result.matchedCount > 0;
};

const rejectById = async (id: string, reason: string, now: Date) => {
  const result = await listingCollection.updateOne(
    { _id: new ObjectId(id), status: 'pending', deletedAt: null },
    {
      $set: {
        status: 'rejected',
        rejectionReason: reason,
        updatedAt: now,
      },
    },
  );
  return result.matchedCount > 0;
};

const setFeaturedById = async (id: string, isFeatured: boolean, now: Date) => {
  const result = await listingCollection.updateOne(
    { _id: new ObjectId(id), status: 'approved', deletedAt: null },
    { $set: { isFeatured, updatedAt: now } },
  );
  return result.matchedCount > 0;
};

const hardDeleteById = async (id: string) => {
  const result = await listingCollection.deleteOne({
    _id: new ObjectId(id),
    deletedAt: null,
  });
  return result.deletedCount > 0;
};

const softDeleteById = async (id: string, deletedAt: Date) => {
  const result = await listingCollection.updateOne(
    { _id: new ObjectId(id), deletedAt: null },
    {
      $set: {
        deletedAt,
        updatedAt: deletedAt,
        isFeatured: false,
      },
    },
  );
  return result.matchedCount > 0;
};

const notifySeller = (notification: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  createdAt: Date;
}) =>
  notify({
    ...notification,
    isRead: false,
  });

export default {
  create,
  findApprovedById,
  findFeatured,
  findMany,
  findForSeller,
  findOwnedById,
  updateOwnedById,
  hasListingOrders,
  hasBlockingListingOrders,
  hardDeleteOwnedById,
  softDeleteOwnedById,
  findForAdmin,
  findAdminById,
  approveById,
  rejectById,
  setFeaturedById,
  hardDeleteById,
  softDeleteById,
  notifySeller,
};
