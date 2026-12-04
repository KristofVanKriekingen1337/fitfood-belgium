---
name: fitfood-ui
description: Build or revise FitFood Belgium layouts, navigation, forms, charts or interactive components.
---

# Implement FitFood interfaces

1. Read the [interface design](../../../ARCHITECTURE.md#interface) and reuse shared semantic tokens and components. Use lime for primary interactions and purple for coaching or achievements, with text or icon labels for meaning.
2. Use EN/NL keys and locale-aware dates, decimals and units. Include relevant loading, empty and recoverable error states based on authorized data. Display the trainee context in coaching views.
3. Exercise desktop and touch layouts, keyboard order, focus, form errors and reduced motion. Provide a keyboard alternative to drag-and-drop and a readable data table for chart content.
4. Test accessible names and interaction through the rendered UI. Add Playwright and axe checks where the workflow crosses routes or is critical.
