---
name: fitfood-security-review
description: Review FitFood Belgium authorization, input boundaries, sensitive data exposure, privileged workflows and dependency risks.
---

# Review FitFood security

1. Start with the matrix in [SECURITY.md](../../../SECURITY.md). Trace the authenticated actor, subject, resource and operation through PostgREST, RLS, RPCs or Edge Functions. Include list/search, joined children, notifications and aggregates.
2. Verify grants and policies for unrelated, pending, accepted, disconnected and suspended actors wherever relevant. Test ownership and role manipulation as denial assertions through the local API. Verify admin and private coaching note boundaries.
3. Check how input and URLs are validated, how privileged functions scope access, whether audit data reveals private content, how retries behave and whether dependencies or build variables expose secrets.
4. Add targeted local regression coverage for confirmed issues. Record affected resources, evidence and checks that remain open.
