import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CatalogIngredient, CatalogPizza, OrderItemInput } from '../types/api';
import { cartItemToOrderInput, type CartItem } from '../types/cart';

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotalEstimateInr: number;
  deliveryFeeEstimateInr: number;
  totalEstimateInr: number;
  addCatalogPizza: (pizza: CatalogPizza) => void;
  addCustomPizza: (params: {
    base: CatalogIngredient;
    sauce: CatalogIngredient;
    cheese: CatalogIngredient;
    vegetables: CatalogIngredient[];
    unitPriceInr: number;
  }) => void;
  updateQuantity: (itemId: string, delta: number) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  toOrderItemInputs: () => OrderItemInput[];
}

const STORAGE_KEY = 'slicecraft_cart_v1';
export const ESTIMATED_DELIVERY_FEE_INR = 49;
export const ESTIMATED_FREE_DELIVERY_THRESHOLD_INR = 499;

/**
 * Indicative frontend delivery fee estimate matching the backend rule.
 * Server-side `/orders/quote` remains the sole financial authority at checkout.
 */
export function calculateEstimatedDeliveryFeeInr(subtotalInr: number): number {
  if (!Number.isFinite(subtotalInr) || subtotalInr <= 0) return 0;
  return subtotalInr >= ESTIMATED_FREE_DELIVERY_THRESHOLD_INR ? 0 : ESTIMATED_DELIVERY_FEE_INR;
}
const FALLBACK_MENU_IMAGE = '/assets/menu-pepperoni.jpg';
const BUILDER_IMAGE = '/assets/builder-local-0.jpg';

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CartItem[];
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (item) =>
              item &&
              typeof item.id === 'string' &&
              (item.itemType === 'catalog' || item.itemType === 'custom') &&
              typeof item.quantity === 'number' &&
              item.quantity > 0,
          );
        }
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addCatalogPizza = useCallback((pizza: CatalogPizza) => {
    const cartId = `catalog:${pizza.id}`;
    setItems((prev) => {
      const existing = prev.find((item) => item.id === cartId);
      if (existing) {
        return prev.map((item) =>
          item.id === cartId ? { ...item, quantity: Math.min(20, item.quantity + 1) } : item,
        );
      }
      return [
        ...prev,
        {
          id: cartId,
          itemType: 'catalog',
          pizzaId: pizza.id,
          name: pizza.name,
          subtitle: pizza.description,
          unitPriceInr: pizza.priceInr,
          quantity: 1,
          image: pizza.imageUrl || FALLBACK_MENU_IMAGE,
        },
      ];
    });
  }, []);

  const addCustomPizza = useCallback(
    ({
      base,
      sauce,
      cheese,
      vegetables,
      unitPriceInr,
    }: {
      base: CatalogIngredient;
      sauce: CatalogIngredient;
      cheese: CatalogIngredient;
      vegetables: CatalogIngredient[];
      unitPriceInr: number;
    }) => {
      const vegIds = [...vegetables].map((v) => v.id).sort();
      const cartId = `custom:${base.id}:${sauce.id}:${cheese.id}:${vegIds.join(',')}`;
      const vegLabels =
        vegetables.length > 0 ? vegetables.map((v) => v.name).join(', ') : 'No extra vegetables';
      const subtitle = `${base.name}, ${sauce.name}, ${cheese.name}, ${vegLabels}`;

      setItems((prev) => {
        const existing = prev.find((item) => item.id === cartId);
        if (existing) {
          return prev.map((item) =>
            item.id === cartId
              ? { ...item, quantity: Math.min(20, item.quantity + 1), unitPriceInr }
              : item,
          );
        }
        return [
          ...prev,
          {
            id: cartId,
            itemType: 'custom',
            customSpec: {
              baseId: base.id,
              sauceId: sauce.id,
              cheeseId: cheese.id,
              vegetableIds: vegIds,
            },
            name: 'Custom Craft Pizza',
            subtitle,
            unitPriceInr,
            quantity: 1,
            image: BUILDER_IMAGE,
          },
        ];
      });
    },
    [],
  );

  const updateQuantity = useCallback((itemId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) =>
          item.id === itemId
            ? { ...item, quantity: Math.min(20, item.quantity + delta) }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }, []);

  const removeItem = useCallback((itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const toOrderItemInputs = useCallback(
    () => items.map(cartItemToOrderInput),
    [items],
  );

  const value = useMemo<CartContextValue>(() => {
    const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const rawSubtotal = items.reduce(
      (sum, item) => sum + item.unitPriceInr * item.quantity,
      0,
    );
    const subtotalEstimateInr = Math.round(rawSubtotal * 100) / 100;
    const deliveryFeeEstimateInr =
      items.length > 0 ? calculateEstimatedDeliveryFeeInr(subtotalEstimateInr) : 0;
    return {
      items,
      totalCount,
      subtotalEstimateInr,
      deliveryFeeEstimateInr,
      totalEstimateInr: Math.round((subtotalEstimateInr + deliveryFeeEstimateInr) * 100) / 100,
      addCatalogPizza,
      addCustomPizza,
      updateQuantity,
      removeItem,
      clearCart,
      toOrderItemInputs,
    };
  }, [
    items,
    addCatalogPizza,
    addCustomPizza,
    updateQuantity,
    removeItem,
    clearCart,
    toOrderItemInputs,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
