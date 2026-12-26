export const REVIEW_STATUSES = ['Pending', 'Approved', 'Rejected'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface ReviewEntity {
  id: string;
  pizzaId: string;
  userId: string;
  authorName: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  moderationNote: string;
  moderatedBy: string | null;
  moderatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicReviewDTO {
  id: string;
  pizzaId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: Date;
}

export interface MyReviewDTO {
  id: string;
  pizzaId: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  moderationNote: string;
  moderatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminReviewDTO {
  id: string;
  pizzaId: string;
  pizzaName: string;
  authorName: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  comment: string;
  status: ReviewStatus;
  moderationNote: string;
  moderatedBy: string | null;
  moderatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PizzaRatingBreakdown {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

export interface PizzaRatingSummary {
  averageRating: number;
  reviewCount: number;
  ratingBreakdown: PizzaRatingBreakdown;
}

export interface CompactPizzaRatingSummary {
  averageRating: number;
  reviewCount: number;
}

export interface EligibleOrderForReview {
  orderId: string;
  orderNumber: string;
  deliveredAt: Date;
}
