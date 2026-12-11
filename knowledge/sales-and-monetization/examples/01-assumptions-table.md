# Example: a revenue line with labeled assumptions

**Brief:** "How much could the Pro tier make?"

**Answer shape:**
| # | Assumption | Value | Label | Why or source |
|---|---|---|---|---|
| A1 | Monthly active users (MAU) | low 100 / base 500 / high 2,000 | assumption | none measured; a launch target to test |
| A2 | Share who pay | 1% / 3% / 5% | assumption | no data yet; test with a fake-door button |
| A3 | Price per month | $3 | assumption | to be compared with 3 competitor pages (UNVERIFIED today) |
| A4 | Payment fee | UNVERIFIED | read the provider's price page | |

**Result (base):** 500 x 3% x $3 = $45 a month before fees. Low = $3, high = $300.
**Say aloud:** "These are scenarios, not forecasts. The first real data point is how many people press the Pro button."
**Not built:** Pro, payments, public sign-up. Needs a decision first (docs/decisions.md 2026-12-11).
**Left out on purpose:** a market size, a growth rate, a commission rate.
