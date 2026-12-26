import { AppError } from '../../common/errors/AppError';
import { isMongoDuplicateKeyError } from '../../common/errors/mongoErrors';
import type { CatalogRepository } from '../catalog/catalog.repository';
import type { OrderRepository } from '../orders/order.repository';
import type { ReviewRepository } from './review.repository';
import type {
  AdminReviewDTO,
  CompactPizzaRatingSummary,
  EligibleOrderForReview,
  MyReviewDTO,
  PizzaRatingSummary,
  PublicReviewDTO,
  ReviewEntity,
  ReviewStatus,
} from './review.types';
import type {
  CreateReviewInput,
  ModerateReviewInput,
  UpdateReviewInput,
} from './review.validators';

function toPublicReviewDTO(review: ReviewEntity): PublicReviewDTO {
  return {
    id: review.id,
    pizzaId: review.pizzaId,
    authorName: review.authorName,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
  };
}

function toMyReviewDTO(review: ReviewEntity): MyReviewDTO {
  return {
    id: review.id,
    pizzaId: review.pizzaId,
    orderId: review.orderId,
    orderNumber: review.orderNumber,
    rating: review.rating,
    comment: review.comment,
    status: review.status,
    moderationNote: review.moderationNote,
    moderatedAt: review.moderatedAt,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

function toAdminReviewDTO(review: ReviewEntity, pizzaName: string): AdminReviewDTO {
  return {
    id: review.id,
    pizzaId: review.pizzaId,
    pizzaName,
    authorName: review.authorName,
    orderId: review.orderId,
    orderNumber: review.orderNumber,
    rating: review.rating,
    comment: review.comment,
    status: review.status,
    moderationNote: review.moderationNote,
    moderatedBy: review.moderatedBy,
    moderatedAt: review.moderatedAt,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export class ReviewService {
  constructor(
    private readonly reviewRepo: ReviewRepository,
    private readonly orderRepo: OrderRepository,
    private readonly catalogRepo: CatalogRepository,
  ) {}

  async getAllPizzaSummaries(): Promise<Record<string, CompactPizzaRatingSummary>> {
    return this.reviewRepo.getAllPizzaRatingSummaries();
  }

  async listPublicPizzaReviews(
    pizzaId: string,
    page = 1,
    limit = 10,
  ): Promise<{
    pizzaId: string;
    summary: PizzaRatingSummary;
    reviews: PublicReviewDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const safePage = Math.max(1, Math.trunc(page));
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 50);

    const [summary, { items, total }] = await Promise.all([
      this.reviewRepo.getPizzaRatingSummary(pizzaId),
      this.reviewRepo.listPublicByPizza(pizzaId, safePage, safeLimit),
    ]);

    return {
      pizzaId,
      summary,
      reviews: items.map(toPublicReviewDTO),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
      },
    };
  }

  async getPizzaEligibility(
    userId: string,
    pizzaId: string,
  ): Promise<{
    eligibleOrders: EligibleOrderForReview[];
    existingReviews: MyReviewDTO[];
  }> {
    const [orders, myReviewsPage] = await Promise.all([
      this.orderRepo.listOrdersByUser(userId, 200),
      this.reviewRepo.listByUser(userId, 1, 50, pizzaId),
    ]);

    const reviewedOrderIds = new Set(myReviewsPage.items.map((r) => r.orderId));
    const eligibleOrders: EligibleOrderForReview[] = [];

    for (const order of orders) {
      if (order.status !== 'Delivered') continue;
      const containsPizza = order.items.some(
        (item) => item.itemType === 'catalog' && item.pizzaId === pizzaId,
      );
      if (!containsPizza) continue;
      if (reviewedOrderIds.has(order.id)) continue;

      const deliveredEntry = [...order.statusHistory]
        .reverse()
        .find((entry) => entry.status === 'Delivered');

      eligibleOrders.push({
        orderId: order.id,
        orderNumber: order.orderNumber,
        deliveredAt: deliveredEntry?.changedAt ?? order.updatedAt,
      });
    }

    return {
      eligibleOrders,
      existingReviews: myReviewsPage.items.map(toMyReviewDTO),
    };
  }

  async listMyReviews(
    userId: string,
    page = 1,
    limit = 10,
  ): Promise<{
    reviews: MyReviewDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const safePage = Math.max(1, Math.trunc(page));
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 50);
    const { items, total } = await this.reviewRepo.listByUser(userId, safePage, safeLimit);

    return {
      reviews: items.map(toMyReviewDTO),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
      },
    };
  }

  async createReview(
    userId: string,
    authorName: string,
    input: CreateReviewInput,
  ): Promise<MyReviewDTO> {
    const pizza = await this.catalogRepo.findPizzaById(input.pizzaId);
    if (!pizza) {
      throw new AppError('Pizza not found', 404, 'PIZZA_NOT_FOUND');
    }

    const order = await this.orderRepo.findOrderById(input.orderId);
    if (!order || order.userId !== userId) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status !== 'Delivered') {
      throw new AppError(
        'Only delivered orders are eligible for submitting a review',
        403,
        'REVIEW_ORDER_NOT_DELIVERED',
      );
    }

    const containsPizza = order.items.some(
      (item) => item.itemType === 'catalog' && item.pizzaId === input.pizzaId,
    );
    if (!containsPizza) {
      throw new AppError(
        'This pizza was not part of the specified order',
        400,
        'REVIEW_PIZZA_NOT_IN_ORDER',
      );
    }

    const existing = await this.reviewRepo.findByUserOrderPizza(
      userId,
      order.id,
      input.pizzaId,
    );
    if (existing) {
      throw new AppError(
        'You have already submitted a review for this pizza on this order',
        409,
        'REVIEW_ALREADY_EXISTS',
      );
    }

    try {
      const created = await this.reviewRepo.create({
        pizzaId: pizza.id,
        userId,
        authorName: authorName.trim() || 'SLICECRAFT Customer',
        orderId: order.id,
        orderNumber: order.orderNumber,
        rating: input.rating,
        comment: input.comment,
      });
      return toMyReviewDTO(created);
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        throw new AppError(
          'You have already submitted a review for this pizza on this order',
          409,
          'REVIEW_ALREADY_EXISTS',
        );
      }
      throw err;
    }
  }

  async updateOwnReview(
    reviewId: string,
    userId: string,
    input: UpdateReviewInput,
  ): Promise<MyReviewDTO> {
    const existing = await this.reviewRepo.findById(reviewId);
    if (!existing) {
      throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
    }
    if (existing.userId !== userId) {
      throw new AppError('You can only edit your own reviews', 403, 'REVIEW_FORBIDDEN');
    }

    const updated = await this.reviewRepo.updateOwnContent(reviewId, userId, {
      rating: input.rating,
      comment: input.comment,
    });
    if (!updated) {
      throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
    }
    return toMyReviewDTO(updated);
  }

  async listAdminReviews(
    filter: { status?: ReviewStatus },
    page = 1,
    limit = 20,
  ): Promise<{
    reviews: AdminReviewDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const safePage = Math.max(1, Math.trunc(page));
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 50);
    const { items, total } = await this.reviewRepo.listAdmin(filter, safePage, safeLimit);

    const pizzaIds = Array.from(new Set(items.map((r) => r.pizzaId)));
    const pizzas = pizzaIds.length > 0 ? await this.catalogRepo.findPizzasByIds(pizzaIds) : [];
    const pizzaNameMap = new Map(pizzas.map((p) => [p.id, p.name]));

    return {
      reviews: items.map((r) => toAdminReviewDTO(r, pizzaNameMap.get(r.pizzaId) ?? 'Unknown Pizza')),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
      },
    };
  }

  async moderateReview(
    reviewId: string,
    adminUserId: string,
    input: ModerateReviewInput,
  ): Promise<AdminReviewDTO> {
    const moderated = await this.reviewRepo.moderate(reviewId, {
      status: input.status,
      moderationNote: input.moderationNote,
      moderatedBy: adminUserId,
      moderatedAt: new Date(),
    });
    if (!moderated) {
      throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
    }

    const pizza = await this.catalogRepo.findPizzaById(moderated.pizzaId);
    return toAdminReviewDTO(moderated, pizza?.name ?? 'Unknown Pizza');
  }
}
