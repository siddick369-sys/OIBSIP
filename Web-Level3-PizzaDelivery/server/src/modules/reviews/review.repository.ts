import type { ClientSession } from 'mongoose';
import { ReviewModel } from './models/review.model';
import type {
  CompactPizzaRatingSummary,
  PizzaRatingBreakdown,
  PizzaRatingSummary,
  ReviewEntity,
  ReviewStatus,
} from './review.types';

export interface ReviewRepository {
  create(
    input: Omit<
      ReviewEntity,
      'id' | 'status' | 'moderationNote' | 'moderatedBy' | 'moderatedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<ReviewEntity>;
  findById(reviewId: string): Promise<ReviewEntity | null>;
  findByUserOrderPizza(
    userId: string,
    orderId: string,
    pizzaId: string,
  ): Promise<ReviewEntity | null>;
  listPublicByPizza(
    pizzaId: string,
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }>;
  listByUser(
    userId: string,
    page: number,
    limit: number,
    pizzaId?: string,
  ): Promise<{ items: ReviewEntity[]; total: number }>;
  listAdmin(
    filter: { status?: ReviewStatus },
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }>;
  updateOwnContent(
    reviewId: string,
    userId: string,
    patch: { rating?: number; comment?: string },
  ): Promise<ReviewEntity | null>;
  moderate(
    reviewId: string,
    patch: {
      status: 'Approved' | 'Rejected';
      moderationNote: string;
      moderatedBy: string;
      moderatedAt: Date;
    },
  ): Promise<ReviewEntity | null>;
  getPizzaRatingSummary(pizzaId: string): Promise<PizzaRatingSummary>;
  getAllPizzaRatingSummaries(): Promise<Record<string, CompactPizzaRatingSummary>>;
}

function mapReview(doc: {
  _id: unknown;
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
}): ReviewEntity {
  return {
    id: String(doc._id),
    pizzaId: doc.pizzaId,
    userId: doc.userId,
    authorName: doc.authorName,
    orderId: doc.orderId,
    orderNumber: doc.orderNumber,
    rating: doc.rating,
    comment: doc.comment ?? '',
    status: doc.status,
    moderationNote: doc.moderationNote ?? '',
    moderatedBy: doc.moderatedBy ?? null,
    moderatedAt: doc.moderatedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongooseReviewRepository implements ReviewRepository {
  constructor(private readonly session: ClientSession | null = null) {}

  async create(
    input: Omit<
      ReviewEntity,
      'id' | 'status' | 'moderationNote' | 'moderatedBy' | 'moderatedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<ReviewEntity> {
    const [doc] = await ReviewModel.create(
      [
        {
          ...input,
          status: 'Pending',
          moderationNote: '',
          moderatedBy: null,
          moderatedAt: null,
        },
      ],
      { session: this.session ?? undefined },
    );
    return mapReview(doc);
  }

  async findById(reviewId: string): Promise<ReviewEntity | null> {
    const doc = await ReviewModel.findById(reviewId).session(this.session).lean();
    return doc ? mapReview(doc) : null;
  }

  async findByUserOrderPizza(
    userId: string,
    orderId: string,
    pizzaId: string,
  ): Promise<ReviewEntity | null> {
    const doc = await ReviewModel.findOne({ userId, orderId, pizzaId })
      .session(this.session)
      .lean();
    return doc ? mapReview(doc) : null;
  }

  async listPublicByPizza(
    pizzaId: string,
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 50);
    const skip = (safePage - 1) * safeLimit;
    const query = { pizzaId, status: 'Approved' as const };

    const [docs, total] = await Promise.all([
      ReviewModel.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(safeLimit)
        .session(this.session)
        .lean(),
      ReviewModel.countDocuments(query).session(this.session),
    ]);

    return { items: docs.map(mapReview), total };
  }

  async listByUser(
    userId: string,
    page: number,
    limit: number,
    pizzaId?: string,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 50);
    const skip = (safePage - 1) * safeLimit;
    const query: Record<string, unknown> = { userId };
    if (pizzaId) query.pizzaId = pizzaId;

    const [docs, total] = await Promise.all([
      ReviewModel.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(safeLimit)
        .session(this.session)
        .lean(),
      ReviewModel.countDocuments(query).session(this.session),
    ]);

    return { items: docs.map(mapReview), total };
  }

  async listAdmin(
    filter: { status?: ReviewStatus },
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 50);
    const skip = (safePage - 1) * safeLimit;
    const query: Record<string, unknown> = {};
    if (filter.status) query.status = filter.status;

    const [docs, total] = await Promise.all([
      ReviewModel.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(safeLimit)
        .session(this.session)
        .lean(),
      ReviewModel.countDocuments(query).session(this.session),
    ]);

    return { items: docs.map(mapReview), total };
  }

  async updateOwnContent(
    reviewId: string,
    userId: string,
    patch: { rating?: number; comment?: string },
  ): Promise<ReviewEntity | null> {
    const setPayload: Record<string, unknown> = {
      status: 'Pending',
      moderationNote: '',
      moderatedBy: null,
      moderatedAt: null,
    };
    if (patch.rating !== undefined) setPayload.rating = patch.rating;
    if (patch.comment !== undefined) setPayload.comment = patch.comment;

    const doc = await ReviewModel.findOneAndUpdate(
      { _id: reviewId, userId },
      { $set: setPayload },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapReview(doc) : null;
  }

  async moderate(
    reviewId: string,
    patch: {
      status: 'Approved' | 'Rejected';
      moderationNote: string;
      moderatedBy: string;
      moderatedAt: Date;
    },
  ): Promise<ReviewEntity | null> {
    const doc = await ReviewModel.findByIdAndUpdate(
      reviewId,
      { $set: patch },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapReview(doc) : null;
  }

  async getPizzaRatingSummary(pizzaId: string): Promise<PizzaRatingSummary> {
    const agg = ReviewModel.aggregate<{
      _id: number;
      count: number;
    }>([
      { $match: { pizzaId, status: 'Approved' } },
      { $group: { _id: '$rating', count: { $sum: 1 } } },
    ]);
    if (this.session) agg.session(this.session);
    const rows = await agg.exec();

    const breakdown: PizzaRatingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalCount = 0;
    let totalScore = 0;

    for (const row of rows) {
      const star = row._id as 1 | 2 | 3 | 4 | 5;
      if (star >= 1 && star <= 5) {
        breakdown[star] = row.count;
        totalCount += row.count;
        totalScore += star * row.count;
      }
    }

    return {
      averageRating: totalCount > 0 ? Math.round((totalScore / totalCount) * 10) / 10 : 0,
      reviewCount: totalCount,
      ratingBreakdown: breakdown,
    };
  }

  async getAllPizzaRatingSummaries(): Promise<Record<string, CompactPizzaRatingSummary>> {
    const agg = ReviewModel.aggregate<{
      _id: string;
      avg: number;
      count: number;
    }>([
      { $match: { status: 'Approved' } },
      {
        $group: {
          _id: '$pizzaId',
          avg: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]);
    if (this.session) agg.session(this.session);
    const rows = await agg.exec();

    const summaries: Record<string, CompactPizzaRatingSummary> = {};
    for (const row of rows) {
      summaries[row._id] = {
        averageRating: Math.round(row.avg * 10) / 10,
        reviewCount: row.count,
      };
    }
    return summaries;
  }
}
