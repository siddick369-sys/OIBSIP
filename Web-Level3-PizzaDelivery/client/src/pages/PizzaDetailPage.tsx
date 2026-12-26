import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { PizzaReviewsSection } from '../components/customer/PizzaReviewsSection';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { catalogService } from '../services/catalogService';
import type { CatalogCategory, CatalogPizza } from '../types/api';
import { formatInr } from '../utils/currency';

const FALLBACK_IMAGE = '/assets/menu-pepperoni.jpg';

export function PizzaDetailPage() {
  const { pizzaId } = useParams<{ pizzaId: string }>();
  const navigate = useNavigate();
  const { addCatalogPizza } = useCart();
  const { showToast } = useToast();

  const [pizza, setPizza] = useState<CatalogPizza | null>(null);
  const [category, setCategory] = useState<CatalogCategory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const loadPizza = useCallback(
    async (signal?: AbortSignal) => {
      if (!pizzaId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [pizzas, categories] = await Promise.all([
          catalogService.getPizzas(undefined, signal),
          catalogService.getCategories(signal),
        ]);
        const found = pizzas.find((p) => p.id === pizzaId || p.slug === pizzaId) ?? null;
        setPizza(found);
        if (found) {
          setCategory(
            categories.find((c) => c.id === found.categoryId || c.slug === found.categorySlug) ??
              null,
          );
        }
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        setError(apiErr.message ?? 'Unable to load pizza details.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [pizzaId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPizza(controller.signal);
    return () => controller.abort();
  }, [loadPizza]);

  const handleAdd = () => {
    if (!pizza) return;
    for (let i = 0; i < quantity; i += 1) {
      addCatalogPizza(pizza);
    }
    showToast({
      title: 'Added to cart',
      description: `${quantity}x ${pizza.name} added to your cart.`,
      variant: 'success',
      durationMs: 2500,
    });
    navigate('/checkout');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main
        id="main-content"
        className="flex-1 max-w-[1180px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg"
      >
        <div>
          <Link
            to="/menu"
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-2 min-h-[44px] rounded text-on-surface hover:bg-surface-variant font-label text-label-md"
          >
            <Icon name="arrow_back" size={18} />
            <span>Back to Menu</span>
          </Link>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load pizza"
            message={error}
            onRetry={() => void loadPizza()}
          />
        ) : !pizza ? (
          <EmptyState
            icon="search_off"
            title="Pizza not found"
            description="This pizza may have been removed or is currently unavailable."
            actionLabel="Browse Full Menu"
            actionTo="/menu"
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start bg-surface border border-border rounded-lg p-gutter-lg shadow-sm">
            <div className="lg:col-span-6">
              <img
                src={pizza.imageUrl && pizza.imageUrl.trim() ? pizza.imageUrl : FALLBACK_IMAGE}
                alt={pizza.name}
                onError={(e) => {
                  const target = e.currentTarget;
                  if (!target.src.endsWith(FALLBACK_IMAGE)) {
                    target.src = FALLBACK_IMAGE;
                  }
                }}
                className="w-full aspect-[4/3] object-cover rounded-md border border-border"
              />
            </div>

            <div className="lg:col-span-6 flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm capitalize">
                  {category?.name ?? pizza.categorySlug}
                </span>
                {pizza.isFeatured && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
                    <Icon name="local_fire_department" size={13} />
                    <span>Featured</span>
                  </span>
                )}
                {pizza.isActive ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    <Icon name="check_circle" size={13} />
                    <span>Available</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                    <Icon name="cancel" size={13} />
                    <span>Unavailable</span>
                  </span>
                )}
              </div>

              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
                {pizza.name}
              </h1>

              <p className="font-headline text-headline-md text-primary tabular-nums">
                {formatInr(pizza.priceInr)}
              </p>

              <p className="font-body text-body-lg text-on-surface-variant">{pizza.description}</p>

              <div className="pt-gutter-md border-t border-border flex flex-wrap items-center gap-gutter-md">
                <div className="inline-flex items-center border border-border rounded bg-background">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-11 h-11 inline-flex items-center justify-center text-on-surface hover:bg-surface-variant font-label text-title-md"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-label text-label-lg tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    className="w-11 h-11 inline-flex items-center justify-center text-on-surface hover:bg-surface-variant font-label text-title-md"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!pizza.isActive}
                  onClick={handleAdd}
                  className="flex-1 min-h-[48px] px-gutter-lg rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-40 font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
                >
                  <Icon name="add_shopping_cart" size={18} />
                  <span>Add to Cart — {formatInr(pizza.priceInr * quantity)}</span>
                </button>
              </div>

              <div className="pt-gutter-xs">
                <Link
                  to="/builder"
                  className="inline-flex items-center gap-gutter-xs font-label text-label-md text-primary-hover hover:underline"
                >
                  <Icon name="tune" size={16} />
                  <span>Prefer to customize crust, sauce &amp; toppings? Open Pizza Builder</span>
                </Link>
              </div>
            </div>
          </div>
        )}
        {pizza && <PizzaReviewsSection pizzaId={pizza.id} pizzaName={pizza.name} />}
      </main>
      <Footer />
    </div>
  );
}
