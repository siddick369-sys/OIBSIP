import type { ClientSession } from 'mongoose';
import type {
  CategoryEntity,
  IngredientCategory,
  IngredientEntity,
  PizzaEntity,
} from './catalog.types';
import { CategoryModel } from './models/category.model';
import { IngredientModel } from './models/ingredient.model';
import { PizzaModel } from './models/pizza.model';

export interface CatalogRepository {
  // Categories
  createCategory(
    input: Omit<CategoryEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CategoryEntity>;
  findCategoryById(id: string): Promise<CategoryEntity | null>;
  findCategoryBySlug(slug: string): Promise<CategoryEntity | null>;
  listCategories(onlyActive?: boolean): Promise<CategoryEntity[]>;
  updateCategory(
    id: string,
    patch: Partial<Omit<CategoryEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<CategoryEntity | null>;

  // Ingredients
  createIngredient(
    input: Omit<IngredientEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<IngredientEntity>;
  findIngredientById(id: string): Promise<IngredientEntity | null>;
  findIngredientBySlug(slug: string): Promise<IngredientEntity | null>;
  findIngredientsByIds(ids: string[]): Promise<IngredientEntity[]>;
  listIngredients(filter?: {
    category?: IngredientCategory;
    onlyActive?: boolean;
  }): Promise<IngredientEntity[]>;
  updateIngredient(
    id: string,
    patch: Partial<Omit<IngredientEntity, 'id' | 'stockQuantity' | 'createdAt' | 'updatedAt'>>,
  ): Promise<IngredientEntity | null>;

  // Pizzas
  createPizza(input: Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>): Promise<PizzaEntity>;
  findPizzaById(id: string): Promise<PizzaEntity | null>;
  findPizzaBySlug(slug: string): Promise<PizzaEntity | null>;
  findPizzasByIds(ids: string[]): Promise<PizzaEntity[]>;
  listPizzas(filter?: {
    categorySlug?: string;
    onlyActive?: boolean;
    onlyFeatured?: boolean;
  }): Promise<PizzaEntity[]>;
  updatePizza(
    id: string,
    patch: Partial<Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<PizzaEntity | null>;
}

function mapCategory(doc: {
  _id: unknown;
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CategoryEntity {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    displayOrder: doc.displayOrder,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function mapIngredient(doc: {
  _id: unknown;
  name: string;
  slug: string;
  category: IngredientCategory;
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

function mapPizza(doc: {
  _id: unknown;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  categorySlug: string;
  priceInr: number;
  imageUrl: string;
  recipeIngredients: { ingredientId: string; quantity: number }[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): PizzaEntity {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    categoryId: doc.categoryId,
    categorySlug: doc.categorySlug,
    priceInr: doc.priceInr,
    imageUrl: doc.imageUrl,
    recipeIngredients: doc.recipeIngredients.map((item) => ({
      ingredientId: item.ingredientId,
      quantity: item.quantity,
    })),
    isFeatured: doc.isFeatured,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongooseCatalogRepository implements CatalogRepository {
  constructor(private readonly session: ClientSession | null = null) {}

  async createCategory(
    input: Omit<CategoryEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CategoryEntity> {
    const [doc] = await CategoryModel.create([input], { session: this.session ?? undefined });
    return mapCategory(doc);
  }

  async findCategoryById(id: string): Promise<CategoryEntity | null> {
    const doc = await CategoryModel.findById(id).session(this.session).lean();
    return doc ? mapCategory(doc) : null;
  }

  async findCategoryBySlug(slug: string): Promise<CategoryEntity | null> {
    const doc = await CategoryModel.findOne({ slug: slug.toLowerCase() })
      .session(this.session)
      .lean();
    return doc ? mapCategory(doc) : null;
  }

  async listCategories(onlyActive = false): Promise<CategoryEntity[]> {
    const query = onlyActive ? { isActive: true } : {};
    const docs = await CategoryModel.find(query)
      .sort({ displayOrder: 1, name: 1 })
      .session(this.session)
      .lean();
    return docs.map(mapCategory);
  }

  async updateCategory(
    id: string,
    patch: Partial<Omit<CategoryEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<CategoryEntity | null> {
    const doc = await CategoryModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapCategory(doc) : null;
  }

  async createIngredient(
    input: Omit<IngredientEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<IngredientEntity> {
    const [doc] = await IngredientModel.create([input], { session: this.session ?? undefined });
    return mapIngredient(doc);
  }

  async findIngredientById(id: string): Promise<IngredientEntity | null> {
    const doc = await IngredientModel.findById(id).session(this.session).lean();
    return doc ? mapIngredient(doc) : null;
  }

  async findIngredientBySlug(slug: string): Promise<IngredientEntity | null> {
    const doc = await IngredientModel.findOne({ slug: slug.toLowerCase() })
      .session(this.session)
      .lean();
    return doc ? mapIngredient(doc) : null;
  }

  async findIngredientsByIds(ids: string[]): Promise<IngredientEntity[]> {
    if (ids.length === 0) return [];
    const docs = await IngredientModel.find({ _id: { $in: ids } })
      .session(this.session)
      .lean();
    return docs.map(mapIngredient);
  }

  async listIngredients(filter?: {
    category?: IngredientCategory;
    onlyActive?: boolean;
  }): Promise<IngredientEntity[]> {
    const query: Record<string, unknown> = {};
    if (filter?.category) query.category = filter.category;
    if (filter?.onlyActive) query.isActive = true;
    const docs = await IngredientModel.find(query)
      .sort({ category: 1, name: 1 })
      .session(this.session)
      .lean();
    return docs.map(mapIngredient);
  }

  async updateIngredient(
    id: string,
    patch: Partial<Omit<IngredientEntity, 'id' | 'stockQuantity' | 'createdAt' | 'updatedAt'>>,
  ): Promise<IngredientEntity | null> {
    const doc = await IngredientModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapIngredient(doc) : null;
  }

  async createPizza(
    input: Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<PizzaEntity> {
    const [doc] = await PizzaModel.create([input], { session: this.session ?? undefined });
    return mapPizza(doc);
  }

  async findPizzaById(id: string): Promise<PizzaEntity | null> {
    const doc = await PizzaModel.findById(id).session(this.session).lean();
    return doc ? mapPizza(doc) : null;
  }

  async findPizzaBySlug(slug: string): Promise<PizzaEntity | null> {
    const doc = await PizzaModel.findOne({ slug: slug.toLowerCase() })
      .session(this.session)
      .lean();
    return doc ? mapPizza(doc) : null;
  }

  async findPizzasByIds(ids: string[]): Promise<PizzaEntity[]> {
    if (ids.length === 0) return [];
    const docs = await PizzaModel.find({ _id: { $in: ids } })
      .session(this.session)
      .lean();
    return docs.map(mapPizza);
  }

  async listPizzas(filter?: {
    categorySlug?: string;
    onlyActive?: boolean;
    onlyFeatured?: boolean;
  }): Promise<PizzaEntity[]> {
    const query: Record<string, unknown> = {};
    if (filter?.categorySlug) query.categorySlug = filter.categorySlug.toLowerCase();
    if (filter?.onlyActive) query.isActive = true;
    if (filter?.onlyFeatured) query.isFeatured = true;
    const docs = await PizzaModel.find(query)
      .sort({ isFeatured: -1, priceInr: 1, name: 1 })
      .session(this.session)
      .lean();
    return docs.map(mapPizza);
  }

  async updatePizza(
    id: string,
    patch: Partial<Omit<PizzaEntity, 'id' | 'createdAt' | 'updatedAt'>>,
  ): Promise<PizzaEntity | null> {
    const doc = await PizzaModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, runValidators: true, session: this.session ?? undefined },
    ).lean();
    return doc ? mapPizza(doc) : null;
  }
}
