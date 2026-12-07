# Momig

Gentle self-care tracking for the months after birth: food, water and movement. She tracks only what she switches on; no suggested calorie targets, gentle notes only if she sets her own goal, and a Hide numbers switch. A sister app to [Bebig](https://github.com/mv-riba/bebig), published by MVR Studios. **Not medical advice**, and the app says so.

## Run locally

```bash
npm ci
npm run dev        # http://localhost:5173 (local mode: accounts and entries stay in the browser)
npm test           # unit tests: day boundaries, totals, gentle notes, store/outbox, paged sync
npm run typecheck
npm run build      # production bundle in dist/ (cloud mode, from momig.config.json)
```

Database checks (needs a local Postgres; no Supabase required):

```bash
PGHOST=… PGPORT=… PGUSER=… supabase/tests/run.sh   # stub → migrations → every *.test.sql; every line must end in "t"
```

## Architecture

Same as Bebig, with the lessons from Bebig's QA applied from day one.

| Layer | Choice | Notes |
|---|---|---|
| UI | React 19 + TypeScript, bundled by esbuild | Installable PWA, service worker for offline use. Back button closes sheets and screens (`src/ui/back.ts`). rem units for controls |
| Data on device | `src/lib/store.ts` + `src/lib/idb.ts` | **IndexedDB**, not localStorage. Instant saves, an outbox with one op per row, client UUIDs (no duplicates on retry), soft deletes, undo. A failed save is shown, never silent |
| Backend | Supabase (Postgres + Auth), dependency-free client (`src/lib/supabase.ts`) | RLS on every table: every row belongs to `created_by = auth.uid()`. **Paged pull** by `(server_updated_at, id)`; the cursor moves only after the last page. Polls every 15 s and on focus (no Realtime) |
| Calculations | `src/lib/calc.ts` | Pure and tested: her local day (IANA zone in settings), totals, gentle notes, week, small wins |
| Security | CSP injected at build time, no `innerHTML`/`eval`, frame check, device wiped on sign-out | Actions pinned to SHAs, Dependabot, `npm ci` |
| Email | Supabase custom SMTP (Resend), templates in `supabase/email-templates/` | Codes typed into the app (`{{ .Token }}`), never links |

## Going live

1. **Database** (Marija, in the SQL editor): run `supabase/migrations/0001_init.sql` once on the Momig project. It creates profiles, settings, food/water/move entries, app_settings and entitlements with RLS, size limits, immutable `created_by`/`created_at` and `delete_my_account()`.
   Then run `supabase/migrations/0002_gentle_exercises.sql` (gentle exercises: routine, level and feeling on move entries; `offer_more` and `exercise_notice_at` on settings) before the app version that uses it goes live.
   Then run `supabase/migrations/0003_bebig_walks.sql` (walks from Bebig: a `source` column on move entries). Until it has run, walks brought in from Bebig wait on the phone and are retried every 5 minutes.
   Then run `supabase/migrations/0004_food_db.sql` (food database: new food sources, `portion` on food entries, `favourite_foods` on settings) before the app version that uses it goes live.
2. **Auth** (Supabase → Authentication):
   - URL configuration: site URL `https://momig.app`, and add `https://momig.app` to the redirect allow list.
   - SMTP: Resend, sender `no-reply@mail.momig.app` (or the verified domain), name "Momig".
   - Templates: paste `supabase/email-templates/reset-password.html` and `confirm-signup.html` (subjects are in each file's first comment).
   - Confirm email: safe to switch on. The app asks for the code from the email (it uses `{{ .Token }}`, so keep that template).
   - Attack Protection: switch on Turnstile only together with a site key in `momig.config.json` (`turnstileSiteKey`), otherwise sign-up fails.
   - Passwords: same rules as Bebig (8+, upper and lower case, digit, symbol; leaked-password check).
3. **GitHub Pages**: Settings → Pages → Source "GitHub Actions", custom domain `momig.app`, Enforce HTTPS. Add a "Protect main" ruleset as in Bebig (PRs required, the "build" check must pass).
4. **DNS at Namecheap**: `A` records for the apex to GitHub Pages (185.199.108.153, .109.153, .110.153, .111.153) and a `CNAME` for `www` → `mv-riba.github.io`.
5. **Walks from Bebig**: in Cloudflare → Turnstile → Bebig's widget, add `momig.app` to its hostnames, so the Bebig security check works on Momig's "Connect Bebig" form. `momig.config.json` → `bebig` holds Bebig's public URL, publishable key and site key.
6. **Android**: the Bubblewrap TWA (package `app.momig`) is set up in `android/`; see [android/README.md](android/README.md) for the upload key, building and `assetlinks.json`.
7. Later: the Play listing and the DPIA.

`momig.config.json` holds the Supabase URL and the public (publishable) key; env vars `MOMIG_SUPABASE_URL` / `MOMIG_SUPABASE_ANON_KEY` override it. Every push to `main` tests, type-checks, builds and deploys.

## Walks from Bebig (one way)

Settings → Movement → Walks from Bebig. She signs in to Bebig there; Momig then reads, with her own Bebig session, the entries of the Bebig "How long" trackers she picks (walk-sounding ones are picked for her), only the ones she logged herself. Each becomes a pram walk with `source = 'bebig'` and the Bebig entry's id as its `move_id`, so it can't be saved twice, and Momig's own sync carries it to her other phones. Nothing is written to Bebig. Details: `src/lib/bebig.ts`.

It needs **Bebig Plus or the Bebig + Momig bundle**, and is free during early access (until 1 Jan 2027, `early_access_until`). Momig Plus alone doesn't include it. Rules: `src/lib/plans.ts`; Plus UI (Bebig's crown and honey): `src/ui/plus.tsx`. The check runs in the app (Momig's server can't see Bebig's plans), like Bebig's own extras. Walks already brought in always stay.

## Food data

- **Built in: USDA FoodData Central** (public domain), for everyday and home-cooked food. `public/foods-usda.json` holds only names, kcal per 100 g and one typical portion. The app loads it on first use, searches it on the phone (nothing is sent while she types), and the service worker keeps it for offline use. To make or refresh it, download the **Survey (FNDDS)** CSV from fdc.nal.usda.gov → Download Datasets (SR Legacy can be added as a second folder), unzip, then run `node --import tsx scripts/usda-foods.mjs <folder> [folder…]`. Without the file, search just shows her own and quick-pick foods.
- **Packaged food: Open Food Facts** (ODbL), searched only when she taps *Search packaged food* (`src/lib/off.ts`). Their search is rate-limited, so never per keystroke.
- **Rough portions** (only when numbers are shown): Small 0.6×, Medium = the typical portion (USDA's, or the product's serving; else 100 g), Large 1.5×. kcal rounded to 5 and labelled as an estimate. With Hide numbers she just picks the food.
- **Favourites** (up to 30, kept in her settings so they reach her other phones) and **Again today?** (what she had yesterday and not yet today, closest to this time of day) log with one tap, with Undo.
- The credit line for both sources is in the food sheet and Settings → Food.

## Not in the MVP yet

AI advisor (and AI calorie estimates from a description, planned for Momig Plus), buying the Bebig + Momig bundle, Momig Plus features and an in-app export (the privacy policy says to email for a copy until then).
