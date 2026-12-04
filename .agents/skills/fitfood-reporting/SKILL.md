---
name: fitfood-reporting
description: Build or adjust FitFood Belgium nutrition, workout, measurement, goal or record metrics and reports.
---

# Implement FitFood reports

1. Define the metric, source evidence, date grouping, units, comparison direction and averaging denominator. Check [docs/database.md](../../../docs/database.md) for snapshot and time semantics.
2. Use historical nutrition bases and the effective target per report date. Preserve missing observations, partial values and explicit zero. Exclude planned diary rows and workout sets without completed status.
3. Compare only compatible exercise variants and units. Verify drill-down and historical corrections, including losing record or goal evidence. Include accessible table output with units.
4. Validate aggregation on date boundaries and partial or empty inputs. Verify subject authorization on source queries, totals and drill-downs using owner, accepted trainer and an unauthorized actor.
