import { apiRequest } from './apiClient';
import type {
  LoyaltyAccountSummary,
  LoyaltyReward,
  LoyaltyTransactionsPage,
} from '../types/api';

interface SummaryResponse {
  success: boolean;
  summary: LoyaltyAccountSummary;
}

interface TransactionsResponse extends LoyaltyTransactionsPage {
  success: boolean;
}

interface RewardsResponse {
  success: boolean;
  rewards: LoyaltyReward[];
  balancePoints: number;
  redemptionSupported: boolean;
}

export const loyaltyService = {
  async getSummary(signal?: AbortSignal): Promise<LoyaltyAccountSummary> {
    const res = await apiRequest<SummaryResponse>('/loyalty/summary', { signal });
    return res.summary;
  },

  async getTransactions(
    page = 1,
    limit = 10,
    signal?: AbortSignal,
  ): Promise<LoyaltyTransactionsPage> {
    const res = await apiRequest<TransactionsResponse>(
      `/loyalty/transactions?page=${encodeURIComponent(page)}&limit=${encodeURIComponent(limit)}`,
      { signal },
    );
    return {
      transactions: res.transactions,
      pagination: res.pagination,
    };
  },

  async getRewards(signal?: AbortSignal): Promise<{
    rewards: LoyaltyReward[];
    balancePoints: number;
    redemptionSupported: boolean;
  }> {
    const res = await apiRequest<RewardsResponse>('/loyalty/rewards', { signal });
    return {
      rewards: res.rewards,
      balancePoints: res.balancePoints,
      redemptionSupported: res.redemptionSupported,
    };
  },
};
