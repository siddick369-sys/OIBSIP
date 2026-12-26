export type OrderStatus = 'Received' | 'In Kitchen' | 'Out for Delivery' | 'Cancelled' | 'Failed';

export type PaymentStatus = 'Pending' | 'Paid (Test Mode)' | 'Failed' | 'Cancelled';

export type TestPaymentState = 'idle' | 'pending' | 'success' | 'failed' | 'cancelled';

export interface OrderItem {
  id: string;
  name: string;
  description: string;
  quantity: number;
  unitPriceInr: number;
  isCustom: boolean;
}

export interface Payment {
  id: string;
  orderId: string;
  provider: 'Razorpay';
  mode: 'TEST';
  amountInr: number;
  status: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  verifiedByBackend: boolean;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  phone: string;
  deliveryAddress: string;
  items: OrderItem[];
  subtotalInr: number;
  deliveryFeeInr: number;
  totalInr: number;
  status: OrderStatus;
  payment: Payment;
  createdAt: string;
  receivedAt: string;
  estimatedDelivery: string;
  isDemoData: true;
}

export interface OrderRecord {
  id: string;
  customerName: string;
  totalInr: number;
  status: 'Received' | 'In Kitchen' | 'Out for Delivery';
  paymentLabel: string;
  receivedAt: string;
  estimatedDelivery: string;
  isDemoData: true;
}
