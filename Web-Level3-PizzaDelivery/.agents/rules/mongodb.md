---
trigger: model_decision
description: MongoDB and Mongoose modeling, indexing, and availability rules for SLICECRAFT.
---

# MongoDB & Mongoose Rules
- Support both local MongoDB and MongoDB Atlas via `MONGODB_URI`; never assume a local `mongod` is running unless verified.
- Never rely on MongoDB TTL indexes for security expiration enforcement; always check `expiresAt > now` in application code.
- Use atomic conditional updates (`findOneAndUpdate`) for single-use tokens and inventory deductions.
- Return `503` on `/health` and `/health/ready` when `mongoose.connection.readyState !== 1`.
