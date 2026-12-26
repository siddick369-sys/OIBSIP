import { apiRequest } from './apiClient';
import type {
  AdminReview,
  CompactPizzaRatingSummary,
  EligibleOrderForReview,
  MyReview,
  PizzaRatingSummary,
  PublicReview,
  ReviewStatus,
} from '../types/api';

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const reviewService = {
  async getPizzaSummaries(signal?: AbortSignal): Promise<Record<string, CompactPizzaRatingSummary>> {
    const res = await apiRequest<{
      success: boolean;
      summaries: Record<string, CompactPizzaRatingSummary>;
    }>('/reviews/summaries', { signal });
    return res.summaries;
  },

  async getPublicPizzaReviews(
    pizzaId: string,
    page = 1,
    limit = 10,
    signal?: AbortSignal,
  ): Promise<{
    summary: PizzaRatingSummary;
    reviews: PublicReview[];
    pagination: PaginationMeta;
  }> {
    const res = await apiRequest<{
      success: boolean;
      summary: PizzaRatingSummary;
      reviews: PublicReview[];
      pagination: PaginationMeta;
    }>(`/reviews/pizza/${encodeURIComponent(pizzaId)}?page=${page}&limit=${limit}`, { signal });
    return {
      summary: res.summary,
      reviews: res.reviews,
      pagination: res.pagination,
    };
  },

  async getEligibility(
    pizzaId: string,
    signal?: AbortSignal,
  ): Promise<{
    eligibleOrders: EligibleOrderForReview[];
    existingReviews: MyReview[];
  }> {
    const res = await apiRequest<{
      success: boolean;
      eligibleOrders: EligibleOrderForReview[];
      existingReviews: MyReview[];
    }>(`/reviews/pizza/${encodeURIComponent(pizzaId)}/eligibility`, { signal });
    return {
      eligibleOrders: res.eligibleOrders,
      existingReviews: res.existingReviews,
    };
  },

  async createReview(payload: {
    pizzaId: string;
    orderId: string;
    rating: number;
    comment: string;
  }): Promise<MyReview> {
    const res = await apiRequest<{ success: boolean; review: MyReview }>('/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.review;
  },

  async updateOwnReview(
    reviewId: string,
    payload: { rating?: number; comment?: string },
  ): Promise<MyReview> {
    const res = await apiRequest<{ success: boolean; review: MyReview }>(
      `/reviews/${encodeURIComponent(reviewId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
    return res.review;
  },

  async getAdminReviews(
    status?: ReviewStatus,
    page = 1,
    limit = 20,
    signal?: AbortSignal,
  ): Promise<{
    reviews: AdminReview[];
    pagination: PaginationMeta;
  }> {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (status) params.set('status', status);
    const res = await apiRequest<{
      success: boolean;
      reviews: AdminReview[];
      pagination: PaginationMeta;
    }>(`/admin/reviews?${params.toString()}`, { signal });
    return {
      reviews: res.reviews,
      pagination: res.pagination,
    };
  },

  async moderateAdminReview(
    reviewId: string,
    payload: { status: 'Approved' | 'Rejected'; moderationNote: string },
  ): Promise<AdminReview> {
    const res = await apiRequest<{ success: boolean; review: AdminReview }>(
      `/admin/reviews/${encodeURIComponent(reviewId)}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
    return res.review;
  },
};
