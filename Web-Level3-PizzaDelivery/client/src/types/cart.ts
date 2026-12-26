import type { OrderItemInput } from './api';

export interface CustomPizzaSpec {
  baseId: string;
  sauceId: string;
  cheeseId: string;
  vegetableIds: string[];
}

export interface CartItem {
  id: string;
  itemType: 'catalog' | 'custom';
  pizzaId?: string;
  customSpec?: CustomPizzaSpec;
  name: string;
  subtitle: string;
  unitPriceInr: number;
  quantity: number;
  image: string;
}

export interface DeliveryDetails {
  customerName: string;
  phone: string;
  deliveryAddress: string;
}

export function cartItemToOrderInput(item: CartItem): OrderItemInput {
  if (item.itemType === 'catalog' && item.pizzaId) {
    return {
      itemType: 'catalog',
      pizzaId: item.pizzaId,
      quantity: item.quantity,
    };
  }
  const spec = item.customSpec;
  return {
    itemType: 'custom',
    baseId: spec?.baseId ?? '',
    sauceId: spec?.sauceId ?? '',
    cheeseId: spec?.cheeseId ?? '',
    vegetableIds: spec?.vegetableIds ?? [],
    quantity: item.quantity,
  };
}
