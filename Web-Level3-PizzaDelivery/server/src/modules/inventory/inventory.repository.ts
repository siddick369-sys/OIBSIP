import mongoose, { type ClientSession } from 'mongoose';
import type { IngredientEntity } from '../catalog/catalog.types';
import { IngredientModel } from '../catalog/models/ingredient.model';
import type { StockMovementEntity } from './inventory.types';
import { StockMovementModel } from './models/stockMovement.model';

export interface InventoryRepository {
  findIngredientById(id: string): Promise<IngredientEntity | null>;
  listLowStockIngredients(): Promise<IngredientEntity[]>;

  /**
   * Atomically increments/decrements stockQuantity.
   * When delta < 0, enforces stockQuantity >= Math.abs(delta) in the query filter
   * so stock can never become negative.
   */
  adjustIngredientStockAtomically(
    ingredientId: string,
    delta: number,
  ): Promise<{ ingredient: IngredientEntity; previousQuantity: number } | null>;

  updateLowStockThreshold(
    ingredientId: string,
    lowStockThreshold: number,
  ): Promise<IngredientEntity | null>;

  createStockMovement(
    movement: Omit<StockMovementEntity, 'id' | 'createdAt'>,
  ): Promise<StockMovementEntity>;
  findStockMovementByIdempotencyKey(key: string): Promise<StockMovementEntity | null>;
  listStockMovements(filter?: {
    ingredientId?: string;
    orderId?: string;
    limit?: number;
  }): Promise<StockMovementEntity[]>;

  withTransaction<T>(fn: (txRepo: InventoryRepository) => Promise<T>): Promise<T>;
}

function mapIngredient(doc: {
  _id: unknown;
  name: string;
  slug: string;
  category: IngredientEntity['category'];
  description: string;
  priceInr: number;
  unit: IngredientEntity['unit'];
  stockQuantity: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): IngredientEntity {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    category: doc.category,
    description: doc.description,
    priceInr: doc.priceInr,
    unit: doc.unit,
    stockQuantity: doc.stockQuantity,
    lowStockThreshold: doc.lowStockThreshold,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function mapStockMovement(doc: {
  _id: unknown;
  ingredientId: string;
  ingredientName: string;
  type: StockMovementEntity['type'];
  previousQuantity: number;
  delta: number;
  newQuantity: number;
  unit: StockMovementEntity['unit'];
  reason: string;
  orderId: string | null;
  actorUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
}): StockMovementEntity {
  return {
    id: String(doc._id),
    ingredientId: doc.ingredientId,
    ingredientName: doc.ingredientName,
    type: doc.type,
    previousQuantity: doc.previousQuantity,
    delta: doc.delta,
    newQuantity: doc.newQuantity,
    unit: doc.unit,
    reason: doc.reason,
    orderId: doc.orderId,
    actorUserId: doc.actorUserId,
    idempotencyKey: doc.idempotencyKey,
    createdAt: doc.createdAt,
  };
}

export class MongooseInventoryRepository implements InventoryRepository {
  constructor(private readonly session: ClientSession | null = null) {}

  async findIngredientById(id: string): Promise<IngredientEntity | null> {
    const doc = await IngredientModel.findById(id).session(this.session).lean();
    return doc ? mapIngredient(doc) : null;
  }

  async listLowStockIngredients(): Promise<IngredientEntity[]> {
    const docs = await IngredientModel.find({
      isActive: true,
      $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] },
    })
      .sort({ stockQuantity: 1, name: 1 })
      .session(this.session)
      .lean();
    return docs.map(mapIngredient);
  }

  async adjustIngredientStockAtomically(
    ingredientId: string,
    delta: number,
  ): Promise<{ ingredient: IngredientEntity; previousQuantity: number } | null> {
    const filter: Record<string, unknown> = { _id: ingredientId };
    if (delta < 0) {
      filter.stockQuantity = { $gte: Math.abs(delta) };
    }

    const updated = await IngredientModel.findOneAndUpdate(
      filter,
      { $inc: { stockQuantity: delta } },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();

    if (!updated) return null;
    const ingredient = mapIngredient(updated);
    return {
      ingredient,
      previousQuantity: ingredient.stockQuantity - delta,
    };
  }

  async updateLowStockThreshold(
    ingredientId: string,
    lowStockThreshold: number,
  ): Promise<IngredientEntity | null> {
    const updated = await IngredientModel.findByIdAndUpdate(
      ingredientId,
      { $set: { lowStockThreshold } },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return updated ? mapIngredient(updated) : null;
  }

  async createStockMovement(
    movement: Omit<StockMovementEntity, 'id' | 'createdAt'>,
  ): Promise<StockMovementEntity> {
    const [doc] = await StockMovementModel.create([movement], {
      session: this.session ?? undefined,
    });
    return mapStockMovement(doc);
  }

  async findStockMovementByIdempotencyKey(key: string): Promise<StockMovementEntity | null> {
    const doc = await StockMovementModel.findOne({ idempotencyKey: key })
      .session(this.session)
      .lean();
    return doc ? mapStockMovement(doc) : null;
  }

  async listStockMovements(filter?: {
    ingredientId?: string;
    orderId?: string;
    limit?: number;
  }): Promise<StockMovementEntity[]> {
    const query: Record<string, unknown> = {};
    if (filter?.ingredientId) query.ingredientId = filter.ingredientId;
    if (filter?.orderId) query.orderId = filter.orderId;
    const limit = Math.min(Math.max(filter?.limit ?? 50, 1), 200);
    const docs = await StockMovementModel.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .session(this.session)
      .lean();
    return docs.map(mapStockMovement);
  }

  async withTransaction<T>(fn: (txRepo: InventoryRepository) => Promise<T>): Promise<T> {
    if (this.session) {
      return fn(this);
    }
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn(new MongooseInventoryRepository(session));
      });
      return result;
    } finally {
      await session.endSession();
    }
  }
}
