import json
import os

import psycopg2
import psycopg2.pool
import redis as redis_lib
from flask import Flask, jsonify, request
from flask_cors import CORS
from psycopg2.extras import RealDictCursor

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgres://postgres:postgres@localhost:5432/postgres"
)
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
PORT = int(os.environ.get("PORT", 4000))
QUEUE = "order-jobs"

DISCOUNT_CODES = {"SAVE10": 10, "SAVE25": 25}

pool = psycopg2.pool.SimpleConnectionPool(1, 5, DATABASE_URL)
queue = redis_lib.from_url(REDIS_URL, decode_responses=True)

app = Flask(__name__)
CORS(app)


def query(sql, params=None, fetch=True):
    conn = pool.getconn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(sql, params)
            rows = cur.fetchall() if fetch and cur.description else None
        conn.commit()
        return rows
    finally:
        pool.putconn(conn)


def serialize(row):
    out = dict(row)
    if out.get("created_at") is not None:
        out["created_at"] = out["created_at"].isoformat()
    return out


def ensure_schema():
    query(
        """
        CREATE TABLE IF NOT EXISTS orders (
          id SERIAL PRIMARY KEY,
          customer TEXT NOT NULL,
          items JSONB NOT NULL,
          total_cents INTEGER,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        """,
        fetch=False,
    )
    query(
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_code TEXT",
        fetch=False,
    )
    query(
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_percent INTEGER",
        fetch=False,
    )


def seed_if_empty():
    (row,) = query("SELECT COUNT(*)::int AS n FROM orders")
    if row["n"] > 0:
        return
    query(
        """
        INSERT INTO orders (customer, items, total_cents, status) VALUES
        ('Ada Lovelace',
         '[{"name":"Notebook","priceCents":1250,"qty":2}]', 2500, 'processed'),
        ('Grace Hopper',
         '[{"name":"Compiler mug","priceCents":1800,"qty":1},{"name":"Sticker pack","priceCents":500,"qty":3}]',
         3300, 'processed')
        """,
        fetch=False,
    )
    print("Seeded demo orders")


@app.get("/api/health")
def health():
    return jsonify({"ok": True})


@app.get("/api/orders")
def list_orders():
    rows = query("SELECT * FROM orders ORDER BY id DESC LIMIT 50")
    return jsonify([serialize(r) for r in rows])


@app.post("/api/orders")
def create_order():
    body = request.get_json(silent=True) or {}
    customer = body.get("customer")
    items = body.get("items")

    if not isinstance(customer, str) or not customer.strip():
        return jsonify({"error": "customer is required"}), 422
    if not isinstance(items, list) or len(items) == 0:
        return jsonify({"error": "items must be a non-empty array"}), 422
    for item in items:
        if (
            not isinstance(item, dict)
            or not isinstance(item.get("name"), str)
            or not isinstance(item.get("priceCents"), int)
            or isinstance(item.get("priceCents"), bool)
            or item["priceCents"] < 0
            or not isinstance(item.get("qty"), int)
            or isinstance(item.get("qty"), bool)
            or item["qty"] < 1
        ):
            return (
                jsonify({"error": "each item needs name, priceCents >= 0, qty >= 1"}),
                422,
            )

    code = None
    percent = None
    discount_code = body.get("discountCode")
    if discount_code is not None and str(discount_code).strip():
        code = str(discount_code).strip().upper()
        percent = DISCOUNT_CODES.get(code)
        if percent is None:
            return jsonify({"error": f"unknown discount code: {code}"}), 422

    (order,) = query(
        """
        INSERT INTO orders (customer, items, status, discount_code, discount_percent)
        VALUES (%s, %s, 'pending', %s, %s) RETURNING *
        """,
        (customer.strip(), json.dumps(items), code, percent),
    )

    queue.lpush(
        QUEUE,
        json.dumps({"orderId": order["id"], "items": items, "discount_percent": percent}),
    )

    return jsonify(serialize(order)), 201


if __name__ == "__main__":
    ensure_schema()
    seed_if_empty()
    app.run(host="0.0.0.0", port=PORT)
