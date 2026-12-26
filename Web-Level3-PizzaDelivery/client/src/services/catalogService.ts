import { apiRequest } from './apiClient';
import type {
  CatalogCategory,
  CatalogIngredient,
  CatalogPizza,
  IngredientCategory,
} from '../types/api';

export const catalogService = {
  async getCategories(signal?: AbortSignal): Promise<CatalogCategory[]> {
    const res = await apiRequest<{ success: boolean; categories: CatalogCategory[] }>(
      '/catalog/categories',
      { method: 'GET', signal },
    );
    return res.categories;
  },

  async getIngredients(
    category?: IngredientCategory,
    signal?: AbortSignal,
  ): Promise<CatalogIngredient[]> {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await apiRequest<{ success: boolean; ingredients: CatalogIngredient[] }>(
      `/catalog/ingredients${query}`,
      { method: 'GET', signal },
    );
    return res.ingredients;
  },

  async getPizzas(
    params?: { categorySlug?: string; featured?: boolean },
    signal?: AbortSignal,
  ): Promise<CatalogPizza[]> {
    const search = new URLSearchParams();
    if (params?.categorySlug && params.categorySlug !== 'all') {
      search.set('categorySlug', params.categorySlug);
    }
    if (params?.featured !== undefined) {
      search.set('featured', String(params.featured));
    }
    const qs = search.toString();
    const res = await apiRequest<{ success: boolean; pizzas: CatalogPizza[] }>(
      `/catalog/pizzas${qs ? `?${qs}` : ''}`,
      { method: 'GET', signal },
    );
    return res.pizzas;
  },
};
