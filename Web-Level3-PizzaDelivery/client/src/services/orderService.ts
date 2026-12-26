import { apiRequest } from './apiClient';
import type {
  BackendOrder,
  CartQuote,
  CreateOrderPayload,
  OrderItemInput,
  RazorpayOrderDetails,
  VerifyRazorpayPaymentPayload,
} from '../types/api';

export const orderService = {
  async quoteCart(items: OrderItemInput[], signal?: AbortSignal): Promise<CartQuote> {
    const res = await apiRequest<{ success: boolean; quote: CartQuote }>('/orders/quote', {
      method: 'POST',
      body: JSON.stringify({ items }),
      signal,
    });
    return res.quote;
  },

  async createOrder(payload: CreateOrderPayload): Promise<BackendOrder> {
    const res = await apiRequest<{ success: boolean; order: BackendOrder }>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.order;
  },

  async getOrders(limit = 20, signal?: AbortSignal): Promise<BackendOrder[]> {
    const res = await apiRequest<{ success: boolean; orders: BackendOrder[] }>(
      `/orders?limit=${limit}`,
      { method: 'GET', signal },
    );
    return res.orders;
  },

  async getOrderById(orderId: string, signal?: AbortSignal): Promise<BackendOrder> {
    const res = await apiRequest<{ success: boolean; order: BackendOrder }>(
      `/orders/${encodeURIComponent(orderId)}`,
      { method: 'GET', signal },
    );
    return res.order;
  },

  async createRazorpayOrder(
    orderId: string,
  ): Promise<{ razorpayOrder: RazorpayOrderDetails; order: BackendOrder }> {
    const res = await apiRequest<{
      success: boolean;
      razorpayOrder: RazorpayOrderDetails;
      order: BackendOrder;
    }>(`/orders/${encodeURIComponent(orderId)}/razorpay-order`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return { razorpayOrder: res.razorpayOrder, order: res.order };
  },

  async verifyRazorpayPayment(
    orderId: string,
    payload: VerifyRazorpayPaymentPayload,
  ): Promise<BackendOrder> {
    const res = await apiRequest<{ success: boolean; order: BackendOrder }>(
      `/orders/${encodeURIComponent(orderId)}/payment/verify`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return res.order;
  },
};
