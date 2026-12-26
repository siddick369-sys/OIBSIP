import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CatalogPizza, CompactPizzaRatingSummary } from '../../types/api';
import { formatInr } from '../../utils/currency';
import { Icon } from '../common/Icon';

interface PizzaCardProps {
  pizza: CatalogPizza;
  categoryName?: string;
  ratingSummary?: CompactPizzaRatingSummary;
  onAddToCart: (pizza: CatalogPizza) => void;
}

const FALLBACK_IMAGE = '/assets/menu-pepperoni.jpg';

export function PizzaCard({ pizza, categoryName, ratingSummary, onAddToCart }: PizzaCardProps) {
  const [justAdded, setJustAdded] = useState(false);
  const [imgSrc, setImgSrc] = useState(
    pizza.imageUrl && pizza.imageUrl.trim().length > 0 ? pizza.imageUrl : FALLBACK_IMAGE,
  );

  const handleAdd = () => {
    onAddToCart(pizza);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="bg-surface text-on-surface border border-border rounded-md overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-state-change flex flex-col h-full">
      <Link to={`/menu/${pizza.id}`} className="relative block">
        <img
          src={imgSrc}
          alt={`${pizza.name} pizza`}
          onError={() => {
            if (imgSrc !== FALLBACK_IMAGE) setImgSrc(FALLBACK_IMAGE);
          }}
          className="w-full aspect-[4/3] object-cover"
        />
        {pizza.isFeatured && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface/95 text-on-surface border border-border shadow-sm font-label text-label-sm">
            <Icon name="local_fire_department" size={13} className="text-primary" />
            <span>Featured</span>
          </span>
        )}
      </Link>
      <div className="p-gutter-md flex flex-col gap-gutter-xs flex-1">
        <div className="flex items-start justify-between gap-gutter-sm">
          <Link
            to={`/menu/${pizza.id}`}
            className="font-title text-title-md text-on-surface hover:text-primary-hover"
          >
            {pizza.name}
          </Link>
          <span className="font-title text-title-md text-on-surface tabular-nums shrink-0">
            {formatInr(pizza.priceInr)}
          </span>
        </div>
        <p className="font-body text-body-md text-text-secondary flex-1">{pizza.description}</p>
        <div className="pt-gutter-xs flex flex-wrap items-center justify-between gap-2">
          {pizza.isActive ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container text-on-success-container">
              <Icon name="check_circle" size={14} />
              <span className="font-label text-label-sm">Available</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-error-container text-on-error-container">
              <Icon name="cancel" size={14} />
              <span className="font-label text-label-sm">Unavailable</span>
            </span>
          )}
          {ratingSummary && ratingSummary.reviewCount > 0 && (
            <span
              className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface tabular-nums"
              aria-label={`Rated ${ratingSummary.averageRating.toFixed(1)} out of 5 from ${ratingSummary.reviewCount} reviews`}
            >
              <Icon name="star" size={14} className="fill-current text-primary" />
              <span>{ratingSummary.averageRating.toFixed(1)}</span>
              <span className="text-text-secondary">({ratingSummary.reviewCount})</span>
            </span>
          )}
        </div>
      </div>
      <div className="px-gutter-md pb-gutter-md pt-gutter-xs flex items-center justify-between gap-gutter-sm border-t border-border">
        <span className="font-label text-label-md text-text-secondary capitalize">
          {categoryName ?? pizza.categorySlug}
        </span>
        <button
          type="button"
          disabled={!pizza.isActive}
          onClick={handleAdd}
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-state-change font-label text-label-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Icon name={justAdded ? 'check' : 'add_shopping_cart'} size={18} />
          <span>{justAdded ? 'Added' : 'Add to Cart'}</span>
        </button>
      </div>
    </article>
  );
}
