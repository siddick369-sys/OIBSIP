import { AppError } from '../../common/errors/AppError';
import { isDuplicateKeyOnField } from '../../common/errors/mongoErrors';
import { computeAvailabilityStatus, type IngredientEntity } from '../catalog/catalog.types';
import type { InventoryRepository } from './inventory.repository';
import type {
  LowStockAlert,
  StockConsumptionItem,
  StockMovementEntity,
} from './inventory.types';
import type { AdjustStockInput } from './inventory.validators';

export class InventoryService {
  constructor(private readonly repo: InventoryRepository) {}

  async adjustStock(
    input: AdjustStockInput,
    actorUserId: string,
  ): Promise<{
    ingredient: IngredientEntity;
    movement: StockMovementEntity;
    lowStockAlert: LowStockAlert | null;
  }> {
    try {
      return await this.repo.withTransaction(async (txRepo) => {
        if (input.idempotencyKey) {
          const existingMovement = await txRepo.findStockMovementByIdempotencyKey(
            input.idempotencyKey,
          );
          if (existingMovement) {
            return this.buildIdempotentAdjustResult(txRepo, existingMovement, input);
          }
        }

        const adjusted = await txRepo.adjustIngredientStockAtomically(
          input.ingredientId,
          input.delta,
        );
        if (!adjusted) {
          const existing = await txRepo.findIngredientById(input.ingredientId);
          if (!existing) {
            throw new AppError('Ingredient not found', 404, 'INGREDIENT_NOT_FOUND');
          }
          throw new AppError(
            `Insufficient stock for "${existing.name}" (available: ${existing.stockQuantity} ${existing.unit})`,
            409,
            'INSUFFICIENT_STOCK',
          );
        }

        const movement = await txRepo.createStockMovement({
          ingredientId: adjusted.ingredient.id,
          ingredientName: adjusted.ingredient.name,
          type: input.type,
          previousQuantity: adjusted.previousQuantity,
          delta: input.delta,
          newQuantity: adjusted.ingredient.stockQuantity,
          unit: adjusted.ingredient.unit,
          reason: input.reason,
          orderId: null,
          actorUserId,
          idempotencyKey: input.idempotencyKey ?? null,
        });

        return {
          ingredient: adjusted.ingredient,
          movement,
          lowStockAlert: this.buildAlertIfNeeded(adjusted.ingredient),
        };
      });
    } catch (err) {
      if (input.idempotencyKey && isDuplicateKeyOnField(err, 'idempotencyKey')) {
        const existingMovement = await this.repo.findStockMovementByIdempotencyKey(
          input.idempotencyKey,
        );
        if (existingMovement) {
          return this.buildIdempotentAdjustResult(this.repo, existingMovement, input);
        }
      }
      throw err;
    }
  }

  private async buildIdempotentAdjustResult(
    repo: InventoryRepository,
    existingMovement: StockMovementEntity,
    input: AdjustStockInput,
  ): Promise<{
    ingredient: IngredientEntity;
    movement: StockMovementEntity;
    lowStockAlert: LowStockAlert | null;
  }> {
    if (
      existingMovement.ingredientId !== input.ingredientId ||
      existingMovement.type !== input.type ||
      existingMovement.delta !== input.delta ||
      existingMovement.reason !== input.reason
    ) {
      throw new AppError(
        'Idempotency key already used with different stock adjustment parameters',
        409,
        'IDEMPOTENCY_KEY_CONFLICT',
      );
    }
    const ingredient = await repo.findIngredientById(existingMovement.ingredientId);
    if (!ingredient) {
      throw new AppError('Ingredient not found', 404, 'INGREDIENT_NOT_FOUND');
    }
    return {
      ingredient,
      movement: existingMovement,
      lowStockAlert: this.buildAlertIfNeeded(ingredient),
    };
  }

  /**
   * Atomically deducts all ingredients for an order inside a single transaction.
   * Idempotent per (orderId) via `order-deduct:<orderId>:<ingredientId>`.
   */
  async deductForOrder(
    orderId: string,
    items: StockConsumptionItem[],
    actorUserId: string | null = null,
  ): Promise<{ movements: StockMovementEntity[]; lowStockAlerts: LowStockAlert[] }> {
    const aggregated = this.aggregateConsumption(items);
    if (aggregated.length === 0) {
      return { movements: [], lowStockAlerts: [] };
    }

    return this.repo.withTransaction(async (txRepo) => {
      const movements: StockMovementEntity[] = [];
      const lowStockAlerts: LowStockAlert[] = [];

      for (const item of aggregated) {
        const key = `order-deduct:${orderId}:${item.ingredientId}`;
        const existing = await txRepo.findStockMovementByIdempotencyKey(key);
        if (existing) {
          movements.push(existing);
          continue;
        }

        const adjusted = await txRepo.adjustIngredientStockAtomically(
          item.ingredientId,
          -item.quantity,
        );
        if (!adjusted) {
          const found = await txRepo.findIngredientById(item.ingredientId);
          if (!found) {
            throw new AppError(
              `Ingredient "${item.ingredientId}" not found`,
              404,
              'INGREDIENT_NOT_FOUND',
            );
          }
          throw new AppError(
            `Insufficient stock for "${found.name}" (requested: ${item.quantity}, available: ${found.stockQuantity})`,
            409,
            'INSUFFICIENT_STOCK',
          );
        }

        const movement = await txRepo.createStockMovement({
          ingredientId: adjusted.ingredient.id,
          ingredientName: adjusted.ingredient.name,
          type: 'Order Deduction',
          previousQuantity: adjusted.previousQuantity,
          delta: -item.quantity,
          newQuantity: adjusted.ingredient.stockQuantity,
          unit: adjusted.ingredient.unit,
          reason: `Order ${orderId} stock deduction`,
          orderId,
          actorUserId,
          idempotencyKey: key,
        });

        movements.push(movement);
        const alert = this.buildAlertIfNeeded(adjusted.ingredient);
        if (alert) lowStockAlerts.push(alert);
      }

      return { movements, lowStockAlerts };
    });
  }

  /**
   * Atomically reverses stock deductions for a cancelled order.
   * Idempotent per (orderId) via `order-reverse:<orderId>:<ingredientId>`.
   */
  async reverseForOrder(
    orderId: string,
    items: StockConsumptionItem[],
    actorUserId: string | null = null,
    reason = `Order ${orderId} cancellation reversal`,
  ): Promise<StockMovementEntity[]> {
    const aggregated = this.aggregateConsumption(items);
    if (aggregated.length === 0) return [];

    return this.repo.withTransaction(async (txRepo) => {
      const movements: StockMovementEntity[] = [];

      for (const item of aggregated) {
        const key = `order-reverse:${orderId}:${item.ingredientId}`;
        const existing = await txRepo.findStockMovementByIdempotencyKey(key);
        if (existing) {
          movements.push(existing);
          continue;
        }

        const adjusted = await txRepo.adjustIngredientStockAtomically(
          item.ingredientId,
          item.quantity,
        );
        if (!adjusted) {
          throw new AppError(
            `Ingredient "${item.ingredientId}" not found for reversal`,
            404,
            'INGREDIENT_NOT_FOUND',
          );
        }

        const movement = await txRepo.createStockMovement({
          ingredientId: adjusted.ingredient.id,
          ingredientName: adjusted.ingredient.name,
          type: 'Order Cancellation Reversal',
          previousQuantity: adjusted.previousQuantity,
          delta: item.quantity,
          newQuantity: adjusted.ingredient.stockQuantity,
          unit: adjusted.ingredient.unit,
          reason,
          orderId,
          actorUserId,
          idempotencyKey: key,
        });

        movements.push(movement);
      }

      return movements;
    });
  }

  async updateThreshold(ingredientId: string, lowStockThreshold: number): Promise<IngredientEntity> {
    const updated = await this.repo.updateLowStockThreshold(ingredientId, lowStockThreshold);
    if (!updated) {
      throw new AppError('Ingredient not found', 404, 'INGREDIENT_NOT_FOUND');
    }
    return updated;
  }

  async listLowStockAlerts(): Promise<LowStockAlert[]> {
    const ingredients = await this.repo.listLowStockIngredients();
    return ingredients.map((item) => ({
      ingredientId: item.id,
      ingredientName: item.name,
      stockQuantity: item.stockQuantity,
      lowStockThreshold: item.lowStockThreshold,
      unit: item.unit,
      status: computeAvailabilityStatus(item.stockQuantity, item.lowStockThreshold),
    }));
  }

  async listStockMovements(filter?: {
    ingredientId?: string;
    orderId?: string;
    limit?: number;
  }): Promise<StockMovementEntity[]> {
    return this.repo.listStockMovements(filter);
  }

  private aggregateConsumption(items: StockConsumptionItem[]): StockConsumptionItem[] {
    const totals = new Map<string, number>();
    for (const item of items) {
      if (item.quantity <= 0) continue;
      totals.set(item.ingredientId, (totals.get(item.ingredientId) ?? 0) + item.quantity);
    }
    // Deterministic order prevents deadlocks across concurrent multi-ingredient transactions
    return Array.from(totals.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ingredientId, quantity]) => ({ ingredientId, quantity }));
  }

  private buildAlertIfNeeded(ingredient: IngredientEntity): LowStockAlert | null {
    const status = computeAvailabilityStatus(
      ingredient.stockQuantity,
      ingredient.lowStockThreshold,
    );
    if (status === 'available') return null;
    return {
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      stockQuantity: ingredient.stockQuantity,
      lowStockThreshold: ingredient.lowStockThreshold,
      unit: ingredient.unit,
      status,
    };
  }
}
