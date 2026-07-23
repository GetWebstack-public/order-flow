import pg from "pg";
import { createClient } from "redis";

const QUEUE = "order-jobs";

const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/postgres",
});

const redis = createClient({
  url: process.env.REDIS_URL || "redis://localhost:6379",
});
redis.on("error", (err) => console.error("Redis error:", err.message));

function computeTotalCents(items) {
  return items.reduce((sum, item) => sum + item.priceCents * item.qty, 0);
}

async function processJob(raw) {
  const { orderId, items } = JSON.parse(raw);
  const totalCents = computeTotalCents(items);
  await pool.query(
    "UPDATE orders SET total_cents = $1, status = 'processed' WHERE id = $2",
    [totalCents, orderId]
  );
  console.log(`Processed order ${orderId}: total ${totalCents} cents`);
}

async function main() {
  await redis.connect();
  console.log(`Worker consuming '${QUEUE}'`);
  for (;;) {
    const res = await redis.brPop(QUEUE, 5);
    if (!res) continue;
    try {
      await processJob(res.element);
    } catch (err) {
      console.error("Job failed:", err);
    }
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
