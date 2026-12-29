import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import type { Listing, ListingStatus } from '../listings/listings.model.ts';
import type { Order } from '../orders/orders.model.ts';
import type { Payment } from '../payment/payment.model.ts';
import type { Review } from '../reviews/reviews.model.ts';

type UserTotals = {
  totalOrders: number;
  totalSpent: number;
};

type WishlistTotal = {
  wishlistCount: number;
};

type ReviewWithOrder = {
  _id: ObjectId;
  orderId: ObjectId | string;
  orderNumber: string;
  listingSnapshot: Order['listingSnapshot'];
  rating: number;
  comment: string;
  createdAt: Date;
};

type ListingStatusTotal = {
  _id: ListingStatus;
  count: number;
};

type OrderTotals = {
  ordersReceived: number;
  pendingShipments: number;
};

type RevenueTotal = {
  revenue: number;
};

type MonthlyOrderTotal = {
  month: string;
  count: number;
};

type MonthlyRevenueTotal = {
  month: string;
  revenue: number;
};

type OrderStatusTotal = {
  _id: string;
  count: number;
};

function referenceValues(id: string): (ObjectId | string)[] {
  return ObjectId.isValid(id) ? [id, new ObjectId(id)] : [id];
}

const ordersCollection = db.collection<Order>('orders');
const listingsCollection = db.collection<Listing>('listings');
const paymentsCollection = db.collection<Payment>('payments');
const reviewsCollection = db.collection<Review>('reviews');

async function getAdminDashboard(monthStart: Date) {
  const users = db.collection('users');
  const applications = db.collection('sellerApplications');
  const [userCount, sellerCount, pendingSellerApplications, listingCounts, orderCount, revenue, monthlyListings, monthlyOrders] = await Promise.all([
    users.countDocuments({ role: { $ne: 'admin' } }),
    users.countDocuments({ role: 'seller' }),
    applications.countDocuments({ status: 'pending' }),
    listingsCollection.aggregate<{ _id: string; count: number }>([
      { $match: { deletedAt: null, status: { $in: ['approved', 'pending', 'sold'] } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).toArray(),
    ordersCollection.countDocuments({}),
    paymentsCollection.aggregate<RevenueTotal>([
      { $match: { status: 'paid' } }, { $group: { _id: null, revenue: { $sum: '$amount' } } },
    ]).toArray(),
    listingsCollection.aggregate<MonthlyOrderTotal>([
      { $match: { createdAt: { $gte: monthStart }, deletedAt: null } },
      { $group: { _id: { $dateTrunc: { date: '$createdAt', unit: 'month' } }, count: { $sum: 1 } } },
      { $project: { _id: 0, month: { $dateToString: { format: '%Y-%m', date: '$_id' } }, count: 1 } },
      { $sort: { month: 1 } },
    ]).toArray(),
    ordersCollection.aggregate<MonthlyOrderTotal>([
      { $match: { createdAt: { $gte: monthStart } } },
      { $group: { _id: { $dateTrunc: { date: '$createdAt', unit: 'month' } }, count: { $sum: 1 } } },
      { $project: { _id: 0, month: { $dateToString: { format: '%Y-%m', date: '$_id' } }, count: 1 } },
      { $sort: { month: 1 } },
    ]).toArray(),
  ]);
  return {
    users: userCount,
    sellers: sellerCount,
    pendingSellerApplications,
    listings: {
      active: listingCounts.find(({ _id }) => _id === 'approved')?.count ?? 0,
      pending: listingCounts.find(({ _id }) => _id === 'pending')?.count ?? 0,
      sold: listingCounts.find(({ _id }) => _id === 'sold')?.count ?? 0,
    },
    orders: orderCount,
    revenue: revenue[0]?.revenue ?? 0,
    monthlyListings,
    monthlyOrders,
  };
}

async function getUserDashboard(userId: string) {
  const refs = referenceValues(userId);
  const [totals, wishlist, recentOrders, recentReviews] = await Promise.all([
    ordersCollection
      .aggregate<UserTotals>([
        { $match: { buyerId: { $in: refs } } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalSpent: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$paymentStatus', 'paid'] },
                      { $ne: ['$status', 'refunded'] },
                    ],
                  },
                  '$amount',
                  0,
                ],
              },
            },
          },
        },
      ])
      .toArray(),
    db
      .collection('users')
      .aggregate<WishlistTotal>([
        { $match: { _id: { $in: refs } } },
        {
          $project: {
            wishlistCount: { $size: { $ifNull: ['$wishlist', []] } },
          },
        },
      ])
      .toArray(),
    ordersCollection
      .aggregate<Order>([
        { $match: { buyerId: { $in: refs } } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
      ])
      .toArray(),
    reviewsCollection
      .aggregate<ReviewWithOrder>([
        { $match: { reviewerId: { $in: refs } } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'orders',
            localField: 'orderId',
            foreignField: '_id',
            as: 'order',
          },
        },
        { $unwind: '$order' },
        {
          $project: {
            _id: 1,
            orderId: 1,
            orderNumber: '$order.orderNumber',
            listingSnapshot: '$order.listingSnapshot',
            rating: 1,
            comment: 1,
            createdAt: 1,
          },
        },
      ])
      .toArray(),
  ]);
  return {
    totals: totals[0] ?? { totalOrders: 0, totalSpent: 0 },
    wishlistCount: wishlist[0]?.wishlistCount ?? 0,
    recentOrders,
    recentReviews,
  };
}

async function getSellerDashboard(
  sellerId: string,
  monthStart: Date,
) {
  const refs = referenceValues(sellerId);
  const [listingStatuses, orderTotals, revenueTotals, recentOrders, monthlyOrders, monthlyRevenue, statusDistribution, topListings] =
    await Promise.all([
      listingsCollection
        .aggregate<ListingStatusTotal>([
          { $match: { sellerId, deletedAt: null } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
        .toArray(),
      ordersCollection
        .aggregate<OrderTotals>([
          {
            $match: {
              sellerId: { $in: refs },
              paymentStatus: 'paid',
            },
          },
          {
            $group: {
              _id: null,
              ordersReceived: { $sum: 1 },
              pendingShipments: {
                $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] },
              },
            },
          },
        ])
        .toArray(),
      paymentsCollection
        .aggregate<RevenueTotal>([
          {
            $match: {
              sellerId: { $in: refs },
              status: 'paid',
            },
          },
          { $group: { _id: null, revenue: { $sum: '$amount' } } },
        ])
        .toArray(),
      ordersCollection
        .aggregate<Order>([
          {
            $match: {
              sellerId: { $in: refs },
              paymentStatus: 'paid',
            },
          },
          { $sort: { createdAt: -1 } },
          { $limit: 5 },
        ])
        .toArray(),
      ordersCollection
        .aggregate<MonthlyOrderTotal>([
          {
            $match: {
              sellerId: { $in: refs },
              paymentStatus: 'paid',
              createdAt: { $gte: monthStart },
            },
          },
          {
            $group: {
              _id: {
                $dateTrunc: { date: '$createdAt', unit: 'month' },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              month: { $dateToString: { format: '%Y-%m', date: '$_id' } },
              count: 1,
            },
          },
        ])
        .toArray(),
      paymentsCollection
        .aggregate<MonthlyRevenueTotal>([
          {
            $match: {
              sellerId: { $in: refs },
              status: 'paid',
              createdAt: { $gte: monthStart },
            },
          },
          {
            $group: {
              _id: {
                $dateTrunc: { date: '$createdAt', unit: 'month' },
              },
              revenue: { $sum: '$amount' },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              month: { $dateToString: { format: '%Y-%m', date: '$_id' } },
              revenue: 1,
            },
          },
        ])
        .toArray(),
      ordersCollection
        .aggregate<OrderStatusTotal>([
          { $match: { sellerId: { $in: refs } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
        .toArray(),
      listingsCollection
        .aggregate<Pick<Listing, '_id' | 'title' | 'views'>>([
          { $match: { sellerId, deletedAt: null } },
          { $project: { title: 1, views: 1 } },
          { $sort: { views: -1 } },
          { $limit: 5 },
        ])
        .toArray(),
    ]);

  return {
    listingStatuses,
    orderTotals: orderTotals[0] ?? { ordersReceived: 0, pendingShipments: 0 },
    revenue: revenueTotals[0]?.revenue ?? 0,
    recentOrders,
    monthlyOrders,
    monthlyRevenue,
    statusDistribution,
    topListings,
  };
}

export default { getUserDashboard, getSellerDashboard, getAdminDashboard };
