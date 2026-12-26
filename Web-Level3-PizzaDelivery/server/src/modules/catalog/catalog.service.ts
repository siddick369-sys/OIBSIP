import { AppError } from '../../common/errors/AppError';
import { isDuplicateKeyOnField } from '../../common/errors/mongoErrors';
import type { CatalogRepository } from './catalog.repository';
import type {
  CategoryEntity,
  IngredientCategory,
  IngredientEntity,
  PizzaEntity,
  PizzaRecipeItem,
} from './catalog.types';
import type {
  CreateCategoryInput,
  CreateIngredientInput,
  CreatePizzaInput,
  UpdateCategoryInput,
  UpdateIngredientInput,
  UpdatePizzaInput,
} from './catalog.validators';

export class CatalogService {
  constructor(private readonly repo: CatalogRepository) {}

  async createCategory(input: CreateCategoryInput): Promise<CategoryEntity> {
    const existing = await this.repo.findCategoryBySlug(input.slug);
    if (existing) {
      throw new AppError(`Category slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
    }
    try {
      return await this.repo.createCategory(input);
    } catch (err) {
      if (isDuplicateKeyOnField(err, 'slug')) {
        throw new AppError(`Category slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
      throw err;
    }
  }

  async updateCategory(id: string, input: UpdateCategoryInput): Promise<CategoryEntity> {
    if (input.slug) {
      const existing = await this.repo.findCategoryBySlug(input.slug);
      if (existing && existing.id !== id) {
        throw new AppError(`Category slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    }
    let updated: CategoryEntity | null;
    try {
      updated = await this.repo.updateCategory(id, input);
    } catch (err) {
      if (input.slug && isDuplicateKeyOnField(err, 'slug')) {
        throw new AppError(`Category slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
      throw err;
    }
    if (!updated) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }
    return updated;
  }

  async listCategories(onlyActive = false): Promise<CategoryEntity[]> {
    return this.repo.listCategories(onlyActive);
  }

  async createIngredient(input: CreateIngredientInput): Promise<IngredientEntity> {
    const existing = await this.repo.findIngredientBySlug(input.slug);
    if (existing) {
      throw new AppError(`Ingredient slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
    }
    try {
      return await this.repo.createIngredient(input);
    } catch (err) {
      if (isDuplicateKeyOnField(err, 'slug')) {
        throw new AppError(`Ingredient slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
      throw err;
    }
  }

  async updateIngredient(id: string, input: UpdateIngredientInput): Promise<IngredientEntity> {
    if (input.slug) {
      const existing = await this.repo.findIngredientBySlug(input.slug);
      if (existing && existing.id !== id) {
        throw new AppError(`Ingredient slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    }
    let updated: IngredientEntity | null;
    try {
      updated = await this.repo.updateIngredient(id, input);
    } catch (err) {
      if (input.slug && isDuplicateKeyOnField(err, 'slug')) {
        throw new AppError(`Ingredient slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
      throw err;
    }
    if (!updated) {
      throw new AppError('Ingredient not found', 404, 'INGREDIENT_NOT_FOUND');
    }
    return updated;
  }

  async listIngredients(filter?: {
    category?: IngredientCategory;
    onlyActive?: boolean;
  }): Promise<IngredientEntity[]> {
    return this.repo.listIngredients(filter);
  }

  async createPizza(input: CreatePizzaInput): Promise<PizzaEntity> {
    const existing = await this.repo.findPizzaBySlug(input.slug);
    if (existing) {
      throw new AppError(`Pizza slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
    }

    const category = await this.repo.findCategoryById(input.categoryId);
    if (!category) {
      throw new AppError('Referenced category not found', 404, 'CATEGORY_NOT_FOUND');
    }

    await this.assertRecipeIngredientsExist(input.recipeIngredients);

    try {
      return await this.repo.createPizza({
        ...input,
        categorySlug: category.slug,
      });
    } catch (err) {
      if (isDuplicateKeyOnField(err, 'slug')) {
        throw new AppError(`Pizza slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
      throw err;
    }
  }

  async updatePizza(id: string, input: UpdatePizzaInput): Promise<PizzaEntity> {
    if (input.slug) {
      const existing = await this.repo.findPizzaBySlug(input.slug);
      if (existing && existing.id !== id) {
        throw new AppError(`Pizza slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    }

    const patch: Partial<Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>> = { ...input };
    if (input.categoryId) {
      const category = await this.repo.findCategoryById(input.categoryId);
      if (!category) {
        throw new AppError('Referenced category not found', 404, 'CATEGORY_NOT_FOUND');
      }
      patch.categorySlug = category.slug;
    }

    if (input.recipeIngredients) {
      await this.assertRecipeIngredientsExist(input.recipeIngredients);
    }

    let updated: PizzaEntity | null;
    try {
      updated = await this.repo.updatePizza(id, patch);
    } catch (err) {
      if (input.slug && isDuplicateKeyOnField(err, 'slug')) {
        throw new AppError(`Pizza slug "${input.slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
      throw err;
    }
    if (!updated) {
      throw new AppError('Pizza not found', 404, 'PIZZA_NOT_FOUND');
    }
    return updated;
  }

  async listPizzas(filter?: {
    categorySlug?: string;
    onlyActive?: boolean;
    onlyFeatured?: boolean;
  }): Promise<PizzaEntity[]> {
    return this.repo.listPizzas(filter);
  }

  private async assertRecipeIngredientsExist(recipe: PizzaRecipeItem[]): Promise<void> {
    if (recipe.length === 0) return;
    const ids = Array.from(new Set(recipe.map((r) => r.ingredientId)));
    const found = await this.repo.findIngredientsByIds(ids);
    if (found.length !== ids.length) {
      throw new AppError(
        'One or more recipe ingredients do not exist',
        400,
        'INVALID_RECIPE_INGREDIENTS',
      );
    }
  }
}
