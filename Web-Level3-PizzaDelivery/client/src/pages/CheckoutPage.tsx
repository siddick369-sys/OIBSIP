import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { EmptyState } from '../components/common/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { orderService } from '../services/orderService';
import {
  loadRazorpayCheckoutScript,
  resolveRazorpayPublicKey,
} from '../services/razorpayCheckout';
import type { BackendOrder, CartQuote } from '../types/api';
import type { DeliveryDetails } from '../types/cart';
import { formatInr } from '../utils/currency';

type CheckoutPaymentState =
  | 'idle'
  | 'creating_order'
  | 'awaiting_checkout'
  | 'verifying'
  | 'success'
  | 'cancelled'
  | 'failed'
  | 'unconfigured';

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function CheckoutPage() {
  const location = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const {
    items,
    totalCount,
    subtotalEstimateInr,
    deliveryFeeEstimateInr,
    totalEstimateInr,
    updateQuantity,
    removeItem,
    clearCart,
    toOrderItemInputs,
  } = useCart();
  const { showToast } = useToast();

  const [delivery, setDelivery] = useState<DeliveryDetails>({
    customerName: '',
    phone: '',
    deliveryAddress: '',
  });
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof DeliveryDetails, string>>>({});

  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [paymentState, setPaymentState] = useState<CheckoutPaymentState>('idle');
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<BackendOrder | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<BackendOrder | null>(null);

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const submissionLockRef = useRef(false);

  // Prefill customer name from authenticated user
  useEffect(() => {
    if (user?.fullName && !delivery.customerName) {
      setDelivery((prev) => ({ ...prev, customerName: user.fullName }));
    }
  }, [user?.fullName, delivery.customerName]);

  // Reset idempotency key & active order if cart contents change
  const cartFingerprint = useMemo(
    () => items.map((i) => `${i.id}:${i.quantity}`).join('|'),
    [items],
  );
  useEffect(() => {
    idempotencyKeyRef.current = createIdempotencyKey();
    setActiveOrder(null);
  }, [cartFingerprint]);

  // Fetch backend-authoritative cart quote
  useEffect(() => {
    if (!isAuthenticated || !user?.isEmailVerified || items.length === 0) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    const controller = new AbortController();
    const timer = globalThis.setTimeout(async () => {
      setQuoting(true);
      setQuoteError(null);
      try {
        const result = await orderService.quoteCart(toOrderItemInputs(), controller.signal);
        if (!controller.signal.aborted) {
          setQuote(result);
        }
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        if (!controller.signal.aborted) {
          setQuote(null);
          setQuoteError(apiErr.message ?? 'Unable to calculate server quote.');
        }
      } finally {
        if (!controller.signal.aborted) setQuoting(false);
      }
    }, 150);

    return () => {
      globalThis.clearTimeout(timer);
      controller.abort();
    };
  }, [isAuthenticated, user?.isEmailVerified, items.length, cartFingerprint, toOrderItemInputs]);

  const validateDelivery = (): boolean => {
    const errors: Partial<Record<keyof DeliveryDetails, string>> = {};
    if (delivery.customerName.trim().length < 2) {
      errors.customerName = 'Full name must be at least 2 characters.';
    }
    if (delivery.phone.replace(/\D/g, '').length < 10) {
      errors.phone = 'Valid 10-digit phone number is required.';
    }
    if (delivery.deliveryAddress.trim().length < 8) {
      errors.deliveryAddress = 'Complete delivery address (at least 8 characters) is required.';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const isBusy =
    paymentState === 'creating_order' ||
    paymentState === 'awaiting_checkout' ||
    paymentState === 'verifying';

  const handlePayWithRazorpay = async () => {
    if (submissionLockRef.current || isBusy) return;
    if (!isAuthenticated || !user?.isEmailVerified || items.length === 0) return;
    if (!validateDelivery()) return;

    submissionLockRef.current = true;
    setPaymentMessage(null);
    setPaymentState('creating_order');

    try {
      // 1. Create or reuse SLICECRAFT order (idempotent)
      const orderToPay =
        activeOrder ??
        (await orderService.createOrder({
          customerName: delivery.customerName.trim(),
          phone: delivery.phone.trim(),
          deliveryAddress: delivery.deliveryAddress.trim(),
          items: toOrderItemInputs(),
          idempotencyKey: idempotencyKeyRef.current,
        }));

      setActiveOrder(orderToPay);

      // 2. Request Razorpay TEST order from backend
      const { razorpayOrder, order: updatedOrder } = await orderService.createRazorpayOrder(
        orderToPay.id,
      );
      setActiveOrder(updatedOrder);

      // 3. Resolve public Razorpay TEST key ID (never secret)
      const publicKey = resolveRazorpayPublicKey(razorpayOrder.keyId);
      if (!publicKey) {
        submissionLockRef.current = false;
        setPaymentState('unconfigured');
        setPaymentMessage(
          `Order ${updatedOrder.orderNumber} was created, but the Razorpay TEST public key (VITE_RAZORPAY_KEY_ID / RAZORPAY_KEY_ID) is not configured. Payment cannot be completed.`,
        );
        return;
      }

      // 4. Safely load official Razorpay Checkout script
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || typeof window.Razorpay !== 'function') {
        submissionLockRef.current = false;
        setPaymentState('failed');
        setPaymentMessage(
          'Unable to load Razorpay Checkout script. Please check your connection and retry.',
        );
        return;
      }

      setPaymentState('awaiting_checkout');

      const rzp = new window.Razorpay({
        key: publicKey,
        amount: razorpayOrder.amountPaise,
        currency: 'INR',
        name: 'SLICECRAFT',
        description: `Order ${updatedOrder.orderNumber} (TEST MODE)`,
        order_id: razorpayOrder.razorpayOrderId,
        prefill: {
          name: delivery.customerName.trim(),
          email: user.email,
          contact: delivery.phone.trim(),
        },
        theme: { color: '#D9362B' },
        modal: {
          escape: true,
          backdropclose: false,
          ondismiss: () => {
            submissionLockRef.current = false;
            setPaymentState('cancelled');
            setPaymentMessage(
              'Razorpay checkout was closed before completion. Your order has not been paid.',
            );
          },
        },
        handler: async (response) => {
          setPaymentState('verifying');
          setPaymentMessage('Verifying payment signature with SLICECRAFT backend...');
          try {
            const verifiedOrder = await orderService.verifyRazorpayPayment(updatedOrder.id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setConfirmedOrder(verifiedOrder);
            setPaymentState('success');
            setPaymentMessage(
              `Payment verified in TEST MODE for order ${verifiedOrder.orderNumber}.`,
            );
            clearCart();
            showToast({
              title: 'Order confirmed',
              description: `Order ${verifiedOrder.orderNumber} is now ${verifiedOrder.status}.`,
              variant: 'success',
            });
          } catch (verifyErr) {
            const apiErr = verifyErr as ApiError;
            setPaymentState('failed');
            setPaymentMessage(
              apiErr.message ?? 'Backend payment verification failed. Please retry.',
            );
          } finally {
            submissionLockRef.current = false;
          }
        },
      });

      rzp.on('payment.failed', (failureResp) => {
        submissionLockRef.current = false;
        setPaymentState('failed');
        setPaymentMessage(
          failureResp.error?.description ??
            'Test payment failed in Razorpay Checkout. Please try again.',
        );
      });

      rzp.open();
    } catch (err) {
      submissionLockRef.current = false;
      const apiErr = err as ApiError;
      setPaymentState('failed');
      setPaymentMessage(apiErr.message ?? 'Unable to initiate checkout. Please try again.');
    }
  };

  const displaySubtotal = quote?.subtotalInr ?? subtotalEstimateInr;
  const displayDelivery = quote?.deliveryFeeInr ?? deliveryFeeEstimateInr;
  const displayTotal = quote?.totalInr ?? totalEstimateInr;

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />

      <main id="main-content" className="flex-1 max-w-[1280px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Cart &amp; Checkout
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Review your pizzas, confirm delivery details, and pay securely in Razorpay TEST MODE.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
            <Icon name="science" size={14} />
            <span>RAZORPAY TEST MODE</span>
          </span>
        </div>

        {/* Confirmed Order View */}
        {paymentState === 'success' && confirmedOrder ? (
          <section className="bg-surface border border-border rounded-lg p-gutter-xl shadow-sm flex flex-col gap-gutter-md">
            <div className="p-gutter-md rounded-md bg-success-container text-on-success-container flex items-start gap-gutter-sm">
              <Icon name="check_circle" size={22} className="mt-0.5" />
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-md">
                  Order {confirmedOrder.orderNumber} Confirmed
                </h2>
                <p className="font-body text-body-md">
                  {paymentMessage} Status: <strong>{confirmedOrder.status}</strong> • Payment:{' '}
                  <strong>{confirmedOrder.payment.status}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Link
                to={`/orders/${confirmedOrder.id}`}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
              >
                <span>View Order Details</span>
                <Icon name="arrow_forward" size={18} />
              </Link>
              <Link
                to="/menu"
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-lg"
              >
                Back to Menu
              </Link>
            </div>
          </section>
        ) : items.length === 0 ? (
          <EmptyState
            icon="shopping_bag"
            title="Your cart is empty"
            description="Add a chef-crafted pizza from our menu or build your own custom pie."
            actionLabel="Browse Menu"
            actionTo="/menu"
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            {/* Left Column: Cart + Delivery */}
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <section className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Your Cart ({totalCount} {totalCount === 1 ? 'item' : 'items'})
                  </h2>
                  <Link
                    to="/builder"
                    className="font-label text-label-md text-primary-hover hover:underline"
                  >
                    + Add custom pizza
                  </Link>
                </div>

                <div className="divide-y divide-border">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                    >
                      <div className="flex items-start gap-gutter-md">
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-16 h-16 rounded object-cover border border-border shrink-0"
                        />
                        <div className="flex flex-col gap-gutter-xs">
                          <h3 className="font-title text-title-md text-on-surface">{item.name}</h3>
                          <p className="font-body text-body-md text-text-secondary">
                            {item.subtitle}
                          </p>
                          <span className="font-label text-label-md text-on-surface tabular-nums">
                            {formatInr(item.unitPriceInr)} each
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-gutter-md">
                        <div className="inline-flex items-center border border-border rounded bg-background">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.name}`}
                            disabled={isBusy}
                            onClick={() => updateQuantity(item.id, -1)}
                            className="w-9 h-9 inline-flex items-center justify-center text-on-surface hover:bg-surface-variant disabled:opacity-40 font-label text-title-md"
                          >
                            -
                          </button>
                          <span className="w-9 text-center font-label text-label-lg tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.name}`}
                            disabled={isBusy || item.quantity >= 20}
                            onClick={() => updateQuantity(item.id, 1)}
                            className="w-9 h-9 inline-flex items-center justify-center text-on-surface hover:bg-surface-variant disabled:opacity-40 font-label text-title-md"
                          >
                            +
                          </button>
                        </div>

                        <span className="font-title text-title-md text-on-surface tabular-nums min-w-[76px] text-right">
                          {formatInr(item.unitPriceInr * item.quantity)}
                        </span>

                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          disabled={isBusy}
                          onClick={() => removeItem(item.id)}
                          className="w-9 h-9 inline-flex items-center justify-center rounded text-text-secondary hover:text-error hover:bg-error-container disabled:opacity-40"
                        >
                          <Icon name="delete" size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Delivery Details */}
              <section className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface">Delivery Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Full Name</span>
                    <input
                      type="text"
                      autoComplete="name"
                      disabled={isBusy}
                      value={delivery.customerName}
                      aria-invalid={Boolean(formErrors.customerName)}
                      aria-describedby={formErrors.customerName ? 'checkout-name-error' : undefined}
                      onChange={(e) => {
                        const next = e.target.value;
                        setDelivery((prev) => ({ ...prev, customerName: next }));
                        if (formErrors.customerName && next.trim().length >= 2) {
                          setFormErrors((prev) => ({ ...prev, customerName: undefined }));
                        }
                      }}
                      onBlur={() => {
                        if (delivery.customerName.trim().length < 2) {
                          setFormErrors((prev) => ({
                            ...prev,
                            customerName: 'Full name must be at least 2 characters.',
                          }));
                        }
                      }}
                      placeholder="Aarav Mehta"
                      className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
                    />
                    {formErrors.customerName && (
                      <span id="checkout-name-error" className="font-body text-body-md text-error">
                        {formErrors.customerName}
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Phone Number</span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      disabled={isBusy}
                      value={delivery.phone}
                      aria-invalid={Boolean(formErrors.phone)}
                      aria-describedby={formErrors.phone ? 'checkout-phone-error' : undefined}
                      onChange={(e) => {
                        const next = e.target.value;
                        setDelivery((prev) => ({ ...prev, phone: next }));
                        if (formErrors.phone && next.replace(/\D/g, '').length >= 10) {
                          setFormErrors((prev) => ({ ...prev, phone: undefined }));
                        }
                      }}
                      onBlur={() => {
                        if (delivery.phone.replace(/\D/g, '').length < 10) {
                          setFormErrors((prev) => ({
                            ...prev,
                            phone: 'Valid 10-digit phone number is required.',
                          }));
                        }
                      }}
                      placeholder="+91 98765 43210"
                      className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
                    />
                    {formErrors.phone && (
                      <span id="checkout-phone-error" className="font-body text-body-md text-error">
                        {formErrors.phone}
                      </span>
                    )}
                  </label>

                  <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">
                      Delivery Address
                    </span>
                    <textarea
                      rows={3}
                      autoComplete="street-address"
                      disabled={isBusy}
                      value={delivery.deliveryAddress}
                      aria-invalid={Boolean(formErrors.deliveryAddress)}
                      aria-describedby={
                        formErrors.deliveryAddress ? 'checkout-address-error' : undefined
                      }
                      onChange={(e) => {
                        const next = e.target.value;
                        setDelivery((prev) => ({ ...prev, deliveryAddress: next }));
                        if (formErrors.deliveryAddress && next.trim().length >= 8) {
                          setFormErrors((prev) => ({ ...prev, deliveryAddress: undefined }));
                        }
                      }}
                      onBlur={() => {
                        if (delivery.deliveryAddress.trim().length < 8) {
                          setFormErrors((prev) => ({
                            ...prev,
                            deliveryAddress:
                              'Complete delivery address (at least 8 characters) is required.',
                          }));
                        }
                      }}
                      placeholder="Flat 402, Indiranagar 100ft Road, Bengaluru 560038"
                      className="px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-60"
                    />
                    {formErrors.deliveryAddress && (
                      <span id="checkout-address-error" className="font-body text-body-md text-error">
                        {formErrors.deliveryAddress}
                      </span>
                    )}
                  </label>
                </div>
              </section>
            </div>

            {/* Right Column: Quote Summary & Razorpay */}
            <aside className="lg:col-span-5 bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md lg:sticky lg:top-[88px]">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-on-surface">Order Summary</h2>
                <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm">
                  {quoting ? 'Quoting...' : quote ? 'Server Verified' : 'Estimate'}
                </span>
              </div>

              <dl className="flex flex-col gap-gutter-sm text-body-md">
                <div className="flex items-center justify-between">
                  <dt className="text-text-secondary">Subtotal</dt>
                  <dd className="font-label tabular-nums">{formatInr(displaySubtotal)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-text-secondary">Delivery Fee</dt>
                  <dd className="font-label tabular-nums">{formatInr(displayDelivery)}</dd>
                </div>
                <div className="pt-gutter-sm border-t border-border flex items-center justify-between">
                  <dt className="font-title text-title-md text-on-surface">Total (INR)</dt>
                  <dd className="font-headline text-headline-md text-on-surface tabular-nums">
                    {formatInr(displayTotal)}
                  </dd>
                </div>
              </dl>

              {quoteError && (
                <div
                  role="alert"
                  className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-md flex items-start gap-gutter-sm"
                >
                  <Icon name="error" size={18} className="mt-0.5" />
                  <span>{quoteError}</span>
                </div>
              )}

              {paymentMessage && (
                <div
                  role={paymentState === 'failed' || paymentState === 'unconfigured' ? 'alert' : 'status'}
                  className={`p-gutter-sm rounded font-body text-body-md flex items-start gap-gutter-sm ${
                    paymentState === 'failed'
                      ? 'bg-error-container text-on-error-container'
                      : paymentState === 'unconfigured' || paymentState === 'cancelled'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-secondary-container text-on-secondary-container'
                  }`}
                >
                  <Icon
                    name={
                      paymentState === 'failed'
                        ? 'error'
                        : paymentState === 'cancelled' || paymentState === 'unconfigured'
                          ? 'warning'
                          : 'hourglass_top'
                    }
                    size={18}
                    className="mt-0.5"
                  />
                  <span>{paymentMessage}</span>
                </div>
              )}

              {authLoading ? (
                <div className="h-12 rounded bg-surface-variant animate-pulse" />
              ) : !isAuthenticated ? (
                <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                  <p className="font-body text-body-md text-text-secondary">
                    Sign in with your verified SLICECRAFT account to get an authoritative server
                    quote and complete Razorpay TEST checkout.
                  </p>
                  <Link
                    to="/login"
                    state={{ from: location }}
                    className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
                  >
                    <Icon name="lock" size={18} />
                    <span>Sign in to Checkout</span>
                  </Link>
                </div>
              ) : !user?.isEmailVerified ? (
                <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                  <div className="p-gutter-sm rounded bg-warning-container text-on-warning-container font-body text-body-md flex items-start gap-gutter-sm">
                    <Icon name="warning" size={18} className="mt-0.5" />
                    <span>
                      Please verify your email address before placing an order.
                    </span>
                  </div>
                  <Link
                    to="/verify-email"
                    className="w-full min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center justify-center"
                  >
                    Verify Email
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isBusy || Boolean(quoteError)}
                  onClick={handlePayWithRazorpay}
                  className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs transition-colors duration-state-change"
                >
                  <Icon name="credit_card" size={18} />
                  <span>
                    {paymentState === 'creating_order'
                      ? 'Creating Order...'
                      : paymentState === 'awaiting_checkout'
                        ? 'Opening Razorpay TEST...'
                        : paymentState === 'verifying'
                          ? 'Verifying Payment...'
                          : `Pay ${formatInr(displayTotal)} (TEST MODE)`}
                  </span>
                </button>
              )}

              <p className="font-body text-body-md text-text-secondary text-center">
                Backend verifies signature and amount before marking any order paid.
              </p>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
