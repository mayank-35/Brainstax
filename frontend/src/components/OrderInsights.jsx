import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const palette = ["#4364db", "#6581e4", "#9dafed", "#c6d1f7", "#8b40bd"];

function count(map, id, name) {
  if (!name) return;
  const key = id || name.trim().toLowerCase();
  if (!map.has(key)) map.set(key, { key, name, value: 0 });
  map.get(key).value++;
}

function ranked(map) {
  return [...map.values()].sort((a, b) => b.value - a.value);
}

export default function OrderInsights({ orders }) {
  if (!orders.length) return null;
  const products = new Map();
  const customers = new Map();
  for (const order of orders) {
    count(customers, order.customerId?._id || order.customerId, order.customer);
    const seen = new Set();
    for (const item of order.items?.length ? order.items : [order]) {
      const name = item.product || item.productName || item.name || item.sku;
      if (typeof name !== "string" || !name.trim()) continue;
      const key = item.productId?._id || item.productId || item.sku || name.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      count(products, key, name);
    }
  }
  const data = ranked(products);
  const slices = data.slice(0, 4);
  if (data.length > 4) {
    slices.push({ name: "Other products", value: data.slice(4).reduce((n, p) => n + p.value, 0) });
  }
  return (
    <div className="mt-3 grid gap-3 lg:grid-cols-2">
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold">Top products by order count</h2>
        {!data.length ? <p>No product data available.</p> : (
          <div className="grid items-center gap-3 sm:grid-cols-2">
            <div className="min-w-0 h-40 sm:order-last">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={slices} dataKey="value" innerRadius="60%" outerRadius="98%" isAnimationActive={false} stroke="none">
                    {slices.map((p, i) => <Cell key={p.key ?? i} fill={palette[i]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="space-y-2 text-xs">
              {slices.map((p, i) => (
                <li key={p.key ?? i} className="flex items-center gap-2">
                  <span className="size-2 shrink-0" style={{ background: palette[i] }} />
                  {p.name}<b className="ml-auto">{p.value}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <section className="rounded-2xl border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold">Top customers</h2>
        {!customers.size && <p>No customer data available.</p>}
        {ranked(customers).slice(0,4).map(customer => (
          <div key={customer.key} className="mt-4 text-xs">
            <div className="mb-1 flex justify-between gap-3">
              {customer.name}<span>{customer.value} / {orders.length} orders</span>
            </div>
            <div className="h-3.5 overflow-hidden rounded-full bg-[#e4cfef]">
              <div className="h-full bg-linear-to-r from-[#6a0dad] to-[#9743d7]" style={{width: (customer.value * 100 / orders.length) + "%"}} />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
