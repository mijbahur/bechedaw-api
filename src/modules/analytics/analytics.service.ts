import type { AuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import type {
  DashboardOrder,
  DashboardReview,
  AdminDashboard,
  SellerDashboard,
  UserDashboard,
} from './analytics.model.ts';
import repository from './analytics.repository.ts';

function toDashboardOrder(order: {
  _id?: { toHexString(): string };
  orderNumber: string;
  listingSnapshot: DashboardOrder['listingSnapshot'];
  amount: number;
  status: DashboardOrder['status'];
  paymentStatus: DashboardOrder['paymentStatus'];
  createdAt: Date;
}): DashboardOrder {
  if (!order._id) {
    throw new ApiError(500, 'INTERNAL', 'Order details are incomplete.');
  }
  return {
    id: order._id.toHexString(),
    orderNumber: order.orderNumber,
    listingSnapshot: order.listingSnapshot,
    amount: order.amount,
    status: order.status,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
  };
}

function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
}

function monthLabels(now: Date): string[] {
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1),
    );
    return date.toISOString().slice(0, 7);
  });
}

const getUserDashboard = async (
  user: AuthenticatedUser,
): Promise<UserDashboard> => {
  if (user.role !== 'user') {
    throw ApiError.forbidden('Buyer dashboard access is required.');
  }
  const dashboard = await repository.getUserDashboard(user.id);
  return {
    ...dashboard.totals,
    wishlistCount: dashboard.wishlistCount,
    recentOrders: dashboard.recentOrders.map(toDashboardOrder),
    recentReviews: dashboard.recentReviews.map(
      (review): DashboardReview => ({
        id: review._id.toHexString(),
        orderId: review.orderId.toString(),
        orderNumber: review.orderNumber,
        listingSnapshot: review.listingSnapshot,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
      }),
    ),
  };
};

const getSellerDashboard = async (
  user: AuthenticatedUser,
): Promise<SellerDashboard> => {
  if (user.role !== 'seller' || user.sellerStatus !== 'approved') {
    throw ApiError.forbidden('Approved seller dashboard access is required.');
  }
  const now = new Date();
  const dashboard = await repository.getSellerDashboard(
    user.id,
    monthStart(now),
  );
  const months = monthLabels(now);
  const monthlyOrders = new Map(
    dashboard.monthlyOrders.map((entry) => [entry.month, entry.count]),
  );
  const monthlyRevenue = new Map(
    dashboard.monthlyRevenue.map((entry) => [entry.month, entry.revenue]),
  );
  const listings = {
    approved: 0,
    pending: 0,
    sold: 0,
    rejected: 0,
  };
  for (const entry of dashboard.listingStatuses) {
    if (entry._id === 'approved') {
      listings.approved = entry.count;
    } else if (entry._id === 'pending') {
      listings.pending = entry.count;
    } else if (entry._id === 'sold') {
      listings.sold = entry.count;
    } else if (entry._id === 'rejected') {
      listings.rejected = entry.count;
    }
  }

  return {
    listings,
    ordersReceived: dashboard.orderTotals.ordersReceived,
    revenue: dashboard.revenue,
    pendingShipments: dashboard.orderTotals.pendingShipments,
    recentOrders: dashboard.recentOrders.map(toDashboardOrder),
    monthlyRevenue: months.map((month) => ({
      month,
      revenue: monthlyRevenue.get(month) ?? 0,
    })),
    monthlyOrders: months.map((month) => ({
      month,
      count: monthlyOrders.get(month) ?? 0,
    })),
    statusDistribution: dashboard.statusDistribution.map((entry) => ({
      status: entry._id,
      count: entry.count,
    })),
    topListingsByViews: dashboard.topListings.map((listing) => {
      if (!listing._id) {
        throw new ApiError(500, 'INTERNAL', 'Listing details are incomplete.');
      }
      return {
        id: listing._id.toHexString(),
        title: listing.title,
        views: listing.views,
      };
    }),
  };
};

const getAdminDashboard = async (user: AuthenticatedUser): Promise<AdminDashboard> => {
  if (user.role !== 'admin') throw ApiError.forbidden('Admin dashboard access is required.');
  const now = new Date();
  return repository.getAdminDashboard(monthStart(now));
};

export default { getUserDashboard, getSellerDashboard, getAdminDashboard };
