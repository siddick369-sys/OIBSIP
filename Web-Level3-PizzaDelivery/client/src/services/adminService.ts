import { apiRequest } from './apiClient';
import type {
  BackendOrder,
  BackendOrderStatus,
  CatalogCategory,
  CatalogIngredient,
  CatalogPizza,
  IngredientCategory,
  IngredientUnit,
  LowStockAlert,
  PizzaRecipeItem,
  StockMovementEntity,
} from '../types/api';

export interface CreateCategoryPayload {
  name: string;
  slug: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
}

export interface CreateIngredientPayload {
  name: string;
  slug: string;
  category: IngredientCategory;
  description?: string;
  priceInr: number;
  unit?: IngredientUnit;
  stockQuantity?: number;
  lowStockThreshold?: number;
  isActive?: boolean;
}

export interface CreatePizzaPayload {
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  priceInr: number;
  imageUrl?: string;
  recipeIngredients?: PizzaRecipeItem[];
  isFeatured?: boolean;
  isActive?: boolean;
}

export interface AdjustStockPayload {
  ingredientId: string;
  type: 'Restock' | 'Manual Adjustment';
  delta: number;
  reason: string;
  idempotencyKey?: string;
}

export const adminService = {
  // ---- Categories ----
  async getCategories(signal?: AbortSignal): Promise<CatalogCategory[]> {
    const res = await apiRequest<{ success: boolean; categories: CatalogCategory[] }>(
      '/admin/catalog/categories',
      { method: 'GET', signal },
    );
    return res.categories;
  },

  async createCategory(payload: CreateCategoryPayload): Promise<CatalogCategory> {
    const res = await apiRequest<{ success: boolean; category: CatalogCategory }>(
      '/admin/catalog/categories',
      { method: 'POST', body: JSON.stringify(payload) },
    );
    return res.category;
  },

  async updateCategory(
    categoryId: string,
    patch: Partial<CreateCategoryPayload>,
  ): Promise<CatalogCategory> {
    const res = await apiRequest<{ success: boolean; category: CatalogCategory }>(
      `/admin/catalog/categories/${encodeURIComponent(categoryId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    );
    return res.category;
  },

  // ---- Ingredients ----
  async getIngredients(
    params?: { category?: IngredientCategory; onlyActive?: boolean },
    signal?: AbortSignal,
  ): Promise<CatalogIngredient[]> {
    const search = new URLSearchParams();
    if (params?.category) search.set('category', params.category);
    if (params?.onlyActive !== undefined) search.set('onlyActive', String(params.onlyActive));
    const qs = search.toString();
    const res = await apiRequest<{ success: boolean; ingredients: CatalogIngredient[] }>(
      `/admin/catalog/ingredients${qs ? `?${qs}` : ''}`,
      { method: 'GET', signal },
    );
    return res.ingredients;
  },

  async createIngredient(payload: CreateIngredientPayload): Promise<CatalogIngredient> {
    const res = await apiRequest<{ success: boolean; ingredient: CatalogIngredient }>(
      '/admin/catalog/ingredients',
      { method: 'POST', body: JSON.stringify(payload) },
    );
    return res.ingredient;
  },

  async updateIngredient(
    ingredientId: string,
    patch: Partial<Omit<CreateIngredientPayload, 'stockQuantity'>>,
  ): Promise<CatalogIngredient> {
    const res = await apiRequest<{ success: boolean; ingredient: CatalogIngredient }>(
      `/admin/catalog/ingredients/${encodeURIComponent(ingredientId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    );
    return res.ingredient;
  },

  // ---- Pizzas ----
  async getPizzas(
    params?: { categorySlug?: string; onlyActive?: boolean; onlyFeatured?: boolean },
    signal?: AbortSignal,
  ): Promise<CatalogPizza[]> {
    const search = new URLSearchParams();
    if (params?.categorySlug) search.set('categorySlug', params.categorySlug);
    if (params?.onlyActive !== undefined) search.set('onlyActive', String(params.onlyActive));
    if (params?.onlyFeatured !== undefined) search.set('onlyFeatured', String(params.onlyFeatured));
    const qs = search.toString();
    const res = await apiRequest<{ success: boolean; pizzas: CatalogPizza[] }>(
      `/admin/catalog/pizzas${qs ? `?${qs}` : ''}`,
      { method: 'GET', signal },
    );
    return res.pizzas;
  },

  async createPizza(payload: CreatePizzaPayload): Promise<CatalogPizza> {
    const res = await apiRequest<{ success: boolean; pizza: CatalogPizza }>(
      '/admin/catalog/pizzas',
      { method: 'POST', body: JSON.stringify(payload) },
    );
    return res.pizza;
  },

  async updatePizza(pizzaId: string, patch: Partial<CreatePizzaPayload>): Promise<CatalogPizza> {
    const res = await apiRequest<{ success: boolean; pizza: CatalogPizza }>(
      `/admin/catalog/pizzas/${encodeURIComponent(pizzaId)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
    );
    return res.pizza;
  },

  // ---- Inventory ----
  async getLowStockAlerts(signal?: AbortSignal): Promise<LowStockAlert[]> {
    const res = await apiRequest<{ success: boolean; alerts: LowStockAlert[] }>(
      '/admin/inventory/low-stock',
      { method: 'GET', signal },
    );
    return res.alerts;
  },

  async getStockMovements(
    params?: { ingredientId?: string; orderId?: string; limit?: number },
    signal?: AbortSignal,
  ): Promise<StockMovementEntity[]> {
    const search = new URLSearchParams();
    if (params?.ingredientId) search.set('ingredientId', params.ingredientId);
    if (params?.orderId) search.set('orderId', params.orderId);
    if (params?.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    const res = await apiRequest<{ success: boolean; movements: StockMovementEntity[] }>(
      `/admin/inventory/movements${qs ? `?${qs}` : ''}`,
      { method: 'GET', signal },
    );
    return res.movements;
  },

  async adjustStock(
    payload: AdjustStockPayload,
  ): Promise<{ ingredient: CatalogIngredient; movement: StockMovementEntity }> {
    const res = await apiRequest<{
      success: boolean;
      ingredient: CatalogIngredient;
      movement: StockMovementEntity;
    }>('/admin/inventory/adjustments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { ingredient: res.ingredient, movement: res.movement };
  },

  async updateThreshold(
    ingredientId: string,
    lowStockThreshold: number,
  ): Promise<CatalogIngredient> {
    const res = await apiRequest<{ success: boolean; ingredient: CatalogIngredient }>(
      `/admin/inventory/ingredients/${encodeURIComponent(ingredientId)}/threshold`,
      { method: 'PATCH', body: JSON.stringify({ lowStockThreshold }) },
    );
    return res.ingredient;
  },

  // ---- Orders ----
  async getOrders(
    params?: { status?: BackendOrderStatus; limit?: number },
    signal?: AbortSignal,
  ): Promise<BackendOrder[]> {
    const search = new URLSearchParams();
    if (params?.status) search.set('status', params.status);
    if (params?.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    const res = await apiRequest<{ success: boolean; orders: BackendOrder[] }>(
      `/admin/orders${qs ? `?${qs}` : ''}`,
      { method: 'GET', signal },
    );
    return res.orders;
  },

  async getOrderById(orderId: string, signal?: AbortSignal): Promise<BackendOrder> {
    const res = await apiRequest<{ success: boolean; order: BackendOrder }>(
      `/admin/orders/${encodeURIComponent(orderId)}`,
      { method: 'GET', signal },
    );
    return res.order;
  },

  async transitionOrderStatus(
    orderId: string,
    status: BackendOrderStatus,
    note = '',
  ): Promise<BackendOrder> {
    const res = await apiRequest<{ success: boolean; order: BackendOrder }>(
      `/admin/orders/${encodeURIComponent(orderId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status, note }) },
    );
    return res.order;
  },
};
