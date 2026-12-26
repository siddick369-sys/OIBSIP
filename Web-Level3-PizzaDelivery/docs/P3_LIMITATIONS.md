# Phase P3.0 Limitations

1. **No Live MongoDB Instance Tested Locally:** `mongod` and `mongosh` are not installed in the local environment, and no MongoDB Atlas cluster was created. All database readiness tests use an injected probe (`checkDb`), not a live MongoDB connection.
2. **Foundation Only (No Business Endpoints Yet):** Auth, catalog, inventory, orders, Razorpay TEST MODE, and email delivery are intentionally out of P3.0 scope.
3. **Render Deployment Not Executed:** `render.yaml` and build/start scripts are verified locally only; no live Render deployment was performed.
