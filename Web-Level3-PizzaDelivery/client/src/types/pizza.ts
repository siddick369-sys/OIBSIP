export type PizzaCategory = 'all' | 'classic' | 'meat' | 'veg';

export type PizzaSortOption = 'featured' | 'price-asc' | 'price-desc';

export type AvailabilityStatus = 'available' | 'low_stock' | 'out_of_stock';

export interface PizzaItem {
  id: string;
  name: string;
  description: string;
  category: Exclude<PizzaCategory, 'all'>;
  priceInr: number;
  image: string;
  availability: AvailabilityStatus;
  isActive: boolean;
  ingredients?: string[];
  isDemoData: true;
}

export interface BuilderOption {
  id: string;
  label: string;
  description: string;
  priceInr: number;
}

export interface BuilderSelection {
  base: BuilderOption;
  sauce: BuilderOption;
  cheese: BuilderOption;
  vegetables: BuilderOption[];
}
