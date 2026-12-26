import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCart } from '../../contexts/CartContext';
import { useToast } from '../../contexts/ToastContext';
import { catalogService } from '../../services/catalogService';
import { reviewService } from '../../services/reviewService';
import type { ApiError } from '../../services/apiClient';
import type { CatalogCategory, CatalogPizza, CompactPizzaRatingSummary } from '../../types/api';
import type { PizzaSortOption } from '../../types/pizza';
import { Icon } from '../common/Icon';
import { EmptyState, ErrorState, PizzaGridSkeleton } from '../common/StatusStates';
import { PizzaCard } from './PizzaCard';

export function MenuCatalogSection({
  featuredOnly = false,
  headingLevel = 'h2',
}: {
  featuredOnly?: boolean;
  headingLevel?: 'h1' | 'h2';
}) {
  const HeadingTag = headingLevel;
  const { addCatalogPizza } = useCart();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [pizzas, setPizzas] = useState<CatalogPizza[]>([]);
  const [ratingSummaries, setRatingSummaries] = useState<Record<string, CompactPizzaRatingSummary>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<PizzaSortOption>('featured');

  const loadCatalog = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [cats, pizzaList] = await Promise.all([
          catalogService.getCategories(signal),
          catalogService.getPizzas(featuredOnly ? { featured: true } : undefined, signal),
        ]);
        const sortedCats = [...cats].sort((a, b) => a.displayOrder - b.displayOrder);
        setCategories(sortedCats);
        setPizzas(pizzaList);
        reviewService
          .getPizzaSummaries(signal)
          .then((summaries) => {
            if (!signal?.aborted) setRatingSummaries(summaries);
          })
          .catch(() => undefined);
      } catch (err) {
        if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
          return;
        }
        const apiErr = err as ApiError;
        setError(apiErr.message ?? 'Unable to load the menu right now.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [featuredOnly],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadCatalog(controller.signal);
    return () => controller.abort();
  }, [loadCatalog]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.slug, cat.name);
    }
    return map;
  }, [categories]);

  const filteredPizzas = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = pizzas.filter((pizza) => {
      const matchCat = activeCategory === 'all' || pizza.categorySlug === activeCategory;
      const matchQuery =
        !query ||
        pizza.name.toLowerCase().includes(query) ||
        pizza.description.toLowerCase().includes(query);
      return matchCat && matchQuery;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.priceInr - b.priceInr);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceInr - a.priceInr);
    }
    return [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }, [activeCategory, pizzas, search, sortBy]);

  const handleAdd = (pizza: CatalogPizza) => {
    addCatalogPizza(pizza);
    showToast({
      title: 'Added to cart',
      description: `${pizza.name} added to your order.`,
      variant: 'success',
      durationMs: 2500,
    });
  };

  return (
    <section
      id="menu"
      className="max-w-[1280px] mx-auto px-gutter-md md:px-page-margin py-gutter-xl border-t border-border"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <HeadingTag className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
            {featuredOnly ? 'Featured Pizzas' : 'Artisan Pizza Menu'}
          </HeadingTag>
          <p className="font-body text-body-md text-on-surface-variant">
            Stone-baked sourdough classics priced in INR. Final totals are verified at checkout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <div className="relative flex items-center">
            <Icon
              name="search"
              size={18}
              className="text-text-secondary absolute left-3 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Search pizzas"
              placeholder="Search pizzas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-[44px] pl-9 pr-gutter-md py-2 rounded bg-surface text-on-surface placeholder:text-text-secondary border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none text-body-md"
            />
          </div>

          <select
            aria-label="Sort pizzas"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as PizzaSortOption)}
            className="min-h-[44px] px-gutter-md py-2 rounded bg-surface text-on-surface border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none text-body-md"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Pizza categories"
        className="flex flex-wrap items-center gap-gutter-sm mb-gutter-lg"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'all'}
          onClick={() => setActiveCategory('all')}
          className={
            activeCategory === 'all'
              ? 'px-gutter-md py-2 min-h-[44px] rounded-full bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change'
              : 'px-gutter-md py-2 min-h-[44px] rounded-full bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-lg transition-colors duration-state-change'
          }
        >
          All Pizzas
        </button>
        {categories.map((cat) => {
          const isActive = activeCategory === cat.slug;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(cat.slug)}
              className={
                isActive
                  ? 'px-gutter-md py-2 min-h-[44px] rounded-full bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change'
                  : 'px-gutter-md py-2 min-h-[44px] rounded-full bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-lg transition-colors duration-state-change'
              }
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {loading ? (
        <PizzaGridSkeleton count={6} />
      ) : error ? (
        <ErrorState
          title="Could not load menu"
          message={error}
          onRetry={() => void loadCatalog()}
        />
      ) : filteredPizzas.length === 0 ? (
        <EmptyState
          icon="search_off"
          title="No pizzas match your filter"
          description={
            search || activeCategory !== 'all'
              ? 'Try clearing your search or switching to All Pizzas.'
              : 'The menu is currently being updated. Check back shortly.'
          }
          actionLabel={search || activeCategory !== 'all' ? 'Reset Filters' : undefined}
          onAction={
            search || activeCategory !== 'all'
              ? () => {
                  setSearch('');
                  setActiveCategory('all');
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
          {filteredPizzas.map((pizza) => (
            <PizzaCard
              key={pizza.id}
              pizza={pizza}
              categoryName={categoryNameMap.get(pizza.categorySlug)}
              ratingSummary={ratingSummaries[pizza.id]}
              onAddToCart={handleAdd}
            />
          ))}
        </div>
      )}
    </section>
  );
}
