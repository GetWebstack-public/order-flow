import pg from "pg";

export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/postgres",
});

export async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer TEXT NOT NULL,
      items JSONB NOT NULL,
      total_cents INTEGER,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

export async function seedIfEmpty() {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM orders");
  if (rows[0].n > 0) return;
  await pool.query(
    `INSERT INTO orders (customer, items, total_cents, status) VALUES
     ('Ada Lovelace', '[{"name":"Notebook","priceCents":1250,"qty":2}]', 2500, 'processed'),
     ('Grace Hopper', '[{"name":"Compiler mug","priceCents":1800,"qty":1},{"name":"Sticker pack","priceCents":500,"qty":3}]', 3300, 'processed')`
  );
  console.log("Seeded demo orders");
}
