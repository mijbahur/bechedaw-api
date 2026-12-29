import type {
  OrderListingSnapshot,
  OrderStatus,
  PaymentStatus,
} from '../orders/orders.model.ts';

export type DashboardOrder = {
  id: string;
  orderNumber: string;
  listingSnapshot: OrderListingSnapshot;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: Date;
};

export type DashboardReview = {
  id: string;
  orderId: string;
  orderNumber: string;
  listingSnapshot: OrderListingSnapshot;
  rating: number;
  comment: string;
  createdAt: Date;
};

export type UserDashboard = {
  totalOrders: number;
  totalSpent: number;
  wishlistCount: number;
  recentOrders: DashboardOrder[];
  recentReviews: DashboardReview[];
};

export type SellerDashboard = {
  listings: {
    approved: number;
    pending: number;
    sold: number;
    rejected: number;
  };
  ordersReceived: number;
  revenue: number;
  pendingShipments: number;
  recentOrders: DashboardOrder[];
  monthlyRevenue: { month: string; revenue: number }[];
  monthlyOrders: { month: string; count: number }[];
  statusDistribution: { status: string; count: number }[];
  topListingsByViews: { id: string; title: string; views: number }[];
};

export type AdminDashboard = {
  users: number;
  sellers: number;
  pendingSellerApplications: number;
  listings: { active: number; pending: number; sold: number };
  orders: number;
  revenue: number;
  monthlyListings: { month: string; count: number }[];
  monthlyOrders: { month: string; count: number }[];
};
