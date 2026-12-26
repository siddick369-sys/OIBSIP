import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import type { ApiError } from '../services/apiClient';
import { catalogService } from '../services/catalogService';
import { orderService } from '../services/orderService';
import type { CatalogIngredient } from '../types/api';
import { formatInr } from '../utils/currency';

type BuilderStep = 1 | 2 | 3 | 4;

const STEP_META: { step: BuilderStep; title: string; icon: IconName }[] = [
  { step: 1, title: 'Base', icon: 'radio_button_checked' },
  { step: 2, title: 'Sauce', icon: 'radio_button_unchecked' },
  { step: 3, title: 'Cheese', icon: 'radio_button_unchecked' },
  { step: 4, title: 'Vegetables', icon: 'check_box' },
];

const NEXT_STEP_LABEL: Partial<Record<BuilderStep, string>> = {
  1: 'Continue to Sauce',
  2: 'Continue to Cheese',
  3: 'Continue to Vegetables',
};

const BUILDER_PREVIEW_IMAGE = '/assets/builder-local-0.jpg';

export function PizzaBuilderPage() {
  const navigate = useNavigate();
  const { totalCount, addCustomPizza } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [ingredients, setIngredients] = useState<CatalogIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<BuilderStep>(1);
  const [selectedBaseId, setSelectedBaseId] = useState<string>('');
  const [selectedSauceId, setSelectedSauceId] = useState<string>('');
  const [selectedCheeseId, setSelectedCheeseId] = useState<string>('');
  const [selectedVegIds, setSelectedVegIds] = useState<string[]>([]);

  const [quotedUnitPriceInr, setQuotedUnitPriceInr] = useState<number | null>(null);
  const [quoting, setQuoting] = useState(false);

  const loadIngredients = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const list = await catalogService.getIngredients(undefined, signal);
      setIngredients(list);

      const inStock = (cat: CatalogIngredient['category']) =>
        list.filter((i) => i.category === cat && i.stockQuantity > 0);

      const bases = inStock('base');
      const sauces = inStock('sauce');
      const cheeses = inStock('cheese');

      if (bases.length > 0) setSelectedBaseId((prev) => prev || bases[0].id);
      if (sauces.length > 0) setSelectedSauceId((prev) => prev || sauces[0].id);
      if (cheeses.length > 0) setSelectedCheeseId((prev) => prev || cheeses[0].id);
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return;
      }
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to load pizza ingredients.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadIngredients(controller.signal);
    return () => controller.abort();
  }, [loadIngredients]);

  const bases = useMemo(
    () => ingredients.filter((i) => i.category === 'base').slice(0, 5),
    [ingredients],
  );
  const sauces = useMemo(
    () => ingredients.filter((i) => i.category === 'sauce').slice(0, 5),
    [ingredients],
  );
  const cheeses = useMemo(
    () => ingredients.filter((i) => i.category === 'cheese'),
    [ingredients],
  );
  const vegetables = useMemo(
    () => ingredients.filter((i) => i.category === 'vegetable'),
    [ingredients],
  );

  const base = bases.find((b) => b.id === selectedBaseId) ?? null;
  const sauce = sauces.find((s) => s.id === selectedSauceId) ?? null;
  const cheese = cheeses.find((c) => c.id === selectedCheeseId) ?? null;
  const selectedVegetables = useMemo(
    () => vegetables.filter((v) => selectedVegIds.includes(v.id)),
    [vegetables, selectedVegIds],
  );

  const estimatedPriceInr = useMemo(() => {
    if (!base || !sauce || !cheese) return 0;
    const vegSum = selectedVegetables.reduce((sum, v) => sum + v.priceInr, 0);
    return base.priceInr + sauce.priceInr + cheese.priceInr + vegSum;
  }, [base, sauce, cheese, selectedVegetables]);

  // Fetch backend-authoritative quote when authenticated and verified
  useEffect(() => {
    if (!user?.isEmailVerified || !base || !sauce || !cheese) {
      setQuotedUnitPriceInr(null);
      return;
    }
    const controller = new AbortController();
    const timer = globalThis.setTimeout(async () => {
      setQuoting(true);
      try {
        const quote = await orderService.quoteCart(
          [
            {
              itemType: 'custom',
              baseId: base.id,
              sauceId: sauce.id,
              cheeseId: cheese.id,
              vegetableIds: selectedVegIds,
              quantity: 1,
            },
          ],
          controller.signal,
        );
        if (!controller.signal.aborted && quote.items[0]) {
          setQuotedUnitPriceInr(quote.items[0].unitPriceInr);
        }
      } catch {
        if (!controller.signal.aborted) {
          setQuotedUnitPriceInr(null);
        }
      } finally {
        if (!controller.signal.aborted) setQuoting(false);
      }
    }, 180);

    return () => {
      globalThis.clearTimeout(timer);
      controller.abort();
    };
  }, [user?.isEmailVerified, base, sauce, cheese, selectedVegIds]);

  const displayPriceInr = quotedUnitPriceInr ?? estimatedPriceInr;

  const toggleVegetable = (id: string) => {
    setSelectedVegIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length >= 10
          ? prev
          : [...prev, id],
    );
  };

  const handleAddCustomPizza = () => {
    if (!base || !sauce || !cheese) return;
    addCustomPizza({
      base,
      sauce,
      cheese,
      vegetables: selectedVegetables,
      unitPriceInr: displayPriceInr,
    });
    showToast({
      title: 'Custom pizza added',
      description: `${base.name} with ${sauce.name} added to your cart.`,
      variant: 'success',
      durationMs: 3000,
    });
    navigate('/checkout');
  };

  const renderSingleSelectGrid = (
    options: CatalogIngredient[],
    selectedId: string,
    onSelect: (id: string) => void,
    isBaseStep: boolean,
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
      {options.map((opt, idx) => {
        const isSelected = opt.id === selectedId;
        const outOfStock = opt.stockQuantity <= 0;
        const spanClass = options.length === 5 && idx === 4 ? 'sm:col-span-2' : '';
        return (
          <button
            key={opt.id}
            type="button"
            disabled={outOfStock}
            aria-pressed={isSelected}
            onClick={() => onSelect(opt.id)}
            className={`text-left rounded-md p-gutter-md flex flex-col gap-gutter-xs transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed ${spanClass} ${
              isSelected
                ? 'bg-primary-container text-on-primary-container border-2 border-primary'
                : 'bg-surface text-on-surface border border-border hover:border-primary'
            }`}
          >
            <div className="flex items-center justify-between w-full gap-gutter-sm">
              <span className="font-title text-title-md">{opt.name}</span>
              <span
                className={`font-label text-label-lg tabular-nums ${
                  isSelected ? '' : 'text-text-secondary'
                }`}
              >
                {outOfStock
                  ? 'Out of stock'
                  : opt.priceInr === 0
                    ? 'Included'
                    : isBaseStep
                      ? formatInr(opt.priceInr)
                      : `+${formatInr(opt.priceInr)}`}
              </span>
            </div>
            <span className={`font-body text-body-md ${isSelected ? '' : 'text-text-secondary'}`}>
              {opt.description}
            </span>
          </button>
        );
      })}
    </div>
  );

  const canBuild = Boolean(base && sauce && cheese);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-surface border-b border-border">
        <div className="max-w-[1280px] mx-auto px-gutter-md md:px-page-margin h-[72px] flex items-center justify-between gap-gutter-md">
          <Link
            to="/menu"
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-2 min-h-[44px] rounded text-on-surface hover:bg-surface-variant"
          >
            <Icon name="arrow_back" size={20} />
            <span className="font-label text-label-lg">Menu</span>
          </Link>
          <span className="font-headline text-title-md text-on-surface">Custom Pizza Builder</span>
          <Link
            to="/checkout"
            aria-label={`View cart with ${totalCount} items`}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-2 min-h-[44px] rounded bg-surface-variant text-on-surface hover:bg-border/60 font-label text-label-md"
          >
            <Icon name="shopping_bag" size={18} />
            <span className="tabular-nums">{totalCount}</span>
          </Link>
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-[1280px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl pb-28 lg:pb-gutter-xl">
        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load pizza builder"
            message={error}
            onRetry={() => void loadIngredients()}
          />
        ) : !canBuild ? (
          <EmptyState
            icon="local_pizza"
            title="Custom builder temporarily unavailable"
            description="Required pizza bases, sauces, or cheeses are currently out of stock. Explore our chef classics on the menu."
            actionLabel="Browse Menu"
            actionTo="/menu"
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            {/* Left Builder Steps */}
            <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
                  Build your custom pizza
                </h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  Select from {bases.length} artisanal bases, {sauces.length} house sauces, fresh
                  cheese, and up to 10 vegetables.
                </p>
              </div>

              {/* Step Progress Bar */}
              <nav aria-label="Pizza builder steps" className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                {STEP_META.map((item) => {
                  const isCurrent = step === item.step;
                  const isCompleted = step > item.step;
                  const countLabel =
                    item.step === 1
                      ? `(${bases.length})`
                      : item.step === 2
                        ? `(${sauces.length})`
                        : '';
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setStep(item.step)}
                      className={`p-gutter-sm rounded-md border text-left flex items-center gap-gutter-xs transition-colors duration-state-change ${
                        isCurrent
                          ? 'bg-primary text-on-primary border-primary'
                          : isCompleted
                            ? 'bg-success-container text-on-success-container border-success/30'
                            : 'bg-surface text-on-surface border-border hover:bg-surface-variant'
                      }`}
                    >
                      <Icon name={isCompleted ? 'check_circle' : item.icon} size={18} />
                      <span className="font-label text-label-md truncate">
                        {item.step}. {item.title} {countLabel}
                      </span>
                    </button>
                  );
                })}
              </nav>

              {/* Active Step Content */}
              <section className="bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
                {step === 1 && (
                  <>
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-headline text-headline-md text-on-surface">
                        1. Choose your pizza base
                      </h2>
                      <span className="font-label text-label-sm text-text-secondary">
                        Select 1 of {bases.length}
                      </span>
                    </div>
                    {renderSingleSelectGrid(bases, selectedBaseId, setSelectedBaseId, true)}
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-headline text-headline-md text-on-surface">
                        2. Choose your signature sauce
                      </h2>
                      <span className="font-label text-label-sm text-text-secondary">
                        Select 1 of {sauces.length}
                      </span>
                    </div>
                    {renderSingleSelectGrid(sauces, selectedSauceId, setSelectedSauceId, false)}
                  </>
                )}

                {step === 3 && (
                  <>
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-headline text-headline-md text-on-surface">
                        3. Select your cheese
                      </h2>
                      <span className="font-label text-label-sm text-text-secondary">
                        Select 1
                      </span>
                    </div>
                    {renderSingleSelectGrid(cheeses, selectedCheeseId, setSelectedCheeseId, false)}
                  </>
                )}

                {step === 4 && (
                  <>
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-headline text-headline-md text-on-surface">
                        4. Add fresh vegetables
                      </h2>
                      <span className="font-label text-label-sm text-text-secondary">
                        Selected {selectedVegetables.length} / 10
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      {vegetables.map((veg) => {
                        const isChecked = selectedVegIds.includes(veg.id);
                        const outOfStock = veg.stockQuantity <= 0;
                        return (
                          <button
                            key={veg.id}
                            type="button"
                            disabled={outOfStock}
                            aria-pressed={isChecked}
                            onClick={() => toggleVegetable(veg.id)}
                            className={`text-left rounded-md p-gutter-md flex items-start gap-gutter-sm transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed ${
                              isChecked
                                ? 'bg-primary-container text-on-primary-container border-2 border-primary'
                                : 'bg-surface text-on-surface border border-border hover:border-primary'
                            }`}
                          >
                            <Icon
                              name={isChecked ? 'check_box' : 'radio_button_unchecked'}
                              size={20}
                              className="mt-0.5"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-gutter-sm">
                                <span className="font-title text-title-md">{veg.name}</span>
                                <span className="font-label text-label-md tabular-nums shrink-0">
                                  {outOfStock ? 'Out of stock' : `+${formatInr(veg.priceInr)}`}
                                </span>
                              </div>
                              <p
                                className={`font-body text-body-md ${
                                  isChecked ? '' : 'text-text-secondary'
                                }`}
                              >
                                {veg.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between gap-gutter-md pt-gutter-md border-t border-border">
                  <button
                    type="button"
                    disabled={step === 1}
                    onClick={() => setStep((s) => (s > 1 ? ((s - 1) as BuilderStep) : s))}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant disabled:opacity-40 disabled:cursor-not-allowed font-label text-label-lg"
                  >
                    <Icon name="arrow_back" size={18} />
                    <span>Previous</span>
                  </button>

                  {step < 4 ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => ((s + 1) as BuilderStep))}
                      className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                    >
                      <span>{NEXT_STEP_LABEL[step]}</span>
                      <Icon name="arrow_forward" size={18} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAddCustomPizza}
                      className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                    >
                      <Icon name="add_shopping_cart" size={18} />
                      <span>Add to Cart — {formatInr(displayPriceInr)}</span>
                    </button>
                  )}
                </div>
              </section>
            </div>

            {/* Right Live Summary */}
            <aside className="lg:col-span-4 bg-surface border border-border rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md lg:sticky lg:top-[88px]">
              <img
                src={BUILDER_PREVIEW_IMAGE}
                alt="Custom artisanal pizza preview"
                className="w-full aspect-[4/3] object-cover rounded-md border border-border"
              />
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-on-surface">Your Custom Pie</h2>
                <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm">
                  {quoting
                    ? 'Quoting...'
                    : quotedUnitPriceInr !== null
                      ? 'Backend Quote'
                      : 'Estimate'}
                </span>
              </div>

              <dl className="flex flex-col gap-gutter-sm text-body-md">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <dt className="text-text-secondary">Base: {base?.name}</dt>
                  <dd className="font-label tabular-nums">{formatInr(base?.priceInr ?? 0)}</dd>
                </div>
                <div className="flex items-center justify-between gap-gutter-sm">
                  <dt className="text-text-secondary">Sauce: {sauce?.name}</dt>
                  <dd className="font-label tabular-nums">
                    {sauce && sauce.priceInr > 0 ? `+${formatInr(sauce.priceInr)}` : 'Included'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-gutter-sm">
                  <dt className="text-text-secondary">Cheese: {cheese?.name}</dt>
                  <dd className="font-label tabular-nums">
                    {cheese && cheese.priceInr > 0 ? `+${formatInr(cheese.priceInr)}` : 'Included'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-gutter-sm">
                  <dt className="text-text-secondary">
                    Vegetables:{' '}
                    {selectedVegetables.length > 0
                      ? selectedVegetables.map((v) => v.name).join(', ')
                      : 'None'}
                  </dt>
                  <dd className="font-label tabular-nums shrink-0">
                    +{formatInr(selectedVegetables.reduce((sum, v) => sum + v.priceInr, 0))}
                  </dd>
                </div>
              </dl>

              <div className="pt-gutter-md border-t border-border flex items-center justify-between">
                <span className="font-title text-title-md text-on-surface">Pizza Total</span>
                <span className="font-headline text-headline-md text-on-surface tabular-nums">
                  {formatInr(displayPriceInr)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddCustomPizza}
                className="w-full min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs"
              >
                <Icon name="add_shopping_cart" size={18} />
                <span>Add Custom Pizza to Cart</span>
              </button>
            </aside>
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Bar */}
      {!loading && !error && canBuild && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md">
          <div>
            <span className="block font-label text-label-sm text-text-secondary">
              {quotedUnitPriceInr !== null ? 'Backend Quote' : 'Estimated Total'}
            </span>
            <span className="font-headline text-headline-md text-on-surface tabular-nums">
              {formatInr(displayPriceInr)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddCustomPizza}
            className="px-gutter-lg py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg inline-flex items-center gap-gutter-xs"
          >
            <Icon name="add_shopping_cart" size={18} />
            <span>Add to Cart</span>
          </button>
        </div>
      )}
    </div>
  );
}
