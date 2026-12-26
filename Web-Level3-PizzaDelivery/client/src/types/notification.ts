export type NotificationEventType =
  | 'ORDER_CONFIRMED'
  | 'PAYMENT_CONFIRMED'
  | 'ORDER_IN_KITCHEN'
  | 'ORDER_OUT_FOR_DELIVERY'
  | 'LOW_STOCK_ALERT';

export interface NotificationItem {
  id: string;
  type: NotificationEventType;
  title: string;
  message: string;
  recipientEmail: string;
  createdAt: string;
  status: 'Preview' | 'Pending Backend';
  isDemoData: true;
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  currency: 'INR';
  defaultLowStockThreshold: number;
  emailNotifications: {
    orderConfirmation: boolean;
    paymentConfirmation: boolean;
    kitchenStatusUpdates: boolean;
    lowStockAdminAlerts: boolean;
  };
}
