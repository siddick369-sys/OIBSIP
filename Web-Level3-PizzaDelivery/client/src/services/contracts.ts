import type { InventoryItem, StockMovement } from '../types/admin';
import type { StoreSettings } from '../types/notification';
import type { Order, OrderStatus } from '../types/order';
import type { PizzaItem } from '../types/pizza';
import type { CustomerProfile, LoginPayload, RegisterPayload, User } from '../types/user';

/**
 * Service contracts to be implemented against Express + MongoDB in Phases P3–P6.
 */

export interface AuthServiceContract {
  register(payload: RegisterPayload): Promise<{ message: string }>;
  login(payload: LoginPayload): Promise<{ user: User }>;
  verifyEmail(token: string): Promise<{ verified: boolean }>;
  resendVerification(email: string): Promise<{ message: string }>;
  requestPasswordReset(email: string): Promise<{ message: string }>;
  resetPassword(token: string, newPassword: string): Promise<{ message: string }>;
  adminLogin(payload: LoginPayload): Promise<{ user: User }>;
  logout(): Promise<void>;
}

export interface CustomerServiceContract {
  getProfile(): Promise<CustomerProfile>;
  updateProfile(profile: Partial<CustomerProfile>): Promise<CustomerProfile>;
  getOrders(): Promise<Order[]>;
  getOrderById(orderId: string): Promise<Order>;
}

export interface AdminServiceContract {
  getCatalog(): Promise<PizzaItem[]>;
  createPizza(pizza: Omit<PizzaItem, 'id' | 'isDemoData'>): Promise<PizzaItem>;
  updatePizza(id: string, patch: Partial<PizzaItem>): Promise<PizzaItem>;
  deletePizza(id: string): Promise<void>;
  getInventory(): Promise<InventoryItem[]>;
  adjustInventory(
    id: string,
    delta: number,
    type: StockMovement['type'],
    reason: string,
  ): Promise<{ item: InventoryItem; movement: StockMovement }>;
  getStockMovements(): Promise<StockMovement[]>;
  updateOrderStatus(orderId: string, status: OrderStatus): Promise<Order>;
  getSettings(): Promise<StoreSettings>;
  updateSettings(settings: StoreSettings): Promise<StoreSettings>;
}
