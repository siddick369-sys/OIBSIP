import { AppHeader } from '../components/common/AppHeader';
import { Footer } from '../components/common/Footer';
import { MenuCatalogSection } from '../components/customer/MenuCatalogSection';

export function MenuPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <AppHeader />
      <main id="main-content" className="flex-1 pt-gutter-lg">
        <MenuCatalogSection headingLevel="h1" />
      </main>
      <Footer />
    </div>
  );
}
