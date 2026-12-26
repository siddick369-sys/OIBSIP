import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminProtectedRoute } from './components/admin/AdminProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ForbiddenPage, NotFoundPage, ServerErrorPage } from './components/common/HttpErrorView';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { ToastProvider } from './contexts/ToastContext';
import { CheckoutPage } from './pages/CheckoutPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { LoyaltyPage } from './pages/LoyaltyPage';
import { MenuPage } from './pages/MenuPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersPage } from './pages/OrdersPage';
import { PizzaBuilderPage } from './pages/PizzaBuilderPage';
import { PizzaDetailPage } from './pages/PizzaDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminOrdersPage = lazy(() =>
  import('./pages/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
);
const AdminOrderDetailPage = lazy(() =>
  import('./pages/AdminOrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage })),
);
const AdminCatalogPage = lazy(() =>
  import('./pages/AdminCatalogPage').then((m) => ({ default: m.AdminCatalogPage })),
);
const AdminInventoryPage = lazy(() =>
  import('./pages/AdminInventoryPage').then((m) => ({ default: m.AdminInventoryPage })),
);
const AdminReviewsPage = lazy(() =>
  import('./pages/AdminReviewsPage').then((m) => ({ default: m.AdminReviewsPage })),
);
const AdminSettingsPage = lazy(() =>
  import('./pages/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);

function AdminRouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen flex items-center justify-center bg-background text-text-secondary font-body text-body-md"
    >
      Loading admin portal...
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <BrowserRouter>
            <ErrorBoundary>
              <Suspense fallback={<AdminRouteFallback />}>
                <Routes>
              {/* Public Storefront & Ordering */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/menu/:pizzaId" element={<PizzaDetailPage />} />
              <Route path="/builder" element={<PizzaBuilderPage />} />
              <Route path="/cart" element={<CheckoutPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/orders/track" element={<Navigate to="/orders" replace />} />

              {/* Customer Auth */}
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Protected Customer Account Space */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders"
                element={
                  <ProtectedRoute>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders/:orderId"
                element={
                  <ProtectedRoute>
                    <OrderDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/loyalty"
                element={
                  <ProtectedRoute>
                    <LoyaltyPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Portal */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <AdminProtectedRoute requiredPermission="admin:dashboard">
                    <AdminDashboardPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/orders"
                element={
                  <AdminProtectedRoute requiredPermission="admin:orders">
                    <AdminOrdersPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/orders/:orderId"
                element={
                  <AdminProtectedRoute requiredPermission="admin:orders">
                    <AdminOrderDetailPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/catalog"
                element={
                  <AdminProtectedRoute requiredPermission="admin:catalog">
                    <AdminCatalogPage initialTab="pizzas" />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/products"
                element={
                  <AdminProtectedRoute requiredPermission="admin:catalog">
                    <AdminCatalogPage initialTab="pizzas" />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/categories"
                element={
                  <AdminProtectedRoute requiredPermission="admin:catalog">
                    <AdminCatalogPage initialTab="categories" />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/ingredients"
                element={
                  <AdminProtectedRoute requiredPermission="admin:catalog">
                    <AdminCatalogPage initialTab="ingredients" />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/inventory"
                element={
                  <AdminProtectedRoute requiredPermission="admin:inventory">
                    <AdminInventoryPage initialTab="stock" />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/inventory/movements"
                element={
                  <AdminProtectedRoute requiredPermission="admin:inventory">
                    <AdminInventoryPage initialTab="movements" />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/reviews"
                element={
                  <AdminProtectedRoute requiredPermission="admin:orders">
                    <AdminReviewsPage />
                  </AdminProtectedRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <AdminProtectedRoute requiredPermission="admin:dashboard">
                    <AdminSettingsPage />
                  </AdminProtectedRoute>
                }
              />

              <Route path="/403" element={<ForbiddenPage />} />
              <Route path="/500" element={<ServerErrorPage />} />
              <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
