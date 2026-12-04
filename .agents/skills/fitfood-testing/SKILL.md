---
name: fitfood-testing
description: Design or extend FitFood Belgium regression, component, database, accessibility and browser tests.
---

# Test FitFood behavior

1. Convert the requirement into a normal workflow and concrete failure cases. Start from the regression scenarios in [BACKLOG.md](../../../BACKLOG.md).
2. Test pure calculations with Vitest, interaction and accessible labels with Testing Library, and permission and transaction behavior with local PostgreSQL or API integration. Use Playwright for important cross-route or cross-role behavior and axe for critical screens.
3. Use fictional fixtures. Choose edge cases relevant to the rule, such as unknown versus zero nutrients, cross-midnight activity, retrying a transaction or trainer revocation with an existing session.
4. Assert behavior a user or authorized caller can observe. Keep asynchronous checks deterministic and report which suites actually ran.
