# OIBSIP Level 3 — Requirements Compliance Matrix (End of Phase P2)

| Official Requirement | Page / File | Status | Mode | Remaining Work (Phases P3–P6) |
| :--- | :--- | :---: | :---: | :--- |
| Landing & Menu Catalog | `LandingPage.tsx`, `MenuPage.tsx` | DONE | DEMO | Connect `GET /api/pizzas` (P5) |
| Custom Pizza Builder (5 bases, 5 sauces, cheese, veggies) | `PizzaBuilderPage.tsx` | DONE | DEMO | Connect `GET /api/ingredients` & stock checks (P5) |
| Cart & Checkout UI | `CheckoutPage.tsx`, `CartContext.tsx` | PARTIAL | DEMO | Server-side price recalculation & order creation (P4–P5) |
| Razorpay TEST MODE Payment | `CheckoutPage.tsx` | PARTIAL | UI | Backend order creation + HMAC-SHA256 signature verification (P6) |
| Order Tracking (`Received`, `In Kitchen`, `Out for Delivery`) | `OrderTrackingPage.tsx`, `OrderDetailPage.tsx` | DONE | DEMO | Live status from MongoDB `Order` (P5) |
| Customer Registration | `RegisterPage.tsx` | PARTIAL | UI | `POST /api/auth/register` + `bcryptjs` + email token (P3–P5) |
| Email Verification | `VerifyEmailPage.tsx` | PARTIAL | UI | Token generation, Nodemailer delivery, verification endpoint (P3–P5) |
| Customer JWT Login | `LoginPage.tsx` | PARTIAL | UI | `POST /api/auth/login` + JWT cookie/header + session (P3–P5) |
| Password Reset | `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx` | PARTIAL | UI | Tokenized reset flow & email delivery (P3–P5) |
| Customer Profile & Order History | `ProfilePage.tsx`, `OrdersPage.tsx` | PARTIAL | DEMO | `GET/PUT /api/users/me` & `GET /api/orders/my` (P5) |
| Separate Admin Login & RBAC | `AdminLoginPage.tsx` | PARTIAL | UI | Backend `role === 'admin'` middleware & JWT enforcement (P3–P5) |
| Admin Dashboard & Order Status Management | `AdminDashboardPage.tsx`, `AdminOrdersPage.tsx` | PARTIAL | DEMO | Real KPIs & `PATCH /api/admin/orders/:id/status` (P3–P5) |
| Admin Catalog CRUD | `AdminCatalogPage.tsx` | PARTIAL | DEMO | Persist CRUD to MongoDB `Pizza` & `Ingredient` (P3–P5) |
| Stock Decrement, Manual Adjustment, Thresholds & Alerts | `AdminInventoryPage.tsx` | PARTIAL | DEMO | Atomic MongoDB updates, `StockMovement` persistence, auto alerts (P4–P5) |
| Email Notifications (Orders & Low Stock) | `AdminSettingsPage.tsx` | PARTIAL | UI | Nodemailer SMTP service triggered by order/stock events (P3–P5) |
