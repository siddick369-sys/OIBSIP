import crypto from 'node:crypto';
import type { CatalogRepository } from '../../src/modules/catalog/catalog.repository';
import type {
  CategoryEntity,
  IngredientCategory,
  IngredientEntity,
  PizzaEntity,
} from '../../src/modules/catalog/catalog.types';
import type { InventoryRepository } from '../../src/modules/inventory/inventory.repository';
import type { StockMovementEntity } from '../../src/modules/inventory/inventory.types';
import type {
  LoyaltyAccountBalanceStats,
  LoyaltyRepository,
} from '../../src/modules/loyalty/loyalty.repository';
import type {
  LoyaltyRewardEntity,
  LoyaltyTransactionEntity,
  LoyaltyTransactionType,
} from '../../src/modules/loyalty/loyalty.types';
import type { ReviewRepository } from '../../src/modules/reviews/review.repository';
import type {
  CompactPizzaRatingSummary,
  PizzaRatingBreakdown,
  PizzaRatingSummary,
  ReviewEntity,
  ReviewStatus,
} from '../../src/modules/reviews/review.types';
import type { OrderRepository } from '../../src/modules/orders/order.repository';
import type {
  OrderEntity,
  OrderPaymentSnapshot,
  OrderStatus,
  OrderStatusHistoryEntry,
  PaymentStatus,
} from '../../src/modules/orders/order.types';

function clone<T>(value: T): T {
  return structuredClone(value);
}

function makeDuplicateKeyError(field: string, value: unknown): Error {
  const err = new Error(`E11000 duplicate key error collection: ${field}`) as Error & {
    code: number;
    keyPattern: Record<string, unknown>;
    keyValue: Record<string, unknown>;
  };
  err.code = 11000;
  err.keyPattern = { [field]: 1 };
  err.keyValue = { [field]: value };
  return err;
}

interface StoreState {
  categories: Map<string, CategoryEntity>;
  ingredients: Map<string, IngredientEntity>;
  pizzas: Map<string, PizzaEntity>;
  stockMovements: Map<string, StockMovementEntity>;
  orders: Map<string, OrderEntity>;
  loyaltyTransactions: Map<string, LoyaltyTransactionEntity>;
  loyaltyRewards: Map<string, LoyaltyRewardEntity>;
  reviews: Map<string, ReviewEntity>;
}

export class InMemoryBusinessStore {
  public webhookEvents = new Set<string>();
  public state: StoreState = {
    categories: new Map(),
    ingredients: new Map(),
    pizzas: new Map(),
    stockMovements: new Map(),
    orders: new Map(),
    loyaltyTransactions: new Map(),
    loyaltyRewards: new Map(),
    reviews: new Map(),
  };

  snapshot(): StoreState {
    return {
      categories: clone(this.state.categories),
      ingredients: clone(this.state.ingredients),
      pizzas: clone(this.state.pizzas),
      stockMovements: clone(this.state.stockMovements),
      orders: clone(this.state.orders),
      loyaltyTransactions: clone(this.state.loyaltyTransactions),
      loyaltyRewards: clone(this.state.loyaltyRewards),
      reviews: clone(this.state.reviews),
    };
  }

  restore(snap: StoreState): void {
    this.state = snap;
  }
}

export class InMemoryCatalogRepository implements CatalogRepository {
  constructor(private readonly store: InMemoryBusinessStore) {}

  async createCategory(
    input: Omit<CategoryEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CategoryEntity> {
    const slug = input.slug.toLowerCase();
    for (const c of this.store.state.categories.values()) {
      if (c.slug === slug) throw makeDuplicateKeyError('slug', slug);
    }
    const now = new Date();
    const entity: CategoryEntity = {
      ...clone(input),
      slug,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.store.state.categories.set(entity.id, entity);
    return clone(entity);
  }

  async findCategoryById(id: string): Promise<CategoryEntity | null> {
    const doc = this.store.state.categories.get(id);
    return doc ? clone(doc) : null;
  }

  async findCategoryBySlug(slug: string): Promise<CategoryEntity | null> {
    const lower = slug.toLowerCase();
    for (const cat of this.store.state.categories.values()) {
      if (cat.slug === lower) return clone(cat);
    }
    return null;
  }

  async listCategories(onlyActive = false): Promise<CategoryEntity[]> {
    return Array.from(this.store.state.categories.values())
      .filter((c) => (onlyActive ? c.isActive : true))
      .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name))
      .map(clone);
  }

  async updateCategory(
    id: string,
    patch: Partial<Omit<CategoryEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<CategoryEntity | null> {
    const existing = this.store.state.categories.get(id);
    if (!existing) return null;
    if (patch.slug) {
      const slug = patch.slug.toLowerCase();
      for (const c of this.store.state.categories.values()) {
        if (c.id !== id && c.slug === slug) throw makeDuplicateKeyError('slug', slug);
      }
    }
    const updated: CategoryEntity = { ...existing, ...clone(patch), updatedAt: new Date() };
    this.store.state.categories.set(id, updated);
    return clone(updated);
  }

  async createIngredient(
    input: Omit<IngredientEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<IngredientEntity> {
    const slug = input.slug.toLowerCase();
    for (const ing of this.store.state.ingredients.values()) {
      if (ing.slug === slug) throw makeDuplicateKeyError('slug', slug);
    }
    const now = new Date();
    const entity: IngredientEntity = {
      ...clone(input),
      slug,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.store.state.ingredients.set(entity.id, entity);
    return clone(entity);
  }

  async findIngredientById(id: string): Promise<IngredientEntity | null> {
    const doc = this.store.state.ingredients.get(id);
    return doc ? clone(doc) : null;
  }

  async findIngredientBySlug(slug: string): Promise<IngredientEntity | null> {
    const lower = slug.toLowerCase();
    for (const ing of this.store.state.ingredients.values()) {
      if (ing.slug === lower) return clone(ing);
    }
    return null;
  }

  async findIngredientsByIds(ids: string[]): Promise<IngredientEntity[]> {
    const set = new Set(ids);
    return Array.from(this.store.state.ingredients.values())
      .filter((i) => set.has(i.id))
      .map(clone);
  }

  async listIngredients(filter?: {
    category?: IngredientCategory;
    onlyActive?: boolean;
  }): Promise<IngredientEntity[]> {
    return Array.from(this.store.state.ingredients.values())
      .filter((i) => {
        if (filter?.category && i.category !== filter.category) return false;
        if (filter?.onlyActive && !i.isActive) return false;
        return true;
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
      .map(clone);
  }

  async updateIngredient(
    id: string,
    patch: Partial<Omit<IngredientEntity, 'id' | 'stockQuantity' | 'createdAt' | 'updatedAt'>>,
  ): Promise<IngredientEntity | null> {
    const existing = this.store.state.ingredients.get(id);
    if (!existing) return null;
    if (patch.slug) {
      const slug = patch.slug.toLowerCase();
      for (const ing of this.store.state.ingredients.values()) {
        if (ing.id !== id && ing.slug === slug) throw makeDuplicateKeyError('slug', slug);
      }
    }
    const updated: IngredientEntity = { ...existing, ...clone(patch), updatedAt: new Date() };
    this.store.state.ingredients.set(id, updated);
    return clone(updated);
  }

  async createPizza(
    input: Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<PizzaEntity> {
    const slug = input.slug.toLowerCase();
    for (const p of this.store.state.pizzas.values()) {
      if (p.slug === slug) throw makeDuplicateKeyError('slug', slug);
    }
    const now = new Date();
    const entity: PizzaEntity = {
      ...clone(input),
      slug,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.store.state.pizzas.set(entity.id, entity);
    return clone(entity);
  }

  async findPizzaById(id: string): Promise<PizzaEntity | null> {
    const doc = this.store.state.pizzas.get(id);
    return doc ? clone(doc) : null;
  }

  async findPizzaBySlug(slug: string): Promise<PizzaEntity | null> {
    const lower = slug.toLowerCase();
    for (const pizza of this.store.state.pizzas.values()) {
      if (pizza.slug === lower) return clone(pizza);
    }
    return null;
  }

  async findPizzasByIds(ids: string[]): Promise<PizzaEntity[]> {
    const set = new Set(ids);
    return Array.from(this.store.state.pizzas.values())
      .filter((p) => set.has(p.id))
      .map(clone);
  }

  async listPizzas(filter?: {
    categorySlug?: string;
    onlyActive?: boolean;
    onlyFeatured?: boolean;
  }): Promise<PizzaEntity[]> {
    return Array.from(this.store.state.pizzas.values())
      .filter((p) => {
        if (filter?.categorySlug && p.categorySlug !== filter.categorySlug.toLowerCase()) {
          return false;
        }
        if (filter?.onlyActive && !p.isActive) return false;
        if (filter?.onlyFeatured && !p.isFeatured) return false;
        return true;
      })
      .map(clone);
  }

  async updatePizza(
    id: string,
    patch: Partial<Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<PizzaEntity | null> {
    const existing = this.store.state.pizzas.get(id);
    if (!existing) return null;
    if (patch.slug) {
      const slug = patch.slug.toLowerCase();
      for (const p of this.store.state.pizzas.values()) {
        if (p.id !== id && p.slug === slug) throw makeDuplicateKeyError('slug', slug);
      }
    }
    const updated: PizzaEntity = { ...existing, ...clone(patch), updatedAt: new Date() };
    this.store.state.pizzas.set(id, updated);
    return clone(updated);
  }
}

export class InMemoryInventoryRepository implements InventoryRepository {
  constructor(private readonly store: InMemoryBusinessStore) {}

  async findIngredientById(id: string): Promise<IngredientEntity | null> {
    const doc = this.store.state.ingredients.get(id);
    return doc ? clone(doc) : null;
  }

  async listLowStockIngredients(): Promise<IngredientEntity[]> {
    return Array.from(this.store.state.ingredients.values())
      .filter((i) => i.isActive && i.stockQuantity <= i.lowStockThreshold)
      .sort((a, b) => a.stockQuantity - b.stockQuantity)
      .map(clone);
  }

  async adjustIngredientStockAtomically(
    ingredientId: string,
    delta: number,
  ): Promise<{ ingredient: IngredientEntity; previousQuantity: number } | null> {
    const existing = this.store.state.ingredients.get(ingredientId);
    if (!existing) return null;
    if (delta < 0 && existing.stockQuantity < Math.abs(delta)) {
      return null;
    }
    const previousQuantity = existing.stockQuantity;
    const updated: IngredientEntity = {
      ...existing,
      stockQuantity: previousQuantity + delta,
      updatedAt: new Date(),
    };
    this.store.state.ingredients.set(ingredientId, updated);
    return { ingredient: clone(updated), previousQuantity };
  }

  async updateLowStockThreshold(
    ingredientId: string,
    lowStockThreshold: number,
  ): Promise<IngredientEntity | null> {
    const existing = this.store.state.ingredients.get(ingredientId);
    if (!existing) return null;
    const updated: IngredientEntity = {
      ...existing,
      lowStockThreshold,
      updatedAt: new Date(),
    };
    this.store.state.ingredients.set(ingredientId, updated);
    return clone(updated);
  }

  async createStockMovement(
    movement: Omit<StockMovementEntity, 'id' | 'createdAt'>,
  ): Promise<StockMovementEntity> {
    if (movement.idempotencyKey) {
      const dup = await this.findStockMovementByIdempotencyKey(movement.idempotencyKey);
      if (dup) {
        throw makeDuplicateKeyError('idempotencyKey', movement.idempotencyKey);
      }
    }
    const entity: StockMovementEntity = {
      ...clone(movement),
      id: crypto.randomUUID(),
      createdAt: new Date(),
    };
    this.store.state.stockMovements.set(entity.id, entity);
    return clone(entity);
  }

  async findStockMovementByIdempotencyKey(key: string): Promise<StockMovementEntity | null> {
    for (const m of this.store.state.stockMovements.values()) {
      if (m.idempotencyKey === key) return clone(m);
    }
    return null;
  }

  async listStockMovements(filter?: {
    ingredientId?: string;
    orderId?: string;
    limit?: number;
  }): Promise<StockMovementEntity[]> {
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    return Array.from(this.store.state.stockMovements.values())
      .filter((m) => {
        if (filter?.ingredientId && m.ingredientId !== filter.ingredientId) return false;
        if (filter?.orderId && m.orderId !== filter.orderId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map(clone);
  }

  async withTransaction<T>(fn: (txRepo: InventoryRepository) => Promise<T>): Promise<T> {
    const snap = this.store.snapshot();
    try {
      return await fn(this);
    } catch (err) {
      this.store.restore(snap);
      throw err;
    }
  }
}

export class InMemoryOrderRepository implements OrderRepository {
  constructor(private readonly store: InMemoryBusinessStore) {}

  async createOrder(
    input: Omit<OrderEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<OrderEntity> {
    for (const o of this.store.state.orders.values()) {
      if (o.orderNumber === input.orderNumber) {
        throw makeDuplicateKeyError('orderNumber', input.orderNumber);
      }
      if (
        input.idempotencyKey &&
        o.userId === input.userId &&
        o.idempotencyKey === input.idempotencyKey
      ) {
        throw makeDuplicateKeyError('idempotencyKey', input.idempotencyKey);
      }
    }
    const now = new Date();
    const entity: OrderEntity = {
      ...clone(input),
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.store.state.orders.set(entity.id, entity);
    return clone(entity);
  }

  async findOrderById(orderId: string): Promise<OrderEntity | null> {
    const doc = this.store.state.orders.get(orderId);
    return doc ? clone(doc) : null;
  }

  async findOrderByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<OrderEntity | null> {
    for (const order of this.store.state.orders.values()) {
      if (order.userId === userId && order.idempotencyKey === idempotencyKey) {
        return clone(order);
      }
    }
    return null;
  }

  async findOrderByRazorpayOrderId(razorpayOrderId: string): Promise<OrderEntity | null> {
    for (const order of this.store.state.orders.values()) {
      if (order.payment.razorpayOrderId === razorpayOrderId) {
        return clone(order);
      }
    }
    return null;
  }

  async listOrdersByUser(userId: string, limit = 50): Promise<OrderEntity[]> {
    return Array.from(this.store.state.orders.values())
      .filter((o) => o.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map(clone);
  }

  async listOrders(filter?: { status?: OrderStatus; limit?: number }): Promise<OrderEntity[]> {
    return Array.from(this.store.state.orders.values())
      .filter((o) => (filter?.status ? o.status === filter.status : true))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, filter?.limit ?? 50)
      .map(clone);
  }

  async attachRazorpayOrderIdAtomically(
    orderId: string,
    razorpayOrderId: string,
  ): Promise<OrderEntity | null> {
    for (const o of this.store.state.orders.values()) {
      if (o.payment.razorpayOrderId === razorpayOrderId) {
        throw makeDuplicateKeyError('razorpayOrderId', razorpayOrderId);
      }
    }
    const existing = this.store.state.orders.get(orderId);
    if (!existing || existing.status !== 'Pending Payment' || existing.payment.razorpayOrderId) {
      return null;
    }
    const updated: OrderEntity = {
      ...existing,
      payment: { ...existing.payment, razorpayOrderId },
      updatedAt: new Date(),
    };
    this.store.state.orders.set(orderId, updated);
    return clone(updated);
  }

  async markPaymentVerifiedAtomically(
    orderId: string,
    razorpayOrderId: string,
    razorpayPaymentId: string,
    verifiedAt: Date,
    historyEntry: OrderStatusHistoryEntry,
  ): Promise<OrderEntity | null> {
    for (const o of this.store.state.orders.values()) {
      if (o.payment.razorpayPaymentId === razorpayPaymentId) {
        throw makeDuplicateKeyError('razorpayPaymentId', razorpayPaymentId);
      }
    }
    const existing = this.store.state.orders.get(orderId);
    if (
      !existing ||
      existing.status !== 'Pending Payment' ||
      existing.payment.status !== 'Pending' ||
      existing.payment.razorpayOrderId !== razorpayOrderId
    ) {
      return null;
    }
    const updated: OrderEntity = {
      ...existing,
      status: 'Received',
      inventoryDeducted: true,
      payment: {
        ...existing.payment,
        status: 'Paid (Test Mode)',
        razorpayPaymentId,
        verifiedByBackend: true,
        verifiedAt,
      },
      statusHistory: [...existing.statusHistory, clone(historyEntry)],
      updatedAt: verifiedAt,
    };
    this.store.state.orders.set(orderId, updated);
    return clone(updated);
  }

  async transitionOrderStatusAtomically(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    historyEntry: OrderStatusHistoryEntry,
    extraSet?: Partial<{
      payment: OrderPaymentSnapshot;
      paymentStatus: PaymentStatus;
      inventoryDeducted: boolean;
    }>,
  ): Promise<OrderEntity | null> {
    const existing = this.store.state.orders.get(orderId);
    if (!existing || existing.status !== expectedStatus) return null;
    const nextPayment = extraSet?.payment
      ? clone(extraSet.payment)
      : extraSet?.paymentStatus
        ? { ...existing.payment, status: extraSet.paymentStatus }
        : existing.payment;
    const updated: OrderEntity = {
      ...existing,
      status: nextStatus,
      payment: nextPayment,
      inventoryDeducted:
        typeof extraSet?.inventoryDeducted === 'boolean'
          ? extraSet.inventoryDeducted
          : existing.inventoryDeducted,
      statusHistory: [...existing.statusHistory, clone(historyEntry)],
      updatedAt: new Date(),
    };
    this.store.state.orders.set(orderId, updated);
    return clone(updated);
  }

  async recordPaymentFinalizationFailure(
    orderId: string,
    errorMessage: string,
    historyEntry: OrderStatusHistoryEntry,
  ): Promise<OrderEntity | null> {
    const existing = this.store.state.orders.get(orderId);
    if (!existing) return null;
    const updated: OrderEntity = {
      ...existing,
      payment: {
        ...existing.payment,
        needsReconciliation: true,
        finalizationError: errorMessage.slice(0, 300),
      },
      statusHistory: [...existing.statusHistory, clone(historyEntry)],
      updatedAt: new Date(),
    };
    this.store.state.orders.set(orderId, updated);
    return clone(updated);
  }

  async claimWebhookEvent(eventId: string, _eventType: string): Promise<boolean> {
    if (this.store.webhookEvents.has(eventId)) {
      return false;
    }
    this.store.webhookEvents.add(eventId);
    return true;
  }

  async releaseWebhookEvent(eventId: string): Promise<void> {
    this.store.webhookEvents.delete(eventId);
  }

  async withTransaction<T>(
    fn: (
      txOrderRepo: OrderRepository,
      txInventoryRepo: InventoryRepository,
      txLoyaltyRepo: LoyaltyRepository,
    ) => Promise<T>,
  ): Promise<T> {
    const snap = this.store.snapshot();
    try {
      return await fn(
        this,
        new InMemoryInventoryRepository(this.store),
        new InMemoryLoyaltyRepository(this.store),
      );
    } catch (err) {
      this.store.restore(snap);
      throw err;
    }
  }
}

export class InMemoryLoyaltyRepository implements LoyaltyRepository {
  constructor(private readonly store: InMemoryBusinessStore) {}

  async createTransaction(
    input: Omit<LoyaltyTransactionEntity, 'id' | 'createdAt'>,
  ): Promise<LoyaltyTransactionEntity> {
    for (const existing of this.store.state.loyaltyTransactions.values()) {
      if (existing.idempotencyKey === input.idempotencyKey) {
        throw makeDuplicateKeyError('idempotencyKey', input.idempotencyKey);
      }
    }
    const entity: LoyaltyTransactionEntity = {
      ...clone(input),
      id: crypto.randomBytes(12).toString('hex'),
      createdAt: new Date(),
    };
    this.store.state.loyaltyTransactions.set(entity.id, entity);
    return clone(entity);
  }

  async findTransactionByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<LoyaltyTransactionEntity | null> {
    for (const tx of this.store.state.loyaltyTransactions.values()) {
      if (tx.idempotencyKey === idempotencyKey) return clone(tx);
    }
    return null;
  }

  async findTransactionByOrderAndType(
    orderId: string,
    type: LoyaltyTransactionType,
  ): Promise<LoyaltyTransactionEntity | null> {
    for (const tx of this.store.state.loyaltyTransactions.values()) {
      if (tx.orderId === orderId && tx.type === type) return clone(tx);
    }
    return null;
  }

  async getAccountBalanceStats(userId: string): Promise<LoyaltyAccountBalanceStats> {
    let balancePoints = 0;
    let lifetimeEarnedPoints = 0;
    let lifetimeReversedPoints = 0;
    for (const tx of this.store.state.loyaltyTransactions.values()) {
      if (tx.userId !== userId) continue;
      balancePoints += tx.points;
      if (tx.type === 'EARN') lifetimeEarnedPoints += tx.points;
      if (tx.type === 'REVERSAL') lifetimeReversedPoints += Math.abs(tx.points);
    }
    return { balancePoints, lifetimeEarnedPoints, lifetimeReversedPoints };
  }

  async listUserTransactions(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: LoyaltyTransactionEntity[]; total: number }> {
    const all = Array.from(this.store.state.loyaltyTransactions.values())
      .filter((tx) => tx.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
    return {
      items: all.slice(skip, skip + limit).map(clone),
      total: all.length,
    };
  }

  async listRewards(onlyActive = false): Promise<LoyaltyRewardEntity[]> {
    return Array.from(this.store.state.loyaltyRewards.values())
      .filter((r) => (onlyActive ? r.isActive : true))
      .sort(
        (a, b) =>
          a.displayOrder - b.displayOrder ||
          a.pointsRequired - b.pointsRequired ||
          a.title.localeCompare(b.title),
      )
      .map(clone);
  }

  async countRewards(): Promise<number> {
    return this.store.state.loyaltyRewards.size;
  }

  async findRewardById(rewardId: string): Promise<LoyaltyRewardEntity | null> {
    const r = this.store.state.loyaltyRewards.get(rewardId);
    return r ? clone(r) : null;
  }

  async createReward(
    input: Omit<LoyaltyRewardEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<LoyaltyRewardEntity> {
    const code = input.code.toLowerCase();
    for (const r of this.store.state.loyaltyRewards.values()) {
      if (r.code === code) throw makeDuplicateKeyError('code', code);
    }
    const now = new Date();
    const entity: LoyaltyRewardEntity = {
      ...clone(input),
      code,
      id: crypto.randomBytes(12).toString('hex'),
      createdAt: now,
      updatedAt: now,
    };
    this.store.state.loyaltyRewards.set(entity.id, entity);
    return clone(entity);
  }

  async updateReward(
    rewardId: string,
    patch: Partial<Omit<LoyaltyRewardEntity, 'id' | 'code' | 'createdAt' | 'updatedAt'>>,
  ): Promise<LoyaltyRewardEntity | null> {
    const existing = this.store.state.loyaltyRewards.get(rewardId);
    if (!existing) return null;
    const updated: LoyaltyRewardEntity = {
      ...existing,
      ...clone(patch),
      updatedAt: new Date(),
    };
    this.store.state.loyaltyRewards.set(rewardId, updated);
    return clone(updated);
  }
}

export class InMemoryReviewRepository implements ReviewRepository {
  constructor(private readonly store: InMemoryBusinessStore) {}

  async create(
    input: Omit<
      ReviewEntity,
      'id' | 'status' | 'moderationNote' | 'moderatedBy' | 'moderatedAt' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<ReviewEntity> {
    for (const existing of this.store.state.reviews.values()) {
      if (
        existing.userId === input.userId &&
        existing.orderId === input.orderId &&
        existing.pizzaId === input.pizzaId
      ) {
        throw makeDuplicateKeyError('uniq_review_user_order_pizza', input.orderId);
      }
    }
    const now = new Date();
    const entity: ReviewEntity = {
      ...clone(input),
      id: crypto.randomBytes(12).toString('hex'),
      status: 'Pending',
      moderationNote: '',
      moderatedBy: null,
      moderatedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.state.reviews.set(entity.id, entity);
    return clone(entity);
  }

  async findById(reviewId: string): Promise<ReviewEntity | null> {
    const r = this.store.state.reviews.get(reviewId);
    return r ? clone(r) : null;
  }

  async findByUserOrderPizza(
    userId: string,
    orderId: string,
    pizzaId: string,
  ): Promise<ReviewEntity | null> {
    for (const r of this.store.state.reviews.values()) {
      if (r.userId === userId && r.orderId === orderId && r.pizzaId === pizzaId) {
        return clone(r);
      }
    }
    return null;
  }

  async listPublicByPizza(
    pizzaId: string,
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const all = Array.from(this.store.state.reviews.values())
      .filter((r) => r.pizzaId === pizzaId && r.status === 'Approved')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
    return { items: all.slice(skip, skip + limit).map(clone), total: all.length };
  }

  async listByUser(
    userId: string,
    page: number,
    limit: number,
    pizzaId?: string,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const all = Array.from(this.store.state.reviews.values())
      .filter((r) => r.userId === userId && (!pizzaId || r.pizzaId === pizzaId))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
    return { items: all.slice(skip, skip + limit).map(clone), total: all.length };
  }

  async listAdmin(
    filter: { status?: ReviewStatus },
    page: number,
    limit: number,
  ): Promise<{ items: ReviewEntity[]; total: number }> {
    const all = Array.from(this.store.state.reviews.values())
      .filter((r) => !filter.status || r.status === filter.status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    const skip = (Math.max(1, page) - 1) * Math.max(1, limit);
    return { items: all.slice(skip, skip + limit).map(clone), total: all.length };
  }

  async updateOwnContent(
    reviewId: string,
    userId: string,
    patch: { rating?: number; comment?: string },
  ): Promise<ReviewEntity | null> {
    const existing = this.store.state.reviews.get(reviewId);
    if (!existing || existing.userId !== userId) return null;
    const updated: ReviewEntity = {
      ...existing,
      rating: patch.rating ?? existing.rating,
      comment: patch.comment ?? existing.comment,
      status: 'Pending',
      moderationNote: '',
      moderatedBy: null,
      moderatedAt: null,
      updatedAt: new Date(),
    };
    this.store.state.reviews.set(reviewId, updated);
    return clone(updated);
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
    const existing = this.store.state.reviews.get(reviewId);
    if (!existing) return null;
    const updated: ReviewEntity = {
      ...existing,
      ...clone(patch),
      updatedAt: new Date(),
    };
    this.store.state.reviews.set(reviewId, updated);
    return clone(updated);
  }

  async getPizzaRatingSummary(pizzaId: string): Promise<PizzaRatingSummary> {
    const breakdown: PizzaRatingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalCount = 0;
    let totalScore = 0;
    for (const r of this.store.state.reviews.values()) {
      if (r.pizzaId === pizzaId && r.status === 'Approved') {
        const star = r.rating as 1 | 2 | 3 | 4 | 5;
        breakdown[star] += 1;
        totalCount += 1;
        totalScore += star;
      }
    }
    return {
      averageRating: totalCount > 0 ? Math.round((totalScore / totalCount) * 10) / 10 : 0,
      reviewCount: totalCount,
      ratingBreakdown: breakdown,
    };
  }

  async getAllPizzaRatingSummaries(): Promise<Record<string, CompactPizzaRatingSummary>> {
    const acc = new Map<string, { sum: number; count: number }>();
    for (const r of this.store.state.reviews.values()) {
      if (r.status !== 'Approved') continue;
      const cur = acc.get(r.pizzaId) ?? { sum: 0, count: 0 };
      cur.sum += r.rating;
      cur.count += 1;
      acc.set(r.pizzaId, cur);
    }
    const result: Record<string, CompactPizzaRatingSummary> = {};
    for (const [pizzaId, { sum, count }] of acc.entries()) {
      result[pizzaId] = {
        averageRating: Math.round((sum / count) * 10) / 10,
        reviewCount: count,
      };
    }
    return result;
  }
}
