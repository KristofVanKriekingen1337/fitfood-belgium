# FitFood Belgium

FitFood Belgium is a private fitness and nutrition tracker with English and Dutch interfaces. It covers accounts, food and meal logging, nutrition targets, water, habits, workouts, coaching, reports, goals and achievements. The frontend is a static React app backed by Supabase.

## Run locally

Use Node.js 24, pnpm 11.25, Supabase CLI 3.5 and a Docker-compatible runtime.

```sh
pnpm install --frozen-lockfile
supabase start
cp .env.example .env.local
pnpm dev
```

In `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the local API URL and publishable or legacy anon key printed by Supabase. Restart Vite after changing the file. Open the Vite URL and register. Confirmation and password reset messages appear in the local mail catcher on port 54324. The local database applies the ordered migrations, which include the initial food categories, habit suggestions and exercise catalog.

## Verify

- `pnpm test` runs component, calculation and embedded PostgreSQL policy tests.
- `pnpm test:e2e` runs browser tests after `pnpm exec playwright install chromium`. CI also tests Firefox and WebKit. Set `FITFOOD_CHROMIUM_PATH` to use an installed Chromium-family browser locally.
- `supabase test db` and `pnpm test:api` exercise the disposable Supabase stack and its real authentication and API paths.
- `pnpm build` creates static files in `dist/`. Use `VITE_PUBLIC_BASE=/repository-name/` for a GitHub Pages project site.

## Deployment

Review the [release backlog](BACKLOG.md#implementation-status) before a public launch. The Pages workflow is manually triggered and requires validation to pass. Configure the `github-pages` environment with the hosted Supabase URL and publishable key. Set the exact public application entry as Supabase Auth's Site URL and include it in the redirect allowlist. Apply reviewed SQL migrations and deploy Edge Functions independently from Pages. Configure Google and Discord in Supabase before enabling their corresponding Vite flags.

The Pages workflow waits for GitHub to list the uploaded build before publishing. The publishing step requests cancellation if the deployment is still pending after three minutes. A failed publishing step includes a run summary and uses GitHub Actions notifications according to the operator's GitHub notification settings.

Apply the coaching info, video feedback, coaching conversations and trainee dashboards migrations before deploying a Pages build that includes those screens. Each migration adds protected tables and extends the existing personal data export.
Apply the trainee roster and video notifications migration before deploying the My Trainees and notification screens.

Supabase's default confirmation and recovery links use PKCE and should be opened in the browser that requested the email. If your project supports editing Auth email templates, the templates in `supabase/templates/` support confirmation and recovery across browsers. New Free projects need custom SMTP to edit Auth templates or send Auth email to users outside the project team. [Supabase email templates](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier) · [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

Account deletion requires the `delete-account` Edge Function, an explicit allowlist in `FITFOOD_ALLOWED_ORIGINS`, and `FITFOOD_DELETE_ACCOUNT_ENABLED=true` on the function. Enable the matching frontend flag after the reviewed deletion process and real integration tests are in place.

For `pnpm test:api`, set `FITFOOD_DELETE_ACCOUNT_ENABLED=true` in the ignored `supabase/functions/.env` before starting the disposable local stack. The suite deletes only the accounts it creates.

[Architecture](ARCHITECTURE.md) · [Database design](docs/database.md) · [Permissions and security](SECURITY.md) · [Product specification](docs/product-spec.md)

<details>
<summary>Sign-in image provenance</summary>

The [sign-in image](public/training-studio.webp) was created with built-in ImageGen and encoded as WebP.

> Create one photoreal editorial hero background asset for the independent FitFood Belgium fitness and nutrition tracker login screen. Landscape 3:2, dark industrial modern training studio, a single unbranded matte-black kettlebell and subtle rough charcoal concrete, highly intentional composition, hard bright neon lime light #6DFF01 catching the handle and the right edge, very subtle purple shadow light #A855F7 behind. Main silhouette grounded and centered toward the lower-right, upper-left very dark with generous simple negative space for a UI overlay. Athletic performance equipment campaign photography, strong chiaroscuro, exceptionally clean, no people, no words, no logo, no watermark, no diagrams.

</details>
