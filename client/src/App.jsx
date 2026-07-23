import { useEffect, useState } from "react";

const money = (cents) =>
  cents == null ? "—" : `$${(cents / 100).toFixed(2)}`;

export default function App() {
  const [orders, setOrders] = useState([]);
  const [customer, setCustomer] = useState("");
  const [items, setItems] = useState([{ name: "", price: "", qty: 1 }]);
  const [discountCode, setDiscountCode] = useState("");
  const [error, setError] = useState(null);

  const load = () =>
    fetch("/api/orders")
      .then((r) => r.json())
      .then(setOrders)
      .catch(() => {});

  useEffect(() => {
    load();
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, []);

  const setItem = (i, field, value) => {
    setItems((prev) =>
      prev.map((item, j) => (j === i ? { ...item, [field]: value } : item))
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const payload = {
      customer,
      items: items.map((i) => ({
        name: i.name,
        priceCents: Math.round(parseFloat(i.price || "0") * 100),
        qty: parseInt(i.qty, 10) || 0,
      })),
    };
    if (discountCode.trim()) payload.discountCode = discountCode.trim();
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error || `Request failed (${res.status})`);
      return;
    }
    setCustomer("");
    setItems([{ name: "", price: "", qty: 1 }]);
    setDiscountCode("");
    load();
  };

  return (
    <main className="wrap">
      <h1>Order Flow</h1>

      <form className="card" onSubmit={submit}>
        <h2>New order</h2>
        <input
          placeholder="Customer name"
          value={customer}
          onChange={(e) => setCustomer(e.target.value)}
          required
        />
        {items.map((item, i) => (
          <div className="item-row" key={i}>
            <input
              placeholder="Item name"
              value={item.name}
              onChange={(e) => setItem(i, "name", e.target.value)}
              required
            />
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Price"
              value={item.price}
              onChange={(e) => setItem(i, "price", e.target.value)}
              required
            />
            <input
              type="number"
              min="1"
              value={item.qty}
              onChange={(e) => setItem(i, "qty", e.target.value)}
              required
            />
          </div>
        ))}
        <input
          placeholder="Discount code (optional, e.g. SAVE10)"
          value={discountCode}
          onChange={(e) => setDiscountCode(e.target.value)}
        />
        <div className="actions">
          <button
            type="button"
            onClick={() => setItems([...items, { name: "", price: "", qty: 1 }])}
          >
            + Add item
          </button>
          <button type="submit" className="primary">
            Place order
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>

      <section className="card">
        <h2>Orders</h2>
        {orders.length === 0 && <p>No orders yet.</p>}
        <ul className="orders">
          {orders.map((o) => (
            <li key={o.id}>
              <div>
                <strong>{o.customer}</strong>
                <span className="items-summary">
                  {" "}
                  · {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                </span>
                {o.discount_code && (
                  <span className="discount-chip">
                    {o.discount_code} −{o.discount_percent}%
                  </span>
                )}
              </div>
              <div className="right">
                <span className={`status ${o.status}`}>{o.status}</span>
                <span className="total">{money(o.total_cents)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
