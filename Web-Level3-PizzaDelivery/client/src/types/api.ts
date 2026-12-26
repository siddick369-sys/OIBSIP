export type UserRole = 'customer' | 'admin';

export type Permission =
  | 'orders:read_own'
  | 'orders:create'
  | 'profile:manage_own'
  | 'admin:dashboard'
  | 'admin:catalog'
  | 'admin:inventory'
  | 'admin:orders'
  | 'admin:settings';

export interface SafeUserDTO {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isEmailVerified: boolean;
  permissions: readonly Permission[];
}

export type IngredientCategory = 'base' | 'sauce' | 'cheese' | 'vegetable' | 'meat';
export type IngredientUnit = 'pcs' | 'g' | 'ml' | 'kg' | 'l';

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
}

export interface CatalogIngredient {
  id: string;
  name: string;
  slug: string;
  category: IngredientCategory;
  description: string;
  priceInr: number;
  unit: IngredientUnit;
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface PizzaRecipeItem {
  ingredientId: string;
  quantity: number;
}

export interface CatalogPizza {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  categorySlug: string;
  priceInr: number;
  imageUrl: string;
  recipeIngredients: PizzaRecipeItem[];
  isFeatured: boolean;
  isActive: boolean;
}

export type BackendOrderStatus =
  | 'Pending Payment'
  | 'Received'
  | 'In Kitchen'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Failed';

export type BackendPaymentStatus = 'Pending' | 'Paid (Test Mode)' | 'Failed' | 'Cancelled';

export interface OrderIngredientSnapshot {
  ingredientId: string;
  name: string;
  category: IngredientCategory;
  unitPriceInr: number;
  quantityPerPizza: number;
}

export interface OrderItemSnapshot {
  itemType: 'catalog' | 'custom';
  pizzaId: string | null;
  name: string;
  description: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
  ingredientSnapshots: OrderIngredientSnapshot[];
}

export interface OrderPaymentSnapshot {
  provider: 'Razorpay';
  mode: 'TEST';
  currency: 'INR';
  status: BackendPaymentStatus;
  amountInr: number;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  verifiedByBackend: boolean;
  verifiedAt: string | null;
  needsReconciliation?: boolean;
  finalizationError?: string | null;
}

export interface OrderStatusHistoryEntry {
  status: BackendOrderStatus;
  changedAt: string;
  changedBy: string | null;
  note: string;
}

export interface BackendOrder {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  phone: string;
  deliveryAddress: string;
  items: OrderItemSnapshot[];
  subtotalInr: number;
  deliveryFeeInr: number;
  totalInr: number;
  status: BackendOrderStatus;
  statusHistory: OrderStatusHistoryEntry[];
  payment: OrderPaymentSnapshot;
  inventoryDeducted: boolean;
  idempotencyKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OrderItemInput =
  | {
      itemType: 'catalog';
      pizzaId: string;
      quantity: number;
    }
  | {
      itemType: 'custom';
      baseId: string;
      sauceId: string;
      cheeseId: string;
      vegetableIds: string[];
      quantity: number;
    };

export interface CartQuote {
  items: OrderItemSnapshot[];
  subtotalInr: number;
  deliveryFeeInr: number;
  totalInr: number;
  currency: 'INR';
}

export interface CreateOrderPayload {
  customerName: string;
  phone: string;
  deliveryAddress: string;
  items: OrderItemInput[];
  idempotencyKey?: string;
}

export interface RazorpayOrderDetails {
  razorpayOrderId: string;
  amountPaise: number;
  currency: 'INR';
  receipt: string;
  status: string;
  mode: 'TEST';
  keyId: string | null;
}

export interface VerifyRazorpayPaymentPayload {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export type StockMovementType =
  | 'Restock'
  | 'Manual Adjustment'
  | 'Order Deduction'
  | 'Order Cancellation Reversal';

export type AvailabilityStatus = 'available' | 'low_stock' | 'out_of_stock';

export interface StockMovementEntity {
  id: string;
  ingredientId: string;
  ingredientName: string;
  type: StockMovementType;
  previousQuantity: number;
  delta: number;
  newQuantity: number;
  unit: IngredientUnit;
  reason: string;
  orderId: string | null;
  actorUserId: string | null;
  idempotencyKey: string | null;
  createdAt: string;
}

export interface LowStockAlert {
  ingredientId: string;
  ingredientName: string;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: IngredientUnit;
  status: AvailabilityStatus;
}

export const VALID_ORDER_TRANSITIONS: Record<BackendOrderStatus, readonly BackendOrderStatus[]> = {
  'Pending Payment': ['Failed', 'Cancelled'],
  Received: ['In Kitchen', 'Cancelled'],
  'In Kitchen': ['Out for Delivery', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
  Failed: [],
};

export type LoyaltyTransactionType = 'EARN' | 'REDEEM' | 'REVERSAL' | 'ADJUSTMENT';

export interface LoyaltyPolicy {
  pointsPerUnit: number;
  inrPerUnit: number;
  minOrderSubtotalInr: number;
  redemptionSupported: boolean;
}

export interface LoyaltyAccountSummary {
  balancePoints: number;
  lifetimeEarnedPoints: number;
  lifetimeReversedPoints: number;
  rewardsCount: number;
  policy: LoyaltyPolicy;
}

export interface LoyaltyTransaction {
  id: string;
  type: LoyaltyTransactionType;
  points: number;
  orderId: string | null;
  orderNumber: string | null;
  description: string;
  createdAt: string;
}

export interface LoyaltyReward {
  id: string;
  code: string;
  title: string;
  description: string;
  pointsRequired: number;
  eligible: boolean;
  pointsNeeded: number;
}

export interface LoyaltyTransactionsPage {
  transactions: LoyaltyTransaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type ReviewStatus = 'Pending' | 'Approved' | 'Rejected';

export interface PublicReview {
  id: string;
  pizzaId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface MyReview {
  id: string;
  pizzaId: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  moderationNote: string;
  moderatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReview extends MyReview {
  pizzaName: string;
  authorName: string;
  moderatedBy: string | null;
}

export interface PizzaRatingSummary {
  averageRating: number;
  reviewCount: number;
  ratingBreakdown: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface CompactPizzaRatingSummary {
  averageRating: number;
  reviewCount: number;
}

export interface EligibleOrderForReview {
  orderId: string;
  orderNumber: string;
  deliveredAt: string;
}

