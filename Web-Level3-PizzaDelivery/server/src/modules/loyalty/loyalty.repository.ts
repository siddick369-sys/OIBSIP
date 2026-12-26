import type { ClientSession } from 'mongoose';
import type {
  LoyaltyRewardEntity,
  LoyaltyTransactionEntity,
  LoyaltyTransactionType,
} from './loyalty.types';
import { LoyaltyRewardModel } from './models/loyaltyReward.model';
import { LoyaltyTransactionModel } from './models/loyaltyTransaction.model';

export interface LoyaltyAccountBalanceStats {
  balancePoints: number;
  lifetimeEarnedPoints: number;
  lifetimeReversedPoints: number;
}

export interface LoyaltyRepository {
  createTransaction(
    input: Omit<LoyaltyTransactionEntity, 'id' | 'createdAt'>,
  ): Promise<LoyaltyTransactionEntity>;
  findTransactionByIdempotencyKey(idempotencyKey: string): Promise<LoyaltyTransactionEntity | null>;
  findTransactionByOrderAndType(
    orderId: string,
    type: LoyaltyTransactionType,
  ): Promise<LoyaltyTransactionEntity | null>;
  getAccountBalanceStats(userId: string): Promise<LoyaltyAccountBalanceStats>;
  listUserTransactions(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: LoyaltyTransactionEntity[]; total: number }>;

  listRewards(onlyActive?: boolean): Promise<LoyaltyRewardEntity[]>;
  countRewards(): Promise<number>;
  findRewardById(rewardId: string): Promise<LoyaltyRewardEntity | null>;
  createReward(
    input: Omit<LoyaltyRewardEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<LoyaltyRewardEntity>;
  updateReward(
    rewardId: string,
    patch: Partial<Omit<LoyaltyRewardEntity, 'id' | 'code' | 'createdAt' | 'updatedAt'>>,
  ): Promise<LoyaltyRewardEntity | null>;
}

function mapTransaction(doc: {
  _id: unknown;
  userId: string;
  type: LoyaltyTransactionType;
  points: number;
  orderId: string | null;
  orderNumber: string | null;
  idempotencyKey: string;
  description: string;
  actorUserId: string | null;
  createdAt: Date;
}): LoyaltyTransactionEntity {
  return {
    id: String(doc._id),
    userId: doc.userId,
    type: doc.type,
    points: doc.points,
    orderId: doc.orderId ?? null,
    orderNumber: doc.orderNumber ?? null,
    idempotencyKey: doc.idempotencyKey,
    description: doc.description,
    actorUserId: doc.actorUserId ?? null,
    createdAt: doc.createdAt,
  };
}

function mapReward(doc: {
  _id: unknown;
  code: string;
  title: string;
  description: string;
  pointsRequired: number;
  isActive: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}): LoyaltyRewardEntity {
  return {
    id: String(doc._id),
    code: doc.code,
    title: doc.title,
    description: doc.description,
    pointsRequired: doc.pointsRequired,
    isActive: doc.isActive,
    displayOrder: doc.displayOrder,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongooseLoyaltyRepository implements LoyaltyRepository {
  constructor(private readonly session: ClientSession | null = null) {}

  async createTransaction(
    input: Omit<LoyaltyTransactionEntity, 'id' | 'createdAt'>,
  ): Promise<LoyaltyTransactionEntity> {
    const [doc] = await LoyaltyTransactionModel.create([input], {
      session: this.session ?? undefined,
    });
    return mapTransaction(doc);
  }

  async findTransactionByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<LoyaltyTransactionEntity | null> {
    const doc = await LoyaltyTransactionModel.findOne({ idempotencyKey })
      .session(this.session)
      .lean();
    return doc ? mapTransaction(doc) : null;
  }

  async findTransactionByOrderAndType(
    orderId: string,
    type: LoyaltyTransactionType,
  ): Promise<LoyaltyTransactionEntity | null> {
    const doc = await LoyaltyTransactionModel.findOne({ orderId, type })
      .session(this.session)
      .lean();
    return doc ? mapTransaction(doc) : null;
  }

  async getAccountBalanceStats(userId: string): Promise<LoyaltyAccountBalanceStats> {
    const agg = LoyaltyTransactionModel.aggregate<{
      _id: null;
      balancePoints: number;
      lifetimeEarnedPoints: number;
      lifetimeReversedPoints: number;
    }>([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          balancePoints: { $sum: '$points' },
          lifetimeEarnedPoints: {
            $sum: { $cond: [{ $eq: ['$type', 'EARN'] }, '$points', 0] },
          },
          lifetimeReversedPoints: {
            $sum: {
              $cond: [{ $eq: ['$type', 'REVERSAL'] }, { $abs: '$points' }, 0],
            },
          },
        },
      },
    ]);
    if (this.session) {
      agg.session(this.session);
    }
    const [row] = await agg.exec();
    return {
      balancePoints: row?.balancePoints ?? 0,
      lifetimeEarnedPoints: row?.lifetimeEarnedPoints ?? 0,
      lifetimeReversedPoints: row?.lifetimeReversedPoints ?? 0,
    };
  }

  async listUserTransactions(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: LoyaltyTransactionEntity[]; total: number }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 50);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      LoyaltyTransactionModel.find({ userId })
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(safeLimit)
        .session(this.session)
        .lean(),
      LoyaltyTransactionModel.countDocuments({ userId }).session(this.session),
    ]);

    return {
      items: docs.map(mapTransaction),
      total,
    };
  }

  async listRewards(onlyActive = false): Promise<LoyaltyRewardEntity[]> {
    const query = onlyActive ? { isActive: true } : {};
    const docs = await LoyaltyRewardModel.find(query)
      .sort({ displayOrder: 1, pointsRequired: 1, title: 1 })
      .session(this.session)
      .lean();
    return docs.map(mapReward);
  }

  async countRewards(): Promise<number> {
    return LoyaltyRewardModel.countDocuments({}).session(this.session);
  }

  async findRewardById(rewardId: string): Promise<LoyaltyRewardEntity | null> {
    const doc = await LoyaltyRewardModel.findById(rewardId).session(this.session).lean();
    return doc ? mapReward(doc) : null;
  }

  async createReward(
    input: Omit<LoyaltyRewardEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<LoyaltyRewardEntity> {
    const [doc] = await LoyaltyRewardModel.create([input], {
      session: this.session ?? undefined,
    });
    return mapReward(doc);
  }

  async updateReward(
    rewardId: string,
    patch: Partial<Omit<LoyaltyRewardEntity, 'id' | 'code' | 'createdAt' | 'updatedAt'>>,
  ): Promise<LoyaltyRewardEntity | null> {
    const doc = await LoyaltyRewardModel.findByIdAndUpdate(
      rewardId,
      { $set: patch },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapReward(doc) : null;
  }
}
