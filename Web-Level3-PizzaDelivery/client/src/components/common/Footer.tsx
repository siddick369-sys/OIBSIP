import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-surface border-t border-border mt-gutter-xl">
      <div className="max-w-[1280px] mx-auto px-gutter-md md:px-page-margin py-gutter-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-headline text-title-lg text-on-surface">SLICECRAFT</span>
          <p className="font-body text-body-md text-text-secondary">
            Stone-baked artisanal pizzas, custom builds, and INR checkout.
          </p>
        </div>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-gutter-lg font-label text-label-md text-on-surface"
        >
          <Link to="/menu" className="hover:text-primary-hover">
            Menu
          </Link>
          <Link to="/builder" className="hover:text-primary-hover">
            Pizza Builder
          </Link>
          <Link to="/checkout" className="hover:text-primary-hover">
            Cart &amp; Checkout
          </Link>
          <Link to="/orders" className="hover:text-primary-hover">
            My Orders
          </Link>
          <Link to="/profile" className="hover:text-primary-hover">
            Account
          </Link>
        </nav>
      </div>
    </footer>
  );
}
