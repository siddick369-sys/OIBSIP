import { AppError } from '../../common/errors/AppError';
import { isDuplicateKeyOnField, isMongoDuplicateKeyError } from '../../common/errors/mongoErrors';
import type { LoyaltyRepository } from './loyalty.repository';
import {
  DEFAULT_LOYALTY_POLICY,
  type LoyaltyAccountSummaryDTO,
  type LoyaltyPolicy,
  type LoyaltyRewardEntity,
  type LoyaltyTransactionEntity,
  type LoyaltyTransactionsPageDTO,
  type SafeLoyaltyRewardDTO,
  type SafeLoyaltyTransactionDTO,
} from './loyalty.types';
import type { CreateLoyaltyRewardInput, UpdateLoyaltyRewardInput } from './loyalty.validators';

export const DEFAULT_REWARDS: ReadonlyArray<
  Omit<LoyaltyRewardEntity, 'id' | 'createdAt' | 'updatedAt'>
> = [
  {
    code: 'garlic-breadsticks',
    title: 'Herb Garlic Breadsticks',
    description: 'Complimentary oven-baked garlic breadsticks on a future visit.',
    pointsRequired: 100,
    isActive: true,
    displayOrder: 1,
  },
  {
    code: 'margherita-classic',
    title: 'Margherita Classica Tier',
    description: 'Eligible for a complimentary Classic Margherita reward voucher.',
    pointsRequired: 250,
    isActive: true,
    displayOrder: 2,
  },
  {
    code: 'artisan-feast-voucher',
    title: 'Artisan Signature Voucher',
    description: 'Eligible for a complimentary Signature Artisan Pizza reward voucher.',
    pointsRequired: 500,
    isActive: true,
    displayOrder: 3,
  },
];

export function calculateEarnPoints(
  subtotalInr: number,
  policy: LoyaltyPolicy = DEFAULT_LOYALTY_POLICY,
): number {
  if (!Number.isFinite(subtotalInr) || subtotalInr < policy.minOrderSubtotalInr) {
    return 0;
  }
  const units = Math.floor(subtotalInr / policy.inrPerUnit);
  const points = units * policy.pointsPerUnit;
  return Number.isInteger(points) && points > 0 ? points : 0;
}

function toSafeTransactionDTO(tx: LoyaltyTransactionEntity): SafeLoyaltyTransactionDTO {
  return {
    id: tx.id,
    type: tx.type,
    points: tx.points,
    orderId: tx.orderId,
    orderNumber: tx.orderNumber,
    description: tx.description,
    createdAt: tx.createdAt,
  };
}

function toSafeRewardDTO(reward: LoyaltyRewardEntity, balancePoints: number): SafeLoyaltyRewardDTO {
  return {
    id: reward.id,
    code: reward.code,
    title: reward.title,
    description: reward.description,
    pointsRequired: reward.pointsRequired,
    eligible: balancePoints >= reward.pointsRequired,
    pointsNeeded: Math.max(0, reward.pointsRequired - balancePoints),
  };
}

export class LoyaltyService {
  constructor(
    private readonly loyaltyRepo: LoyaltyRepository,
    private readonly policy: LoyaltyPolicy = DEFAULT_LOYALTY_POLICY,
  ) {}

  async awardForPaidOrder(
    order: { id: string; orderNumber: string; userId: string; subtotalInr: number },
    actorUserId: string,
  ): Promise<LoyaltyTransactionEntity | null> {
    const points = calculateEarnPoints(order.subtotalInr, this.policy);
    if (points <= 0) {
      return null;
    }

    const idempotencyKey = `EARN:${order.id}`;
    const existing = await this.loyaltyRepo.findTransactionByIdempotencyKey(idempotencyKey);
    if (existing) {
      return existing;
    }

    try {
      return await this.loyaltyRepo.createTransaction({
        userId: order.userId,
        type: 'EARN',
        points,
        orderId: order.id,
        orderNumber: order.orderNumber,
        idempotencyKey,
        description: `Earned ${points} pts from paid order ${order.orderNumber}`,
        actorUserId,
      });
    } catch (err) {
      if (isMongoDuplicateKeyError(err) && isDuplicateKeyOnField(err, 'idempotencyKey')) {
        const duplicate = await this.loyaltyRepo.findTransactionByIdempotencyKey(idempotencyKey);
        if (duplicate) {
          return duplicate;
        }
      }
      throw err;
    }
  }

  async reverseForCancelledOrder(
    order: { id: string; orderNumber: string; userId: string },
    actorUserId: string,
    reason?: string,
  ): Promise<LoyaltyTransactionEntity | null> {
    const earned = await this.loyaltyRepo.findTransactionByOrderAndType(order.id, 'EARN');
    if (!earned || earned.points <= 0) {
      return null;
    }

    const reversalKey = `REVERSAL:${order.id}`;
    const existingReversal = await this.loyaltyRepo.findTransactionByIdempotencyKey(reversalKey);
    if (existingReversal) {
      return existingReversal;
    }

    const stats = await this.loyaltyRepo.getAccountBalanceStats(order.userId);
    if (stats.balancePoints < earned.points) {
      throw new AppError(
        'Cannot reverse loyalty points: resulting balance would be negative',
        409,
        'LOYALTY_NEGATIVE_BALANCE',
      );
    }

    const noteSuffix = reason?.trim() ? `: ${reason.trim().slice(0, 120)}` : '';
    try {
      return await this.loyaltyRepo.createTransaction({
        userId: order.userId,
        type: 'REVERSAL',
        points: -earned.points,
        orderId: order.id,
        orderNumber: order.orderNumber,
        idempotencyKey: reversalKey,
        description: `Reversed ${earned.points} pts for cancelled order ${order.orderNumber}${noteSuffix}`,
        actorUserId,
      });
    } catch (err) {
      if (isMongoDuplicateKeyError(err) && isDuplicateKeyOnField(err, 'idempotencyKey')) {
        const duplicate = await this.loyaltyRepo.findTransactionByIdempotencyKey(reversalKey);
        if (duplicate) {
          return duplicate;
        }
      }
      throw err;
    }
  }

  async getCustomerSummary(userId: string): Promise<LoyaltyAccountSummaryDTO> {
    await this.ensureDefaultRewardsSeeded();
    const [stats, activeRewards] = await Promise.all([
      this.loyaltyRepo.getAccountBalanceStats(userId),
      this.loyaltyRepo.listRewards(true),
    ]);

    return {
      balancePoints: Math.max(0, stats.balancePoints),
      lifetimeEarnedPoints: stats.lifetimeEarnedPoints,
      lifetimeReversedPoints: stats.lifetimeReversedPoints,
      rewardsCount: activeRewards.length,
      policy: { ...this.policy },
    };
  }

  async listCustomerTransactions(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<LoyaltyTransactionsPageDTO> {
    const safePage = Math.max(1, Math.trunc(page));
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 50);
    const { items, total } = await this.loyaltyRepo.listUserTransactions(
      userId,
      safePage,
      safeLimit,
    );

    return {
      transactions: items.map(toSafeTransactionDTO),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
      },
    };
  }

  async listCustomerRewards(userId: string): Promise<{
    rewards: SafeLoyaltyRewardDTO[];
    balancePoints: number;
    redemptionSupported: boolean;
  }> {
    await this.ensureDefaultRewardsSeeded();
    const [stats, rewards] = await Promise.all([
      this.loyaltyRepo.getAccountBalanceStats(userId),
      this.loyaltyRepo.listRewards(true),
    ]);
    const balancePoints = Math.max(0, stats.balancePoints);

    return {
      rewards: rewards.map((r) => toSafeRewardDTO(r, balancePoints)),
      balancePoints,
      redemptionSupported: this.policy.redemptionSupported,
    };
  }

  async listAdminRewards(): Promise<LoyaltyRewardEntity[]> {
    await this.ensureDefaultRewardsSeeded();
    return this.loyaltyRepo.listRewards(false);
  }

  async createAdminReward(input: CreateLoyaltyRewardInput): Promise<LoyaltyRewardEntity> {
    try {
      return await this.loyaltyRepo.createReward({
        code: input.code.toLowerCase(),
        title: input.title,
        description: input.description,
        pointsRequired: input.pointsRequired,
        isActive: input.isActive,
        displayOrder: input.displayOrder,
      });
    } catch (err) {
      if (isDuplicateKeyOnField(err, 'code')) {
        throw new AppError(
          `Loyalty reward code "${input.code}" already exists`,
          409,
          'REWARD_CODE_EXISTS',
        );
      }
      throw err;
    }
  }

  async updateAdminReward(
    rewardId: string,
    input: UpdateLoyaltyRewardInput,
  ): Promise<LoyaltyRewardEntity> {
    const updated = await this.loyaltyRepo.updateReward(rewardId, input);
    if (!updated) {
      throw new AppError('Loyalty reward not found', 404, 'REWARD_NOT_FOUND');
    }
    return updated;
  }

  private async ensureDefaultRewardsSeeded(): Promise<void> {
    const count = await this.loyaltyRepo.countRewards();
    if (count > 0) {
      return;
    }
    for (const reward of DEFAULT_REWARDS) {
      try {
        await this.loyaltyRepo.createReward(reward);
      } catch (err) {
        if (!isMongoDuplicateKeyError(err)) {
          throw err;
        }
      }
    }
  }
}
