import type { OrderStatus } from './order';

export type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

export type IngredientCategory = 'Base' | 'Sauce' | 'Cheese' | 'Vegetable' | 'Meat';

export interface Ingredient {
  id: string;
  name: string;
  category: IngredientCategory;
  unit: string;
  isAvailable: boolean;
}

export interface InventoryItem {
  id: string;
  ingredient: string;
  category: IngredientCategory;
  quantity: number;
  unit: string;
  threshold: number;
  updatedAt: string;
}

export type StockMovementType =
  | 'Restock'
  | 'Manual Adjustment'
  | 'Order Deduction'
  | 'Order Cancellation Reversal';

export interface StockMovement {
  id: string;
  ingredientId: string;
  ingredientName: string;
  type: StockMovementType;
  previousQuantity: number;
  delta: number;
  newQuantity: number;
  unit: string;
  reason: string;
  createdAt: string;
  author: string;
}

export interface AdminKpi {
  id: string;
  label: string;
  value: string;
  note: string;
  tone: 'success' | 'neutral';
}

export interface AdminOrderRow {
  id: string;
  customerName: string;
  totalInr: number;
  status: OrderStatus;
}
