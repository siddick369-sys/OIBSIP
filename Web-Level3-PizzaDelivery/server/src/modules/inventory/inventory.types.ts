import type { AvailabilityStatus, IngredientUnit } from '../catalog/catalog.types';

export const STOCK_MOVEMENT_TYPES = [
  'Restock',
  'Manual Adjustment',
  'Order Deduction',
  'Order Cancellation Reversal',
] as const;

export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export interface StockMovementEntity {
  id: string;
  ingredientId: string;
  ingredientName: string;
  type: StockMovementType;
  previousQuantity: number;
  delta: number;
  newQuantity: number;
  unit: IngredientUnit;
  reason: string;
  orderId: string | null;
  actorUserId: string | null;
  idempotencyKey: string | null;
  createdAt: Date;
}

export interface LowStockAlert {
  ingredientId: string;
  ingredientName: string;
  stockQuantity: number;
  lowStockThreshold: number;
  unit: IngredientUnit;
  status: AvailabilityStatus;
}

export interface StockConsumptionItem {
  ingredientId: string;
  quantity: number;
}
