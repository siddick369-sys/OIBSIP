import { describe, expect, it } from 'vitest';
import { AppError } from '../src/common/errors/AppError';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { computeAvailabilityStatus } from '../src/modules/catalog/catalog.types';
import {
  createIngredientSchema,
  createPizzaSchema,
  updateIngredientSchema,
} from '../src/modules/catalog/catalog.validators';
import { InventoryService } from '../src/modules/inventory/inventory.service';
import { adjustStockSchema } from '../src/modules/inventory/inventory.validators';
import { StockMovementModel } from '../src/modules/inventory/models/stockMovement.model';
import {
  InMemoryBusinessStore,
  InMemoryCatalogRepository,
  InMemoryInventoryRepository,
} from './helpers/inMemoryBusinessRepo';

describe('Catalog & Inventory Integrity (Unit + In-Memory)', () => {
  function setup() {
    const store = new InMemoryBusinessStore();
    const catalogRepo = new InMemoryCatalogRepository(store);
    const inventoryRepo = new InMemoryInventoryRepository(store);
    const catalogService = new CatalogService(catalogRepo);
    const inventoryService = new InventoryService(inventoryRepo);
    return { store, catalogRepo, inventoryRepo, catalogService, inventoryService };
  }

  it('rejects strict Zod violations (unknown fields, negative price, zero stock delta, negative restock)', () => {
    expect(() =>
      createIngredientSchema.parse({
        name: 'Mozzarella',
        slug: 'mozzarella',
        category: 'cheese',
        priceInr: -10,
      }),
    ).toThrow();

    expect(() =>
      updateIngredientSchema.parse({
        priceInr: 50,
        stockQuantity: 999, // Must only change via InventoryService
      }),
    ).toThrow();

    expect(() =>
      adjustStockSchema.parse({
        ingredientId: 'ing-1',
        type: 'Manual Adjustment',
        delta: 0,
        reason: 'No-op check',
      }),
    ).toThrow();

    expect(() =>
      adjustStockSchema.parse({
        ingredientId: 'ing-1',
        type: 'Restock',
        delta: -5,
        reason: 'Invalid negative restock',
      }),
    ).toThrow();
  });

  it('creates categories, ingredients, and pizzas with referential checks', async () => {
    const { catalogService } = setup();

    const vegCategory = await catalogService.createCategory({
      name: 'Veg Pizzas',
      slug: 'veg',
      description: 'Fresh vegetarian pizzas',
      displayOrder: 1,
      isActive: true,
    });

    const base = await catalogService.createIngredient({
      name: 'Classic Hand-Tossed',
      slug: 'classic-hand-tossed',
      category: 'base',
      description: 'Crispy golden crust',
      priceInr: 120,
      unit: 'pcs',
      stockQuantity: 25,
      lowStockThreshold: 5,
      isActive: true,
    });

    const pizza = await catalogService.createPizza(
      createPizzaSchema.parse({
        name: 'Margherita',
        slug: 'margherita',
        description: 'Classic tomato and mozzarella',
        categoryId: vegCategory.id,
        priceInr: 299,
        recipeIngredients: [{ ingredientId: base.id, quantity: 1 }],
      }),
    );

    expect(pizza.categorySlug).toBe('veg');
    await expect(
      catalogService.createPizza(
        createPizzaSchema.parse({
          name: 'Margherita Duplicate',
          slug: 'margherita',
          description: 'Duplicate slug test',
          categoryId: vegCategory.id,
          priceInr: 299,
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_SLUG' });
  });

  it('prevents negative stock, records StockMovement audit trail, and raises low-stock alerts', async () => {
    const { catalogService, inventoryService } = setup();

    const cheese = await catalogService.createIngredient({
      name: 'Fresh Mozzarella',
      slug: 'fresh-mozzarella',
      category: 'cheese',
      description: '100% dairy',
      priceInr: 80,
      unit: 'pcs',
      stockQuantity: 8,
      lowStockThreshold: 5,
      isActive: true,
    });

    // Deduct 4 -> stock becomes 4 (<= threshold 5 -> low_stock alert)
    const res1 = await inventoryService.adjustStock(
      {
        ingredientId: cheese.id,
        type: 'Manual Adjustment',
        delta: -4,
        reason: 'Kitchen prep usage',
        idempotencyKey: 'adj-prep-001',
      },
      'admin-1',
    );

    expect(res1.ingredient.stockQuantity).toBe(4);
    expect(res1.movement.previousQuantity).toBe(8);
    expect(res1.movement.delta).toBe(-4);
    expect(res1.movement.newQuantity).toBe(4);
    expect(res1.lowStockAlert?.status).toBe('low_stock');

    // Idempotent replay should not deduct again
    const replay = await inventoryService.adjustStock(
      {
        ingredientId: cheese.id,
        type: 'Manual Adjustment',
        delta: -4,
        reason: 'Kitchen prep usage',
        idempotencyKey: 'adj-prep-001',
      },
      'admin-1',
    );
    expect(replay.ingredient.stockQuantity).toBe(4);
    expect(replay.movement.id).toBe(res1.movement.id);

    // Attempt to deduct 5 from remaining 4 -> 409 INSUFFICIENT_STOCK, stock unchanged
    await expect(
      inventoryService.adjustStock(
        {
          ingredientId: cheese.id,
          type: 'Manual Adjustment',
          delta: -5,
          reason: 'Over-deduction test',
        },
        'admin-1',
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INSUFFICIENT_STOCK' });

    const alerts = await inventoryService.listLowStockAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].stockQuantity).toBe(4);
    expect(computeAvailabilityStatus(0, 5)).toBe('out_of_stock');

    const movements = await inventoryService.listStockMovements({ ingredientId: cheese.id });
    expect(movements).toHaveLength(1);
  });

  it('rolls back multi-ingredient order deduction if any ingredient lacks stock', async () => {
    const { catalogService, inventoryService, inventoryRepo } = setup();

    const base = await catalogService.createIngredient({
      name: 'Thin Crust',
      slug: 'thin-crust',
      category: 'base',
      description: 'Thin base',
      priceInr: 110,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
    });

    const sauce = await catalogService.createIngredient({
      name: 'Pesto Sauce',
      slug: 'pesto-sauce',
      category: 'sauce',
      description: 'Basil pesto',
      priceInr: 60,
      unit: 'pcs',
      stockQuantity: 1,
      lowStockThreshold: 2,
      isActive: true,
    });

    await expect(
      inventoryService.deductForOrder(
        'order-rollback-1',
        [
          { ingredientId: base.id, quantity: 3 },
          { ingredientId: sauce.id, quantity: 2 }, // Fails!
        ],
        'user-1',
      ),
    ).rejects.toThrow(AppError);

    // Base stock must be rolled back to 10, with 0 movements recorded
    const baseAfter = await inventoryRepo.findIngredientById(base.id);
    expect(baseAfter?.stockQuantity).toBe(10);
    const movements = await inventoryService.listStockMovements({ orderId: 'order-rollback-1' });
    expect(movements).toHaveLength(0);
  });

  it('prevents negative stock under concurrent deductions', async () => {
    const { catalogService, inventoryService, inventoryRepo } = setup();

    const base = await catalogService.createIngredient({
      name: 'Pan Crust',
      slug: 'pan-crust',
      category: 'base',
      description: 'Deep pan',
      priceInr: 130,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
    });

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, idx) =>
        inventoryService.adjustStock(
          {
            ingredientId: base.id,
            type: 'Manual Adjustment',
            delta: -3,
            reason: `Concurrent batch ${idx}`,
          },
          'admin-1',
        ),
      ),
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(3);
    expect(rejected).toHaveLength(2);

    const finalIng = await inventoryRepo.findIngredientById(base.id);
    expect(finalIng?.stockQuantity).toBe(1);
  });

  it('handles E11000 duplicate slug, StockMovement idempotency mismatch, and precision/zero-delta guards', async () => {
    const { catalogService, inventoryService } = setup();

    const cheese = await catalogService.createIngredient({
      name: 'Cheddar',
      slug: 'cheddar',
      category: 'cheese',
      description: 'Aged cheddar',
      priceInr: 75.5,
      unit: 'pcs',
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
    });

    // Concurrent duplicate slug race hits E11000 and maps to 409 DUPLICATE_SLUG
    const slugRace = await Promise.allSettled([
      catalogService.createIngredient({
        name: 'Gouda',
        slug: 'gouda',
        category: 'cheese',
        description: 'Smoked gouda',
        priceInr: 95,
        unit: 'pcs',
        stockQuantity: 5,
        lowStockThreshold: 2,
        isActive: true,
      }),
      catalogService.createIngredient({
        name: 'Gouda Copy',
        slug: 'gouda',
        category: 'cheese',
        description: 'Duplicate slug race',
        priceInr: 95,
        unit: 'pcs',
        stockQuantity: 5,
        lowStockThreshold: 2,
        isActive: true,
      }),
    ]);
    expect(slugRace.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejectedSlug = slugRace.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejectedSlug.reason).toMatchObject({ statusCode: 409, code: 'DUPLICATE_SLUG' });

    // StockMovement idempotency payload mismatch -> 409 IDEMPOTENCY_KEY_CONFLICT
    await inventoryService.adjustStock(
      {
        ingredientId: cheese.id,
        type: 'Restock',
        delta: 5,
        reason: 'Morning delivery',
        idempotencyKey: 'restock-key-001',
      },
      'admin-1',
    );
    await expect(
      inventoryService.adjustStock(
        {
          ingredientId: cheese.id,
          type: 'Restock',
          delta: 10, // Mismatched delta
          reason: 'Morning delivery',
          idempotencyKey: 'restock-key-001',
        },
        'admin-1',
      ),
    ).rejects.toMatchObject({ statusCode: 409, code: 'IDEMPOTENCY_KEY_CONFLICT' });

    // Precision & schema-level zero-delta guards
    expect(() =>
      createIngredientSchema.parse({
        name: 'Bad Price',
        slug: 'bad-price',
        category: 'cheese',
        priceInr: 10.999,
      }),
    ).toThrow();

    expect(() =>
      adjustStockSchema.parse({
        ingredientId: cheese.id,
        type: 'Manual Adjustment',
        delta: 0.1234,
        reason: 'Too many decimals',
      }),
    ).toThrow();

    const zeroDeltaDoc = new StockMovementModel({
      ingredientId: cheese.id,
      ingredientName: cheese.name,
      type: 'Manual Adjustment',
      previousQuantity: 10,
      delta: 0,
      newQuantity: 10,
      unit: 'pcs',
      reason: 'Zero delta schema check',
    });
    expect(zeroDeltaDoc.validateSync()?.errors.delta).toBeDefined();
  });
});
