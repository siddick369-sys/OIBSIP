import type { AdminKpi, AdminOrderRow, InventoryItem, StockMovement } from '../types/admin';
import type { CartItem, DeliveryDetails } from '../types/cart';
import type { NotificationItem, StoreSettings } from '../types/notification';
import type { Order, OrderRecord } from '../types/order';
import type { BuilderOption, PizzaItem } from '../types/pizza';
import type { CustomerProfile } from '../types/user';

/**
 * Demonstration data only (Phases P1–P2).
 * All prices are in INR (₹) for Razorpay TEST MODE consistency.
 * Will be replaced by MongoDB + Express API data in Phases P3–P5.
 */

export const DEMO_HERO_IMAGE = '/assets/landing-local-0.jpg';
export const DEMO_BUILDER_PREVIEW_IMAGE = '/assets/builder-local-0.jpg';
export const DEMO_DELIVERY_FEE_INR = 49;

export const DEMO_PIZZAS: PizzaItem[] = [
  {
    id: 'margherita-classica',
    name: 'Margherita Classica',
    description: 'San Marzano tomato sauce, fior di latte mozzarella, fresh basil, olive oil.',
    category: 'classic',
    priceInr: 299,
    image: '/assets/landing-local-0.jpg',
    availability: 'available',
    isActive: true,
    ingredients: ['Neapolitan Sourdough', 'San Marzano Tomato', 'Fior di Latte Mozzarella'],
    isDemoData: true,
  },
  {
    id: 'spicy-cup-pepperoni',
    name: 'Spicy Cup Pepperoni',
    description: 'Crisp cupped pepperoni, aged provolone, oregano, and chili-infused honey.',
    category: 'meat',
    priceInr: 399,
    image: '/assets/menu-pepperoni.jpg',
    availability: 'available',
    isActive: true,
    ingredients: ['Neapolitan Sourdough', 'San Marzano Tomato', 'Aged Provolone & Cheddar'],
    isDemoData: true,
  },
  {
    id: 'truffle-wild-mushroom',
    name: 'Truffle Wild Mushroom',
    description: 'Roasted cremini & shiitake mushrooms, garlic cream, thyme, fontina cheese.',
    category: 'veg',
    priceInr: 419,
    image: '/assets/builder-local-0.jpg',
    availability: 'low_stock',
    isActive: true,
    ingredients: ['Neapolitan Sourdough', 'Roasted Garlic Cream', 'Roasted Mushrooms'],
    isDemoData: true,
  },
  {
    id: 'mediterranean-garden',
    name: 'Mediterranean Garden',
    description: 'Charred bell peppers, Kalamata olives, red onion, cherry tomatoes, arugula.',
    category: 'veg',
    priceInr: 349,
    image: '/assets/landing-local-0.jpg',
    availability: 'available',
    isActive: true,
    ingredients: [
      'Thin Roman Crispy',
      'San Marzano Tomato',
      'Charred Bell Peppers',
      'Kalamata Olives',
    ],
    isDemoData: true,
  },
];

export const DEMO_BUILDER_BASES: BuilderOption[] = [
  { id: 'neapolitan-sourdough', label: 'Neapolitan Sourdough', description: '48-hour cold-fermented airy crust', priceInr: 199 },
  { id: 'thin-roman-crispy', label: 'Thin Roman Crispy', description: 'Ultra-crisp stone-baked cracker crust', priceInr: 229 },
  { id: 'whole-wheat-artisan', label: 'Whole Wheat Artisan', description: 'Nutty stone-ground whole grain dough', priceInr: 219 },
  { id: 'deep-pan-detroit', label: 'Deep Pan Detroit', description: 'Thick, golden caramelized edge', priceInr: 249 },
  { id: 'gluten-free-cauliflower', label: 'Gluten-Free Cauliflower', description: 'Light, herb-seasoned gluten-free base', priceInr: 269 },
];

export const DEMO_BUILDER_SAUCES: BuilderOption[] = [
  { id: 'san-marzano-tomato', label: 'San Marzano Tomato', description: 'Crushed Italian plum tomatoes & sea salt', priceInr: 0 },
  { id: 'roasted-garlic-cream', label: 'Roasted Garlic Cream', description: 'Velvety white sauce with slow-roasted garlic', priceInr: 30 },
  { id: 'basil-pesto-genovese', label: 'Basil Pesto Genovese', description: 'Sweet basil, pine nuts, aged parmesan', priceInr: 45 },
  { id: 'spicy-arrabbiata', label: 'Spicy Arrabbiata', description: 'Calabrian chili & fire-roasted tomato', priceInr: 25 },
  { id: 'smoky-bbq-glaze', label: 'Smoky BBQ Glaze', description: 'Hickory-smoked molasses & tangy tomato', priceInr: 25 },
];

export const DEMO_BUILDER_CHEESES: BuilderOption[] = [
  { id: 'fior-di-latte', label: 'Fior di Latte Mozzarella', description: "Fresh pulled cow's milk mozzarella", priceInr: 0 },
  { id: 'aged-provolone-cheddar', label: 'Aged Provolone & Cheddar', description: 'Sharp, rich golden melt', priceInr: 40 },
  { id: 'vegan-cashew-mozzarella', label: 'Vegan Cashew Mozzarella', description: '100% plant-based creamy melt', priceInr: 60 },
];

export const DEMO_BUILDER_VEGETABLES: BuilderOption[] = [
  { id: 'roasted-mushrooms', label: 'Roasted Mushrooms', description: 'Wood-roasted cremini', priceInr: 25 },
  { id: 'charred-bell-peppers', label: 'Charred Bell Peppers', description: 'Sweet red & yellow peppers', priceInr: 25 },
  { id: 'kalamata-olives', label: 'Kalamata Olives', description: 'Brined Greek olives', priceInr: 25 },
  { id: 'caramelized-red-onion', label: 'Caramelized Red Onion', description: 'Slow-cooked sweet onions', priceInr: 25 },
  { id: 'baby-spinach-arugula', label: 'Baby Spinach & Arugula', description: 'Fresh peppery greens', priceInr: 25 },
  { id: 'pickled-jalapenos', label: 'Pickled Jalapenos', description: 'Crisp tangy heat', priceInr: 25 },
];

export const DEMO_INITIAL_CART: CartItem[] = [
  {
    id: 'demo-margherita',
    itemType: 'catalog',
    pizzaId: 'demo-margherita',
    name: 'Margherita Classica',
    subtitle: 'Standard Neapolitan Sourdough',
    unitPriceInr: 299,
    quantity: 1,
    image: '/assets/checkout-local-0.jpg',
  },
  {
    id: 'demo-custom-craft',
    itemType: 'custom',
    name: 'Custom Craft Pizza',
    subtitle: 'Thin Roman Crispy, Roasted Garlic Cream, Fior di Latte Mozzarella, Roasted Mushrooms, Kalamata Olives',
    unitPriceInr: 309,
    quantity: 1,
    image: '/assets/builder-local-0.jpg',
  },
];

export const DEMO_DELIVERY_DEFAULTS: DeliveryDetails = {
  customerName: 'Aarav Mehta',
  phone: '+91 98201 44120',
  deliveryAddress: '42 Linking Road, Bandra West, Mumbai 400050',
};

export const DEMO_CUSTOMER_PROFILE: CustomerProfile = {
  userId: 'demo-user-01',
  fullName: 'Aarav Mehta',
  email: 'aarav.mehta@example.in',
  phone: '+91 98201 44120',
  streetAddress: '42 Linking Road, Bandra West',
  city: 'Mumbai',
  postalCode: '400050',
};

export const DEMO_TRACKED_ORDER: OrderRecord = {
  id: '#SC-4821',
  customerName: 'Aarav Mehta',
  totalInr: 657,
  status: 'In Kitchen',
  paymentLabel: 'Test Mode Preview (Not Charged)',
  receivedAt: '7:12 PM',
  estimatedDelivery: '7:38 PM',
  isDemoData: true,
};

export const DEMO_CUSTOMER_ORDERS: Order[] = [
  {
    id: 'SC-4821',
    userId: 'demo-user-01',
    customerName: 'Aarav Mehta',
    phone: '+91 98201 44120',
    deliveryAddress: '42 Linking Road, Bandra West, Mumbai 400050',
    items: [
      { id: 'margherita-classica', name: 'Margherita Classica', description: 'Standard Neapolitan Sourdough', quantity: 1, unitPriceInr: 299, isCustom: false },
      { id: 'custom-craft', name: 'Custom Craft Pizza', description: 'Thin Roman Crispy, Roasted Garlic Cream, Mozzarella, Mushrooms, Olives', quantity: 1, unitPriceInr: 309, isCustom: true },
    ],
    subtotalInr: 608,
    deliveryFeeInr: 49,
    totalInr: 657,
    status: 'In Kitchen',
    payment: {
      id: 'pay-demo-4821',
      orderId: 'SC-4821',
      provider: 'Razorpay',
      mode: 'TEST',
      amountInr: 657,
      status: 'Paid (Test Mode)',
      razorpayOrderId: 'order_demo_4821',
      verifiedByBackend: false,
    },
    createdAt: '2026-12-23 19:12',
    receivedAt: '7:12 PM',
    estimatedDelivery: '7:38 PM',
    isDemoData: true,
  },
  {
    id: 'SC-4820',
    userId: 'demo-user-01',
    customerName: 'Aarav Mehta',
    phone: '+91 98201 44120',
    deliveryAddress: '42 Linking Road, Bandra West, Mumbai 400050',
    items: [
      { id: 'spicy-cup-pepperoni', name: 'Spicy Cup Pepperoni', description: 'Standard Neapolitan Sourdough', quantity: 1, unitPriceInr: 399, isCustom: false },
    ],
    subtotalInr: 399,
    deliveryFeeInr: 49,
    totalInr: 448,
    status: 'Out for Delivery',
    payment: {
      id: 'pay-demo-4820',
      orderId: 'SC-4820',
      provider: 'Razorpay',
      mode: 'TEST',
      amountInr: 448,
      status: 'Paid (Test Mode)',
      razorpayOrderId: 'order_demo_4820',
      verifiedByBackend: false,
    },
    createdAt: '2026-12-22 20:05',
    receivedAt: '8:05 PM',
    estimatedDelivery: '8:32 PM',
    isDemoData: true,
  },
  {
    id: 'SC-4799',
    userId: 'demo-user-01',
    customerName: 'Aarav Mehta',
    phone: '+91 98201 44120',
    deliveryAddress: '42 Linking Road, Bandra West, Mumbai 400050',
    items: [
      { id: 'mediterranean-garden', name: 'Mediterranean Garden', description: 'Thin Roman Crispy', quantity: 1, unitPriceInr: 349, isCustom: false },
    ],
    subtotalInr: 349,
    deliveryFeeInr: 49,
    totalInr: 398,
    status: 'Cancelled',
    payment: {
      id: 'pay-demo-4799',
      orderId: 'SC-4799',
      provider: 'Razorpay',
      mode: 'TEST',
      amountInr: 398,
      status: 'Cancelled',
      verifiedByBackend: false,
    },
    createdAt: '2026-12-20 18:40',
    receivedAt: '6:40 PM',
    estimatedDelivery: 'N/A',
    isDemoData: true,
  },
];

export const DEMO_ADMIN_KPIS: AdminKpi[] = [
  { id: 'total-orders', label: 'Total Orders (Sample)', value: '1,284', note: '+12% vs last week', tone: 'success' },
  { id: 'pending-kitchen', label: 'Pending / In Kitchen', value: '18', note: '6 Received, 12 Baking', tone: 'neutral' },
  { id: 'completed', label: 'Completed Orders', value: '1,266', note: '98.6% on-time', tone: 'success' },
  { id: 'revenue', label: 'Sample Revenue', value: '₹4,98,400', note: 'Test-mode demonstration', tone: 'neutral' },
];

export const DEMO_ADMIN_ORDERS: AdminOrderRow[] = [
  { id: '#SC-4821', customerName: 'Aarav Mehta', totalInr: 657, status: 'In Kitchen' },
  { id: '#SC-4820', customerName: 'Priya Nair', totalInr: 448, status: 'Out for Delivery' },
  { id: '#SC-4819', customerName: 'Rohan Kulkarni', totalInr: 768, status: 'Received' },
];

export const DEMO_INVENTORY_ITEMS: InventoryItem[] = [
  { id: 'inv-tomato', ingredient: 'San Marzano Tomato Sauce', category: 'Sauce', quantity: 18.5, unit: 'L', threshold: 5.0, updatedAt: '2026-12-23 09:15' },
  { id: 'inv-mushrooms', ingredient: 'Wild Cremini Mushrooms', category: 'Vegetable', quantity: 1.8, unit: 'kg', threshold: 3.0, updatedAt: '2026-12-23 08:40' },
  { id: 'inv-gf-base', ingredient: 'Gluten-Free Cauliflower Base', category: 'Base', quantity: 0, unit: 'units', threshold: 10, updatedAt: '2026-12-22 21:10' },
  { id: 'inv-mozzarella', ingredient: 'Fior di Latte Mozzarella', category: 'Cheese', quantity: 14.0, unit: 'kg', threshold: 4.0, updatedAt: '2026-12-23 09:00' },
  { id: 'inv-sourdough', ingredient: 'Neapolitan Sourdough Balls', category: 'Base', quantity: 62, unit: 'units', threshold: 20, updatedAt: '2026-12-23 07:30' },
];

export const DEMO_STOCK_MOVEMENTS: StockMovement[] = [
  {
    id: 'mov-101',
    ingredientId: 'inv-tomato',
    ingredientName: 'San Marzano Tomato Sauce',
    type: 'Restock',
    previousQuantity: 8.5,
    delta: 10,
    newQuantity: 18.5,
    unit: 'L',
    reason: 'Morning cold-chain delivery batch #44',
    createdAt: '2026-12-23 09:15',
    author: 'Kitchen Manager (Demo)',
  },
  {
    id: 'mov-102',
    ingredientId: 'inv-mushrooms',
    ingredientName: 'Wild Cremini Mushrooms',
    type: 'Order Deduction',
    previousQuantity: 2.3,
    delta: -0.5,
    newQuantity: 1.8,
    unit: 'kg',
    reason: 'Order #SC-4821 kitchen prep',
    createdAt: '2026-12-23 08:40',
    author: 'System (Demo)',
  },
  {
    id: 'mov-103',
    ingredientId: 'inv-gf-base',
    ingredientName: 'Gluten-Free Cauliflower Base',
    type: 'Manual Adjustment',
    previousQuantity: 2,
    delta: -2,
    newQuantity: 0,
    unit: 'units',
    reason: 'Damaged packaging discard',
    createdAt: '2026-12-22 21:10',
    author: 'Kitchen Manager (Demo)',
  },
];

export const DEMO_STORE_SETTINGS: StoreSettings = {
  storeName: 'SLICECRAFT Artisanal Pizzeria',
  supportEmail: 'support@slicecraft.demo.in',
  supportPhone: '+91 22 4000 1234',
  currency: 'INR',
  defaultLowStockThreshold: 5,
  emailNotifications: {
    orderConfirmation: true,
    paymentConfirmation: true,
    kitchenStatusUpdates: true,
    lowStockAdminAlerts: true,
  },
};

export const DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    type: 'ORDER_CONFIRMED',
    title: 'Order Confirmation',
    message: 'Your order #SC-4821 (₹657) has been received by SLICECRAFT.',
    recipientEmail: 'aarav.mehta@example.in',
    createdAt: '2026-12-23 19:12',
    status: 'Preview',
    isDemoData: true,
  },
  {
    id: 'notif-2',
    type: 'PAYMENT_CONFIRMED',
    title: 'Payment Confirmed (TEST MODE)',
    message: 'Razorpay TEST payment verified for #SC-4821.',
    recipientEmail: 'aarav.mehta@example.in',
    createdAt: '2026-12-23 19:12',
    status: 'Preview',
    isDemoData: true,
  },
  {
    id: 'notif-3',
    type: 'ORDER_IN_KITCHEN',
    title: 'Order In Kitchen',
    message: 'Your sourdough pie #SC-4821 is now stone-baking in our oven.',
    recipientEmail: 'aarav.mehta@example.in',
    createdAt: '2026-12-23 19:18',
    status: 'Preview',
    isDemoData: true,
  },
  {
    id: 'notif-4',
    type: 'ORDER_OUT_FOR_DELIVERY',
    title: 'Order Out for Delivery',
    message: 'Order #SC-4820 is on its way to Bandra West.',
    recipientEmail: 'aarav.mehta@example.in',
    createdAt: '2026-12-22 20:20',
    status: 'Preview',
    isDemoData: true,
  },
  {
    id: 'notif-5',
    type: 'LOW_STOCK_ALERT',
    title: 'Low Stock Alert',
    message: 'Wild Cremini Mushrooms (1.8 kg) is below threshold (3 kg).',
    recipientEmail: 'admin@slicecraft.demo.in',
    createdAt: '2026-12-23 08:40',
    status: 'Pending Backend',
    isDemoData: true,
  },
];
