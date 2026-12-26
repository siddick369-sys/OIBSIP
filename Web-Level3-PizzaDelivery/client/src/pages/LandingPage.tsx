import { Link } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { MenuCatalogSection } from '../components/customer/MenuCatalogSection';

const HERO_IMAGE = '/assets/landing-local-0.jpg';

export function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* Hero Section */}
        <section className="max-w-[1280px] mx-auto px-gutter-md md:px-page-margin py-gutter-xl md:py-section">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <div className="inline-flex items-center gap-gutter-xs self-start px-3 py-1.5 rounded-full bg-secondary-container text-on-secondary-container">
                <Icon name="local_fire_department" size={16} />
                <span className="font-label text-label-md">Stone-Baked in 90 Seconds</span>
              </div>

              <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-background text-balance">
                Hand-stretched dough, baked to order and delivered hot.
              </h1>

              <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
                Choose from chef-crafted sourdough classics or compose your own pie across five
                artisanal crusts, five house sauces, fresh cheeses, and crisp market vegetables.
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                <a
                  href="#menu"
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[48px] rounded bg-primary text-on-primary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
                >
                  <span className="font-label text-label-lg">Order Now</span>
                  <Icon name="arrow_forward" size={18} />
                </a>

                <Link
                  to="/builder"
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[48px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
                >
                  <Icon name="tune" size={18} />
                  <span className="font-label text-label-lg">Build Your Pizza</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-gutter-md pt-gutter-md border-t border-border">
                <div>
                  <p className="font-title text-title-lg text-on-background tabular-nums">5 Bases</p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Artisanal crusts
                  </p>
                </div>
                <div>
                  <p className="font-title text-title-lg text-on-background tabular-nums">5 Sauces</p>
                  <p className="font-body text-body-md text-on-surface-variant">House-simmered</p>
                </div>
                <div>
                  <p className="font-title text-title-lg text-on-background tabular-nums">INR ₹</p>
                  <p className="font-body text-body-md text-on-surface-variant">Transparent pricing</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-lg overflow-hidden border border-border bg-surface shadow-sm">
                <img
                  src={HERO_IMAGE}
                  alt="Freshly baked wood-fired Neapolitan Margherita pizza with melted mozzarella and basil leaves"
                  className="w-full aspect-[16/10] object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Menu Catalog Section */}
        <MenuCatalogSection />

        {/* How It Works */}
        <section
          id="how-it-works"
          className="max-w-[1280px] mx-auto px-gutter-md md:px-page-margin py-gutter-xl border-t border-border"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
                How SLICECRAFT works
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
                  <Icon name="restaurant_menu" size={24} className="text-primary-hover" />
                  <h3 className="font-title text-title-md text-on-surface">Pick or Build</h3>
                  <p className="font-body text-body-md text-text-secondary">
                    Order a chef classic or customize base, sauce, cheese, and toppings.
                  </p>
                </div>
                <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
                  <Icon name="verified_user" size={24} className="text-primary-hover" />
                  <h3 className="font-title text-title-md text-on-surface">Verified Checkout</h3>
                  <p className="font-body text-body-md text-text-secondary">
                    Server-quoted INR totals with Razorpay TEST MODE signature verification.
                  </p>
                </div>
                <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
                  <Icon name="delivery_dining" size={24} className="text-primary-hover" />
                  <h3 className="font-title text-title-md text-on-surface">Live Tracking</h3>
                  <p className="font-body text-body-md text-text-secondary">
                    Follow your order from Received to In Kitchen and Out for Delivery.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-gutter-md">
              <div className="bg-surface border border-border rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="inline-flex items-center gap-gutter-xs text-primary-hover">
                  <Icon name="tune" size={20} />
                  <span className="font-label text-label-md">Custom Pizza Studio</span>
                </div>
                <h3 className="font-headline text-headline-md text-on-background">
                  Craft your own pie
                </h3>
                <p className="font-body text-body-md text-text-secondary">
                  Select your crust, sauce, cheese, and fresh market vegetables with live price
                  updates.
                </p>
                <Link
                  to="/builder"
                  className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                >
                  <span>Open Pizza Builder</span>
                  <Icon name="arrow_forward" size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
