// Break-even arithmetic with labeled scenarios. Every input is an ASSUMPTION used to show the method,
// not a price or a forecast. Replace them with numbers read from official pages (and dated) before using.
import { ok, done } from "../../_tools/app.mjs";

const cases = {
  low:  { mau: 100,  payShare: 0.01, price: 3, fixed: 10, costPerPayer: 0.05 },
  base: { mau: 500,  payShare: 0.03, price: 3, fixed: 10, costPerPayer: 0.05 },
  high: { mau: 2000, payShare: 0.05, price: 3, fixed: 10, costPerPayer: 0.05 },
};
const monthly = (c) => { const payers = c.mau * c.payShare; return { payers, revenue: payers * c.price, profit: payers * (c.price - c.costPerPayer) - c.fixed }; };
// Payers needed to cover the fixed cost: fixed / (price - cost per payer).
const breakEvenPayers = (c) => Math.ceil(c.fixed / (c.price - c.costPerPayer));

const r = Object.fromEntries(Object.entries(cases).map(([k, c]) => [k, monthly(c)]));
for (const [k, v] of Object.entries(r)) console.log(`${k}: payers ${v.payers}, revenue $${v.revenue.toFixed(2)}, profit $${v.profit.toFixed(2)} (assumed inputs)`);

ok(Math.abs(r.base.revenue - 45) < 1e-9, "base case: 500 x 3% x $3 = $45 revenue");
ok(r.low.profit < 0 && r.base.profit > 0, "low case loses money, base case does not (with these assumed inputs)");
ok(breakEvenPayers(cases.base) === 4, "break-even is 4 paying users for $10 fixed at $3 (assumed)");
ok(Object.values(cases).every((c) => c.price > c.costPerPayer), "price is above the cost of serving one payer in every case");
done();
