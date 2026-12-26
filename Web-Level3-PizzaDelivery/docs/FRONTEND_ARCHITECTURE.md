# Frontend Architecture — SLICECRAFT (Phase P2)

## Directory Structure (`client/src/`)

- `pages/`: Route-level components for Customer Storefront (`LandingPage`, `MenuPage`, `PizzaBuilderPage`, `CheckoutPage`, `OrderTrackingPage`), Customer Auth (`RegisterPage`, `LoginPage`, `VerifyEmailPage`, `ForgotPasswordPage`, `ResetPasswordPage`), Customer Space (`ProfilePage`, `OrdersPage`, `OrderDetailPage`), and Admin Portal (`AdminLoginPage`, `AdminDashboardPage`, `AdminOrdersPage`, `AdminCatalogPage`, `AdminInventoryPage`, `AdminSettingsPage`).
- `components/common/`: Shared layout and primitives (`AppHeader`, `Footer`, `AuthLayout`, `DemoBanner`, `Icon`).
- `components/customer/`: Customer-facing domain widgets (`MenuCatalogSection`, `PizzaCard`, `OrderTimeline`).
- `components/admin/`: Operations widgets (`AdminSidebar`, `AdminInventorySection`).
- `contexts/`: Global React state (`CartContext` with `localStorage` persistence for cart items).
- `types/`: Strict TypeScript domain contracts (`user.ts`, `pizza.ts`, `cart.ts`, `order.ts`, `admin.ts`, `notification.ts`).
- `validators/`: Pure input validation helpers (`authValidators.ts`).
- `services/`: Centralized HTTP client (`apiClient.ts`) and typed backend integration contracts (`contracts.ts`) ready for Phases P3–P6.
- `data/`: Isolated demonstration dataset (`demoData.ts`), explicitly tagged `isDemoData: true`.
- `utils/`: Formatting utilities (`currency.ts` for INR `₹`).

## Design System Preservation

- Tailwind CSS v3 (`tailwind.config.js`) preserves 100% of the Stitch color palette (`#FAF8F4` background, `#D9362B` primary, `#FFFFFF` surface, `#E9E5DE` border, semantic containers), spacing tokens (`gutter-*`, `section`, `page-margin`), and typography (`Gelasio`, `Lato`, `Source Code Pro`) bundled locally via `@fontsource/*` with `lucide-react` icons.
