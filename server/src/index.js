import express from "express";
import cors from "cors";
import { createClient } from "redis";
import { pool, ensureSchema, seedIfEmpty } from "./db.js";

const PORT = process.env.PORT || 4000;
const QUEUE = "order-jobs";

const redis = createClient({
  url: process.env.REDIS_URL || "redis://localhost:6379",
});
redis.on("error", (err) => console.error("Redis error:", err.message));

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/orders", async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM orders ORDER BY id DESC LIMIT 50"
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

app.post("/api/orders", async (req, res, next) => {
  try {
    const { customer, items } = req.body || {};
    if (!customer || typeof customer !== "string" || !customer.trim()) {
      return res.status(422).json({ error: "customer is required" });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(422).json({ error: "items must be a non-empty array" });
    }
    for (const item of items) {
      if (
        !item ||
        typeof item.name !== "string" ||
        !Number.isInteger(item.priceCents) ||
        item.priceCents < 0 ||
        !Number.isInteger(item.qty) ||
        item.qty < 1
      ) {
        return res
          .status(422)
          .json({ error: "each item needs name, priceCents >= 0, qty >= 1" });
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO orders (customer, items, status)
       VALUES ($1, $2, 'pending') RETURNING *`,
      [customer.trim(), JSON.stringify(items)]
    );
    const order = rows[0];

    await redis.lPush(QUEUE, JSON.stringify({ orderId: order.id, items }));

    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal error" });
});

async function main() {
  await ensureSchema();
  await seedIfEmpty();
  await redis.connect();
  app.listen(PORT, () => console.log(`API listening on :${PORT}`));
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
