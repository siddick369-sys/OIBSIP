import { Link } from 'react-router-dom';
import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { Icon } from '../components/common/Icon';
import { OrderTimeline } from '../components/customer/OrderTimeline';
import { DEMO_TRACKED_ORDER } from '../data/demoData';

export function OrderTrackingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-background">
              Track Your Order
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Demonstration order timeline (live backend order tracking will be connected in Phase P5).
            </p>
          </div>
          <Link
            to="/checkout"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded bg-surface text-on-surface border border-border hover:bg-surface-variant font-label text-label-md"
          >
            <Icon name="arrow_back" size={18} />
            <span>Back to Checkout</span>
          </Link>
        </div>

        <OrderTimeline order={DEMO_TRACKED_ORDER} />
      </main>
      <Footer />
    </div>
  );
}
