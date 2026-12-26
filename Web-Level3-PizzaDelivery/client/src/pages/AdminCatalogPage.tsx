import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Icon } from '../components/common/Icon';
import { EmptyState, ErrorState, PageSkeleton } from '../components/common/StatusStates';
import { useToast } from '../contexts/ToastContext';
import { adminService } from '../services/adminService';
import type { ApiError } from '../services/apiClient';
import type {
  CatalogCategory,
  CatalogIngredient,
  CatalogPizza,
  IngredientCategory,
  IngredientUnit,
} from '../types/api';
import { formatInr } from '../utils/currency';

type CatalogTab = 'pizzas' | 'categories' | 'ingredients';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AdminCatalogPage({ initialTab = 'pizzas' }: { initialTab?: CatalogTab }) {
  const { showToast } = useToast();

  const [tab, setTab] = useState<CatalogTab>(initialTab);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [pizzas, setPizzas] = useState<CatalogPizza[]>([]);
  const [ingredients, setIngredients] = useState<CatalogIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Confirm toggle state
  const [confirmToggle, setConfirmToggle] = useState<{
    kind: CatalogTab;
    id: string;
    name: string;
    nextActive: boolean;
  } | null>(null);

  // Pizza form
  const [editingPizzaId, setEditingPizzaId] = useState<string | null>(null);
  const [pizzaName, setPizzaName] = useState('');
  const [pizzaSlug, setPizzaSlug] = useState('');
  const [pizzaDesc, setPizzaDesc] = useState('');
  const [pizzaCatId, setPizzaCatId] = useState('');
  const [pizzaPrice, setPizzaPrice] = useState('299');
  const [pizzaImageUrl, setPizzaImageUrl] = useState('/assets/menu-pepperoni.jpg');
  const [pizzaFeatured, setPizzaFeatured] = useState(false);

  // Category form
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('0');

  // Ingredient form
  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [ingName, setIngName] = useState('');
  const [ingSlug, setIngSlug] = useState('');
  const [ingCategory, setIngCategory] = useState<IngredientCategory>('base');
  const [ingDesc, setIngDesc] = useState('');
  const [ingPrice, setIngPrice] = useState('50');
  const [ingUnit, setIngUnit] = useState<IngredientUnit>('pcs');
  const [ingStock, setIngStock] = useState('20');
  const [ingThreshold, setIngThreshold] = useState('5');

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [cats, pizzaList, ingList] = await Promise.all([
        adminService.getCategories(signal),
        adminService.getPizzas(undefined, signal),
        adminService.getIngredients(undefined, signal),
      ]);
      setCategories(cats);
      setPizzas(pizzaList);
      setIngredients(ingList);
      if (cats.length > 0) {
        setPizzaCatId((prev) => prev || cats[0].id);
      }
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'isAborted' in err && err.isAborted) {
        return;
      }
      const apiErr = err as ApiError;
      setError(apiErr.message ?? 'Unable to load catalog.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const resetPizzaForm = () => {
    setEditingPizzaId(null);
    setPizzaName('');
    setPizzaSlug('');
    setPizzaDesc('');
    setPizzaPrice('299');
    setPizzaImageUrl('/assets/menu-pepperoni.jpg');
    setPizzaFeatured(false);
  };

  const resetCatForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatSlug('');
    setCatDesc('');
    setCatOrder('0');
  };

  const resetIngForm = () => {
    setEditingIngId(null);
    setIngName('');
    setIngSlug('');
    setIngCategory('base');
    setIngDesc('');
    setIngPrice('50');
    setIngUnit('pcs');
    setIngStock('20');
    setIngThreshold('5');
  };

  const handlePizzaSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const price = Number(pizzaPrice);
    if (pizzaName.trim().length < 2 || pizzaDesc.trim().length < 5 || !pizzaCatId || !(price > 0)) {
      showToast({
        title: 'Invalid pizza details',
        description: 'Name, description (5+ chars), category, and positive INR price are required.',
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: pizzaName.trim(),
        slug: (pizzaSlug.trim() || toSlug(pizzaName)),
        description: pizzaDesc.trim(),
        categoryId: pizzaCatId,
        priceInr: price,
        imageUrl: pizzaImageUrl.trim(),
        isFeatured: pizzaFeatured,
      };
      if (editingPizzaId) {
        const updated = await adminService.updatePizza(editingPizzaId, payload);
        setPizzas((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showToast({ title: 'Pizza updated', description: updated.name, variant: 'success' });
      } else {
        const created = await adminService.createPizza(payload);
        setPizzas((prev) => [created, ...prev]);
        showToast({ title: 'Pizza created', description: created.name, variant: 'success' });
      }
      resetPizzaForm();
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Save failed', description: apiErr.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleCategorySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (catName.trim().length < 2) {
      showToast({ title: 'Invalid category name', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: catName.trim(),
        slug: (catSlug.trim() || toSlug(catName)),
        description: catDesc.trim(),
        displayOrder: Number(catOrder) || 0,
      };
      if (editingCatId) {
        const updated = await adminService.updateCategory(editingCatId, payload);
        setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        showToast({ title: 'Category updated', description: updated.name, variant: 'success' });
      } else {
        const created = await adminService.createCategory(payload);
        setCategories((prev) => [...prev, created]);
        showToast({ title: 'Category created', description: created.name, variant: 'success' });
      }
      resetCatForm();
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Save failed', description: apiErr.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleIngredientSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const price = Number(ingPrice);
    if (ingName.trim().length < 2 || Number.isNaN(price) || price < 0) {
      showToast({ title: 'Invalid ingredient details', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      if (editingIngId) {
        const updated = await adminService.updateIngredient(editingIngId, {
          name: ingName.trim(),
          slug: ingSlug.trim() || toSlug(ingName),
          category: ingCategory,
          description: ingDesc.trim(),
          priceInr: price,
          unit: ingUnit,
          lowStockThreshold: Number(ingThreshold) || 0,
        });
        setIngredients((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
        showToast({ title: 'Ingredient updated', description: updated.name, variant: 'success' });
      } else {
        const created = await adminService.createIngredient({
          name: ingName.trim(),
          slug: ingSlug.trim() || toSlug(ingName),
          category: ingCategory,
          description: ingDesc.trim(),
          priceInr: price,
          unit: ingUnit,
          stockQuantity: Number(ingStock) || 0,
          lowStockThreshold: Number(ingThreshold) || 10,
        });
        setIngredients((prev) => [...prev, created]);
        showToast({ title: 'Ingredient created', description: created.name, variant: 'success' });
      }
      resetIngForm();
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Save failed', description: apiErr.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmToggle) return;
    setSaving(true);
    try {
      if (confirmToggle.kind === 'pizzas') {
        const updated = await adminService.updatePizza(confirmToggle.id, {
          isActive: confirmToggle.nextActive,
        });
        setPizzas((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      } else if (confirmToggle.kind === 'categories') {
        const updated = await adminService.updateCategory(confirmToggle.id, {
          isActive: confirmToggle.nextActive,
        });
        setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      } else {
        const updated = await adminService.updateIngredient(confirmToggle.id, {
          isActive: confirmToggle.nextActive,
        });
        setIngredients((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      }
      showToast({
        title: confirmToggle.nextActive ? 'Activated' : 'Deactivated',
        description: confirmToggle.name,
        variant: 'success',
      });
      setConfirmToggle(null);
    } catch (err) {
      const apiErr = err as ApiError;
      showToast({ title: 'Action failed', description: apiErr.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AdminSidebar />
      <main id="main-content" className="flex-1 min-w-0 p-gutter-md md:p-gutter-xl flex flex-col gap-gutter-lg max-w-[1280px]">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Catalogue Management
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Create, update, and activate/deactivate pizzas, categories, and ingredients.
            </p>
          </div>
          <div role="tablist" aria-label="Catalog sections" className="flex flex-wrap gap-gutter-xs">
            {(
              [
                { id: 'pizzas', label: `Pizzas (${pizzas.length})` },
                { id: 'categories', label: `Categories (${categories.length})` },
                { id: 'ingredients', label: `Ingredients (${ingredients.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={
                  tab === item.id
                    ? 'px-gutter-md py-2 min-h-[44px] rounded bg-primary text-on-primary font-label text-label-md'
                    : 'px-gutter-md py-2 min-h-[44px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md'
                }
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <PageSkeleton />
        ) : error ? (
          <ErrorState
            title="Could not load catalog"
            message={error}
            onRetry={() => void loadAll()}
          />
        ) : (
          <>
            {/* PIZZAS TAB */}
            {tab === 'pizzas' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <form
                  onSubmit={handlePizzaSubmit}
                  className="lg:col-span-4 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {editingPizzaId ? 'Edit Pizza' : 'Add New Pizza'}
                  </h2>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Name</span>
                    <input
                      type="text"
                      value={pizzaName}
                      onChange={(e) => setPizzaName(e.target.value)}
                      placeholder="Margherita Classica"
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Slug (optional)</span>
                    <input
                      type="text"
                      value={pizzaSlug}
                      onChange={(e) => setPizzaSlug(e.target.value)}
                      placeholder="margherita-classica"
                      className="min-h-[40px] px-3 rounded border border-border bg-surface font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Category</span>
                    <select
                      value={pizzaCatId}
                      onChange={(e) => setPizzaCatId(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Price (INR)</span>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={pizzaPrice}
                      onChange={(e) => setPizzaPrice(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Image Path / URL</span>
                    <input
                      type="text"
                      value={pizzaImageUrl}
                      onChange={(e) => setPizzaImageUrl(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Description</span>
                    <textarea
                      rows={3}
                      value={pizzaDesc}
                      onChange={(e) => setPizzaDesc(e.target.value)}
                      className="px-3 py-2 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pizzaFeatured}
                      onChange={(e) => setPizzaFeatured(e.target.checked)}
                      className="rounded border-border text-primary"
                    />
                    <span className="font-label text-label-md">Featured on storefront</span>
                  </label>

                  <div className="flex gap-gutter-sm pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                    >
                      {saving ? 'Saving...' : editingPizzaId ? 'Update Pizza' : 'Create Pizza'}
                    </button>
                    {editingPizzaId && (
                      <button
                        type="button"
                        onClick={resetPizzaForm}
                        className="px-3 min-h-[44px] rounded border border-border hover:bg-surface-variant font-label text-label-md"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                <div className="lg:col-span-8 flex flex-col gap-gutter-sm">
                  {pizzas.length === 0 ? (
                    <EmptyState
                      icon="local_pizza"
                      title="No pizzas in catalog"
                      description="Create your first menu pizza using the form."
                    />
                  ) : (
                    pizzas.map((pizza) => (
                      <article
                        key={pizza.id}
                        className="bg-surface border border-border rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-title text-title-md text-on-surface">
                              {pizza.name}
                            </h3>
                            <span className="font-label text-label-sm text-text-secondary">
                              {formatInr(pizza.priceInr)}
                            </span>
                            {pizza.isFeatured && (
                              <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm">
                                Featured
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded font-label text-label-sm ${
                                pizza.isActive
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {pizza.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          <p className="font-body text-body-md text-text-secondary">
                            {pizza.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-gutter-xs shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPizzaId(pizza.id);
                              setPizzaName(pizza.name);
                              setPizzaSlug(pizza.slug);
                              setPizzaDesc(pizza.description);
                              setPizzaCatId(pizza.categoryId);
                              setPizzaPrice(String(pizza.priceInr));
                              setPizzaImageUrl(pizza.imageUrl);
                              setPizzaFeatured(pizza.isFeatured);
                            }}
                            className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm inline-flex items-center gap-1"
                          >
                            <Icon name="edit" size={14} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmToggle({
                                kind: 'pizzas',
                                id: pizza.id,
                                name: pizza.name,
                                nextActive: !pizza.isActive,
                              })
                            }
                            className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm"
                          >
                            {pizza.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* CATEGORIES TAB */}
            {tab === 'categories' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <form
                  onSubmit={handleCategorySubmit}
                  className="lg:col-span-4 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {editingCatId ? 'Edit Category' : 'Add Category'}
                  </h2>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Name</span>
                    <input
                      type="text"
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Slug</span>
                    <input
                      type="text"
                      value={catSlug}
                      onChange={(e) => setCatSlug(e.target.value)}
                      placeholder="auto-generated if empty"
                      className="min-h-[40px] px-3 rounded border border-border bg-surface font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Display Order</span>
                    <input
                      type="number"
                      min="0"
                      value={catOrder}
                      onChange={(e) => setCatOrder(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Description</span>
                    <textarea
                      rows={2}
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      className="px-3 py-2 rounded border border-border bg-surface"
                    />
                  </label>
                  <div className="flex gap-gutter-sm pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                    >
                      {saving ? 'Saving...' : editingCatId ? 'Update Category' : 'Create Category'}
                    </button>
                    {editingCatId && (
                      <button
                        type="button"
                        onClick={resetCatForm}
                        className="px-3 min-h-[44px] rounded border border-border hover:bg-surface-variant font-label text-label-md"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                <div className="lg:col-span-8 flex flex-col gap-gutter-sm">
                  {categories.map((cat) => (
                    <article
                      key={cat.id}
                      className="bg-surface border border-border rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-title text-title-md text-on-surface">{cat.name}</h3>
                          <span className="font-mono text-mono-md text-text-secondary">
                            /{cat.slug}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-label text-label-sm ${
                              cat.isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-error-container text-on-error-container'
                            }`}
                          >
                            {cat.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="font-body text-body-md text-text-secondary">
                          {cat.description || 'No description'} • Order: {cat.displayOrder}
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setCatName(cat.name);
                            setCatSlug(cat.slug);
                            setCatDesc(cat.description);
                            setCatOrder(String(cat.displayOrder));
                          }}
                          className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmToggle({
                              kind: 'categories',
                              id: cat.id,
                              name: cat.name,
                              nextActive: !cat.isActive,
                            })
                          }
                          className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm"
                        >
                          {cat.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* INGREDIENTS TAB */}
            {tab === 'ingredients' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                <form
                  onSubmit={handleIngredientSubmit}
                  className="lg:col-span-4 bg-surface border border-border rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {editingIngId ? 'Edit Ingredient' : 'Add Ingredient'}
                  </h2>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Name</span>
                    <input
                      type="text"
                      value={ingName}
                      onChange={(e) => setIngName(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Slug</span>
                    <input
                      type="text"
                      value={ingSlug}
                      onChange={(e) => setIngSlug(e.target.value)}
                      className="min-h-[40px] px-3 rounded border border-border bg-surface font-mono text-mono-md"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">Category</span>
                      <select
                        value={ingCategory}
                        onChange={(e) => setIngCategory(e.target.value as IngredientCategory)}
                        className="min-h-[40px] px-3 rounded border border-border bg-surface"
                      >
                        <option value="base">Base</option>
                        <option value="sauce">Sauce</option>
                        <option value="cheese">Cheese</option>
                        <option value="vegetable">Vegetable</option>
                        <option value="meat">Meat</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">Unit</span>
                      <select
                        value={ingUnit}
                        onChange={(e) => setIngUnit(e.target.value as IngredientUnit)}
                        className="min-h-[40px] px-3 rounded border border-border bg-surface"
                      >
                        <option value="pcs">pcs</option>
                        <option value="g">g</option>
                        <option value="ml">ml</option>
                        <option value="kg">kg</option>
                        <option value="l">l</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">Price (INR)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={ingPrice}
                        onChange={(e) => setIngPrice(e.target.value)}
                        className="min-h-[40px] px-3 rounded border border-border bg-surface"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">Low Threshold</span>
                      <input
                        type="number"
                        min="0"
                        value={ingThreshold}
                        onChange={(e) => setIngThreshold(e.target.value)}
                        className="min-h-[40px] px-3 rounded border border-border bg-surface"
                      />
                    </label>
                  </div>
                  {!editingIngId && (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">Initial Stock</span>
                      <input
                        type="number"
                        min="0"
                        value={ingStock}
                        onChange={(e) => setIngStock(e.target.value)}
                        className="min-h-[40px] px-3 rounded border border-border bg-surface"
                      />
                    </label>
                  )}
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Description</span>
                    <textarea
                      rows={2}
                      value={ingDesc}
                      onChange={(e) => setIngDesc(e.target.value)}
                      className="px-3 py-2 rounded border border-border bg-surface"
                    />
                  </label>
                  <div className="flex gap-gutter-sm pt-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex-1 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-label-md"
                    >
                      {saving
                        ? 'Saving...'
                        : editingIngId
                          ? 'Update Ingredient'
                          : 'Create Ingredient'}
                    </button>
                    {editingIngId && (
                      <button
                        type="button"
                        onClick={resetIngForm}
                        className="px-3 min-h-[44px] rounded border border-border hover:bg-surface-variant font-label text-label-md"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                <div className="lg:col-span-8 flex flex-col gap-gutter-sm">
                  {ingredients.map((ing) => (
                    <article
                      key={ing.id}
                      className="bg-surface border border-border rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-title text-title-md text-on-surface">{ing.name}</h3>
                          <span className="px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-label text-label-sm capitalize">
                            {ing.category}
                          </span>
                          <span className="font-label text-label-sm text-text-secondary tabular-nums">
                            {formatInr(ing.priceInr)} • Stock: {ing.stockQuantity} {ing.unit}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-label text-label-sm ${
                              ing.isActive
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-error-container text-on-error-container'
                            }`}
                          >
                            {ing.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="font-body text-body-md text-text-secondary">
                          {ing.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIngId(ing.id);
                            setIngName(ing.name);
                            setIngSlug(ing.slug);
                            setIngCategory(ing.category);
                            setIngDesc(ing.description);
                            setIngPrice(String(ing.priceInr));
                            setIngUnit(ing.unit);
                            setIngThreshold(String(ing.lowStockThreshold));
                          }}
                          className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmToggle({
                              kind: 'ingredients',
                              id: ing.id,
                              name: ing.name,
                              nextActive: !ing.isActive,
                            })
                          }
                          className="px-3 py-2 min-h-[40px] rounded border border-border hover:bg-surface-variant font-label text-label-sm"
                        >
                          {ing.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <ConfirmDialog
          open={Boolean(confirmToggle)}
          title={confirmToggle?.nextActive ? 'Activate Item' : 'Deactivate Item'}
          description={`Are you sure you want to ${
            confirmToggle?.nextActive ? 'activate' : 'deactivate'
          } "${confirmToggle?.name ?? ''}"?`}
          confirmLabel={confirmToggle?.nextActive ? 'Activate' : 'Deactivate'}
          variant={confirmToggle?.nextActive ? 'primary' : 'danger'}
          busy={saving}
          onConfirm={() => void handleConfirmToggle()}
          onCancel={() => setConfirmToggle(null)}
        />
      </main>
    </div>
  );
}
