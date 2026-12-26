import '../config/env';
import mongoose from 'mongoose';
import { getConfig } from '../config/env';
import { createLogger } from '../config/logger';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { CategoryModel } from '../modules/catalog/models/category.model';
import { IngredientModel } from '../modules/catalog/models/ingredient.model';
import { PizzaModel } from '../modules/catalog/models/pizza.model';
import {
  createCategorySchema,
  createIngredientSchema,
  createPizzaSchema,
} from '../modules/catalog/catalog.validators';

function assertLocalDevEnvironment(): string {
  const config = getConfig();
  if (config.NODE_ENV === 'production') {
    throw new Error('Refusing to run local dev seed in production NODE_ENV');
  }
  const uri = config.MONGODB_URI.trim();
  const isLocalMongo = /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(uri);
  if (!isLocalMongo) {
    throw new Error(
      'Refusing to seed non-local MONGODB_URI. Only local mongodb://127.0.0.1 or mongodb://localhost is permitted.',
    );
  }
  return uri;
}

const DEMO_CATEGORIES = [
  {
    name: 'Signature Pizzas',
    slug: 'signature-pizzas',
    description: 'Chef-crafted artisan pies with house sauces and slow-fermented dough.',
    displayOrder: 1,
    isActive: true,
  },
  {
    name: 'Classic Favorites',
    slug: 'classic-favorites',
    description: 'Timeless pizzeria staples baked crisp and served hot.',
    displayOrder: 2,
    isActive: true,
  },
  {
    name: 'Gourmet Veg',
    slug: 'gourmet-veg',
    description: 'Garden-fresh vegetables layered over melted mozzarella.',
    displayOrder: 3,
    isActive: true,
  },
];

const DEMO_INGREDIENTS = [
  // 5 Bases
  {
    name: 'Classic Hand-Tossed',
    slug: 'classic-hand-tossed',
    category: 'base',
    description: 'Light, airy traditional crust with a golden edge.',
    priceInr: 120,
    unit: 'pcs',
    stockQuantity: 50,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Thin Crust',
    slug: 'thin-crust',
    category: 'base',
    description: 'Crisp, cracker-thin crust for maximum topping flavor.',
    priceInr: 130,
    unit: 'pcs',
    stockQuantity: 40,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Cheese Burst',
    slug: 'cheese-burst',
    category: 'base',
    description: 'Stuffed molten cheese rim for extra indulgence.',
    priceInr: 180,
    unit: 'pcs',
    stockQuantity: 30,
    lowStockThreshold: 8,
    isActive: true,
  },
  {
    name: 'Whole Wheat',
    slug: 'whole-wheat',
    category: 'base',
    description: 'Nutty whole-grain dough baked light and wholesome.',
    priceInr: 140,
    unit: 'pcs',
    stockQuantity: 25,
    lowStockThreshold: 8,
    isActive: true,
  },
  {
    name: 'Neapolitan Sourdough',
    slug: 'neapolitan-sourdough',
    category: 'base',
    description: '48-hour fermented sourdough base with charred blisters.',
    priceInr: 160,
    unit: 'pcs',
    stockQuantity: 5,
    lowStockThreshold: 10,
    isActive: true,
  },
  // 5 Sauces
  {
    name: 'San Marzano Marinara',
    slug: 'san-marzano-marinara',
    category: 'sauce',
    description: 'Bright crushed tomato sauce with oregano and sea salt.',
    priceInr: 40,
    unit: 'pcs',
    stockQuantity: 60,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Spicy Arrabbiata',
    slug: 'spicy-arrabbiata',
    category: 'sauce',
    description: 'Fiery chili-garlic tomato sauce with crushed red pepper.',
    priceInr: 45,
    unit: 'pcs',
    stockQuantity: 45,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Roasted Garlic Pesto',
    slug: 'roasted-garlic-pesto',
    category: 'sauce',
    description: 'Fragrant basil pesto blended with roasted garlic.',
    priceInr: 55,
    unit: 'pcs',
    stockQuantity: 35,
    lowStockThreshold: 8,
    isActive: true,
  },
  {
    name: 'Creamy Alfredo',
    slug: 'creamy-alfredo',
    category: 'sauce',
    description: 'Velvety parmesan cream base with cracked black pepper.',
    priceInr: 50,
    unit: 'pcs',
    stockQuantity: 30,
    lowStockThreshold: 8,
    isActive: true,
  },
  {
    name: 'Smoky BBQ',
    slug: 'smoky-bbq',
    category: 'sauce',
    description: 'Tangy hickory-smoked glaze with mild spice.',
    priceInr: 45,
    unit: 'pcs',
    stockQuantity: 25,
    lowStockThreshold: 8,
    isActive: true,
  },
  // 2 Cheeses
  {
    name: 'Fresh Mozzarella',
    slug: 'fresh-mozzarella',
    category: 'cheese',
    description: 'Creamy fior di latte mozzarella.',
    priceInr: 70,
    unit: 'pcs',
    stockQuantity: 80,
    lowStockThreshold: 15,
    isActive: true,
  },
  {
    name: 'Aged Cheddar Blend',
    slug: 'aged-cheddar-blend',
    category: 'cheese',
    description: 'Sharp cheddar and mozzarella melt.',
    priceInr: 85,
    unit: 'pcs',
    stockQuantity: 40,
    lowStockThreshold: 10,
    isActive: true,
  },
  // 4 Vegetables (1 out-of-stock to verify builder enforcement)
  {
    name: 'Sweet Basil',
    slug: 'sweet-basil',
    category: 'vegetable',
    description: 'Fresh aromatic basil leaves.',
    priceInr: 25,
    unit: 'pcs',
    stockQuantity: 50,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Roasted Bell Peppers',
    slug: 'roasted-bell-peppers',
    category: 'vegetable',
    description: 'Char-roasted red and yellow bell peppers.',
    priceInr: 35,
    unit: 'pcs',
    stockQuantity: 45,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Kalamata Olives',
    slug: 'kalamata-olives',
    category: 'vegetable',
    description: 'Briny sliced Mediterranean olives.',
    priceInr: 45,
    unit: 'pcs',
    stockQuantity: 40,
    lowStockThreshold: 10,
    isActive: true,
  },
  {
    name: 'Caramelized Onions',
    slug: 'caramelized-onions',
    category: 'vegetable',
    description: 'Slow-cooked sweet onions (temporarily out of stock).',
    priceInr: 30,
    unit: 'pcs',
    stockQuantity: 0,
    lowStockThreshold: 10,
    isActive: true,
  },
] as const;

async function main(): Promise<void> {
  const uri = assertLocalDevEnvironment();
  const logger = createLogger('info', true);
  const connected = await connectDatabase(uri, logger);
  if (!connected) {
    throw new Error('Failed to connect to local MongoDB');
  }

  try {
    const categoryIdBySlug = new Map<string, string>();
    for (const rawCat of DEMO_CATEGORIES) {
      const cat = createCategorySchema.parse(rawCat);
      const doc = await CategoryModel.findOneAndUpdate(
        { slug: cat.slug },
        { $set: cat },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      categoryIdBySlug.set(doc.slug, doc._id.toString());
    }

    const ingredientIdBySlug = new Map<string, string>();
    for (const rawIng of DEMO_INGREDIENTS) {
      const ing = createIngredientSchema.parse(rawIng);
      const doc = await IngredientModel.findOneAndUpdate(
        { slug: ing.slug },
        { $set: ing },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      ingredientIdBySlug.set(doc.slug, doc._id.toString());
    }

    const pizzaSeeds = [
      {
        name: 'Margherita Classica',
        slug: 'margherita-classica',
        description: 'San Marzano marinara, fresh mozzarella, and sweet basil on hand-tossed crust.',
        categorySlug: 'classic-favorites',
        priceInr: 299,
        imageUrl: '',
        isFeatured: true,
        isActive: true,
        recipeSlugs: ['classic-hand-tossed', 'san-marzano-marinara', 'fresh-mozzarella', 'sweet-basil'],
      },
      {
        name: 'Farmhouse Harvest',
        slug: 'farmhouse-harvest',
        description: 'Crisp thin crust topped with marinara, mozzarella, roasted peppers, and olives.',
        categorySlug: 'gourmet-veg',
        priceInr: 399,
        imageUrl: '',
        isFeatured: true,
        isActive: true,
        recipeSlugs: ['thin-crust', 'san-marzano-marinara', 'fresh-mozzarella', 'roasted-bell-peppers', 'kalamata-olives'],
      },
      {
        name: 'Pesto Verde',
        slug: 'pesto-verde',
        description: 'Sourdough base with roasted garlic pesto, fresh mozzarella, and sweet basil.',
        categorySlug: 'signature-pizzas',
        priceInr: 449,
        imageUrl: '',
        isFeatured: true,
        isActive: true,
        recipeSlugs: ['neapolitan-sourdough', 'roasted-garlic-pesto', 'fresh-mozzarella', 'sweet-basil'],
      },
      {
        name: 'Smoky BBQ Melt',
        slug: 'smoky-bbq-melt',
        description: 'Cheese burst crust layered with smoky BBQ sauce, aged cheddar, and roasted peppers.',
        categorySlug: 'signature-pizzas',
        priceInr: 429,
        imageUrl: '',
        isFeatured: false,
        isActive: true,
        recipeSlugs: ['cheese-burst', 'smoky-bbq', 'aged-cheddar-blend', 'roasted-bell-peppers'],
      },
    ];

    for (const seed of pizzaSeeds) {
      const categoryId = categoryIdBySlug.get(seed.categorySlug);
      if (!categoryId) {
        throw new Error(`Missing category for slug: ${seed.categorySlug}`);
      }
      const recipeIngredients = seed.recipeSlugs.map((slug) => {
        const ingredientId = ingredientIdBySlug.get(slug);
        if (!ingredientId) {
          throw new Error(`Missing ingredient for slug: ${slug}`);
        }
        return { ingredientId, quantity: 1 };
      });

      const parsedPizza = createPizzaSchema.parse({
        name: seed.name,
        slug: seed.slug,
        description: seed.description,
        categoryId,
        priceInr: seed.priceInr,
        imageUrl: seed.imageUrl,
        recipeIngredients,
        isFeatured: seed.isFeatured,
        isActive: seed.isActive,
      });

      await PizzaModel.findOneAndUpdate(
        { slug: parsedPizza.slug },
        { $set: { ...parsedPizza, categorySlug: seed.categorySlug } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    }

    const [categories, ingredients, pizzas] = await Promise.all([
      CategoryModel.countDocuments(),
      IngredientModel.countDocuments(),
      PizzaModel.countDocuments(),
    ]);

    console.log(
      JSON.stringify({
        seeded: true,
        db: mongoose.connection.name,
        counts: { categories, ingredients, pizzas },
      }),
    );
  } finally {
    await disconnectDatabase(logger);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
