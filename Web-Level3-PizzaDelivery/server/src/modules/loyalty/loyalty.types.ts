export const LOYALTY_TRANSACTION_TYPES = ['EARN', 'REDEEM', 'REVERSAL', 'ADJUSTMENT'] as const;

export type LoyaltyTransactionType = (typeof LOYALTY_TRANSACTION_TYPES)[number];

export interface LoyaltyPolicy {
  pointsPerUnit: number;
  inrPerUnit: number;
  minOrderSubtotalInr: number;
  redemptionSupported: boolean;
}

export const DEFAULT_LOYALTY_POLICY: LoyaltyPolicy = {
  pointsPerUnit: 1,
  inrPerUnit: 10,
  minOrderSubtotalInr: 10,
  redemptionSupported: false,
};

export interface LoyaltyTransactionEntity {
  id: string;
  userId: string;
  type: LoyaltyTransactionType;
  points: number;
  orderId: string | null;
  orderNumber: string | null;
  idempotencyKey: string;
  description: string;
  actorUserId: string | null;
  createdAt: Date;
}

export interface SafeLoyaltyTransactionDTO {
  id: string;
  type: LoyaltyTransactionType;
  points: number;
  orderId: string | null;
  orderNumber: string | null;
  description: string;
  createdAt: Date;
}

export interface LoyaltyRewardEntity {
  id: string;
  code: string;
  title: string;
  description: string;
  pointsRequired: number;
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeLoyaltyRewardDTO {
  id: string;
  code: string;
  title: string;
  description: string;
  pointsRequired: number;
  eligible: boolean;
  pointsNeeded: number;
}

export interface LoyaltyAccountSummaryDTO {
  balancePoints: number;
  lifetimeEarnedPoints: number;
  lifetimeReversedPoints: number;
  rewardsCount: number;
  policy: LoyaltyPolicy;
}

export interface LoyaltyTransactionsPageDTO {
  transactions: SafeLoyaltyTransactionDTO[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
