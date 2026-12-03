# Jobnest

A job search workspace for tracking applications, managing documents, preparing for interviews, and getting support from NESTAi.

[Website](https://jobnest.nishpatel.dev) · [Repository](https://github.com/Git-Nish14/Jobnest) · Built by [Nish Patel](https://nishpatel.dev)

## Features

- **Application tracking:** manage your pipeline, import job postings, search application content, and export records.
- **Document management:** organize resumes and cover letters, preview PDF and DOCX files, annotate PDFs, compare versions, and share expiring links.
- **NESTAi:** get resume feedback, interview preparation, email drafts, and conversational support informed by your job search. Review and save drafts to your template library. Includes file attachments, image input, daily token usage, and Pro search index counts and update status.
- **Resume assessment:** compare a resume with a job description using the ATS scanner and review resume audit suggestions.
- **Interview preparation:** manage interviews, download calendar events as `.ics` files, and practice coding, system design, behavioral answers, and mock interviews.
- **Reminders and notifications:** receive live badge updates, manage reminders, and enable browser push alerts for overdue tasks.
- **Networking and compensation:** manage contacts, outreach statuses, persistent message logs with sent dates and reply statuses, referrals, and coffee chats; save equity grants with vesting previews, compare compensation, and export offer comparisons.
- **Referral rewards:** attribute new accounts to invite links and credit both people with one month's Pro price after the invited user makes a qualifying payment.
- **Developer portfolios:** publish selected projects, skills, and GitHub repositories; receive anonymous skill endorsements with duplicate and rate controls.

The interface supports dark mode, responsive layouts, and installation as a progressive web app. Choose English or Spanish in the header or mobile menu; the preference persists across visits and controls shared date and number formatting. Common interface labels are translated; untranslated copy and user content retain their original text. Legal pages remain in English. Open Connected tools in Profile to connect ChatGPT for checking and saving job applications.

## Technology

| Area | Tools |
| --- | --- |
| Application | Next.js App Router, React, TypeScript |
| Interface | Tailwind CSS, Radix UI, React Hook Form, Zod |
| Data and authentication | Supabase PostgreSQL, Auth, Storage, Realtime, pgvector |
| AI | OpenAI for NESTAi chat and embeddings; configurable providers for resume scanning |
| Documents | Mammoth, PDF.js, pdf-parse, React PDF |
| Email and push | AWS SES via Nodemailer, Web Push |
| Billing and monitoring | Stripe, Sentry |
| Testing | Vitest, Playwright, axe, embedded PostgreSQL with PGlite |

## Local development

### Prerequisites

- Node.js **26.13.0** and npm, matching the current dependency requirements.
- A Supabase project with database, authentication, and storage configured.
- AWS SES credentials and a verified sender for account verification and transactional mail.
- An OpenAI API key to use NESTAi chat and semantic retrieval.

The application package requires Node.js `26.x`. CI uses Node.js `26.13.0`, matching local development. Select Node.js 26.x in Vercel, which manages the exact patch version.

### 1. Install dependencies

```bash
git clone https://github.com/Git-Nish14/Jobnest.git
cd Jobnest/web
npm ci
```

Application commands run from `web/`. Use the committed lockfile to reproduce the dependency installation.

### 2. Configure the environment

Create `web/.env.local` with the following settings and replace the placeholder credentials:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key

NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
CSRF_SECRET=replace-with-a-generated-secret
CRON_SECRET=replace-with-a-different-generated-secret

AWS_SES_REGION=us-east-1
AWS_SES_ACCESS_KEY_ID=your-ses-access-key-id
AWS_SES_SECRET_ACCESS_KEY=your-ses-secret-access-key
SES_FROM_EMAIL=me@nishpatel.dev
CONTACT_EMAIL=me@nishpatel.dev

# Required for NESTAi chat and semantic retrieval.
OPENAI_API_KEY=your-openai-api-key
```

All application emails use the shared AWS SES transport. `SES_FROM_EMAIL` defaults to `me@nishpatel.dev` when omitted. Verify the sender in the configured region and grant the credentials `ses:SendEmail` permission for that identity. SES sandbox accounts can send only to verified recipients or the mailbox simulator; request production access to email other users. See [SES identity verification](https://docs.aws.amazon.com/ses/latest/dg/creating-identities.html) and [sandbox restrictions](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html).

The transport also accepts standard `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN` variables, or an IAM role. For temporary SES credentials, set `AWS_SES_SESSION_TOKEN`. Set `AWS_SES_CONFIGURATION_SET` only if that configuration set exists in the same region. Contact submissions and feedback go to the private `CONTACT_EMAIL` inbox; replies to account emails go to the public `SES_FROM_EMAIL` address. Replies to contact and feedback notifications go to the person who submitted them. Add these server-side variables to your hosting environment for production; local env files are ignored by Git.

Generate independent values for `CSRF_SECRET` and `CRON_SECRET` by running this command twice:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep `.env.local` and server credentials out of version control; the Supabase service-role key must remain server-only. Omit optional service keys until you configure those integrations.

Configure these integrations as needed:

| Integration | Configuration |
| --- | --- |
| Additional AI providers | `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `PERPLEXITY_API_KEY`; Groq is also used by conversation-memory extraction |
| Stripe billing | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRO_PRICE_ID`; optionally `STRIPE_PRO_ANNUAL_PRICE_ID` |
| Persistent rate limiting and caching | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` |
| Virus scanning | `CLOUDMERSIVE_API_KEY` for server-side scanning paths |
| GitHub portfolio connection | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`; optionally `GITHUB_STATE_SECRET` |
| Push notifications | `VAPID_EMAIL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` |
| Sentry | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`; deployment/source-map settings as required |

Add these settings to `.env.local` when enabling the corresponding features.

### 3. Initialize Supabase

Apply the SQL files in [supabase/migrations](supabase/migrations) in filename order, starting with `20240101000000_initial_schema.sql`. The migrations define the application tables, access policies, storage setup, and supporting functions.

Apply migration `20240101000057_restrict_privileged_rpcs.sql` before the new features, followed by `20240101000058_contact_message_history.sql`, `20240101000059_weekly_digest_deliveries.sql`, and `20240101000060_growth_attribution_rewards.sql`. These add owned message logs, durable digest delivery claims, pricing attribution, billing customer mappings, and referral reward records. The embedded database tests exercise the new constraints, RLS, function permissions, and deduplication without changing the hosted database.

Include `20240101000055_notification_bell_realtime.sql` for notification publication and replica identity. Configure Supabase Auth site and redirect URLs for the local application, and enable any social sign-in providers you intend to use.

Public skill endorsements require `20240101000056_portfolio_skill_endorsements.sql`. The API exposes aggregate counts only for published portfolios; database access to endorsement identities and write functions is restricted to the service role. Votes are limited per browser and network, with a persistent cap of 20 new endorsements per network in 24 hours. Shared networks can therefore share an endorsement limit. Network addresses and random browser identifiers are stored as keyed hashes; the visitor cookie lasts 180 days.

On Vercel, endorsement network identity uses the platform's `x-vercel-forwarded-for` header. Other production deployments must use a reverse proxy that overwrites `x-real-ip`, prevents direct origin access, and set `ENDORSEMENTS_TRUST_PROXY=1`. Without a trusted network identity, endorsement requests fail closed. Configure a strong, stable `CSRF_SECRET`; rotating it resets endorsement identity matching. Optional Upstash Redis settings also make the short-term request limiter consistent across server instances.

The index panel shows the latest embedding row update, not proof that every source has been reindexed. A refresh is marked due after two hours. Calendar downloads preserve the scheduled instant using UTC and include the recorded timezone, location, and valid meeting link; importing a file into a calendar is a manual action. Interview preparation and feedback notes are excluded.

### 4. Run the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To test a production build locally:

```bash
npm run build
npm run start
```

The build downloads the configured Google Fonts, so font-host access is required during compilation.

## Development commands

Run from `web/`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Check TypeScript types |
| `npm test` | Run unit and mocked flow tests |
| `npm run test:coverage` | Run tests with the configured coverage gate |
| `npm run test:e2e` | Run the general Playwright suite |
| `npm run test:e2e:features` | Run live notification and DOCX browser checks |
| `npm run test:mobile` | Run isolated browser UI regressions |
| `npm run test:mobile:webkit` | Run the selected WebKit browser regressions |

## Testing

### Unit and flow tests

```bash
npm test
npm run test:coverage
```

These tests mock external services. They do not verify deployed credentials, database migrations, or live provider behavior.

The growth database tests additionally execute migrations 046 and 058–060 in an isolated PostgreSQL engine. Referral credit tests cover duplicate claims, lost-response reconciliation against Stripe's credit ledger, and failures that must cause webhook retries. Stripe itself remains mocked in these tests.

### General browser tests

```bash
npx playwright install chromium
npm run test:e2e
```

The general [Playwright configuration](web/playwright.config.ts) starts a local development server by default. Set `PLAYWRIGHT_BASE_URL` in the runner's environment to target a running deployment. Supply `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD` through the shell or CI environment for authenticated suites; many skip when credentials are absent. The general configuration does not load `.env.local` into the test runner.

Use dedicated accounts and a test Supabase project for browser suites that create or delete records.

### Authenticated feature checks

Configure the Supabase URL, anon key, and service-role key in `web/.env.local`, apply migration 055, then run:

```bash
node scripts/prepare-feature-e2e.mjs
npm run test:e2e:features
```

The setup script creates a confirmed account and stores its credentials in ignored `.env.local`; later runs reuse them. An existing dedicated account can also be configured with `E2E_TEST_EMAIL` and `E2E_TEST_PASSWORD`.

This suite loads `.env.local`, authenticates through Supabase session cookies without sending login emails, and runs on desktop Chrome and Pixel 5 emulation. It checks notification delivery over WebSocket, badge changes without reload, read-state reconciliation, a real DOCX upload and formatted preview, ownership rejection, and preview close/reopen behavior. It also creates and completes an overdue reminder in one tab while checking the other tab's bell, and creates a NESTAi session, sends a message, selects a follow-up, verifies persistence, and downloads a real PDF. The chat test stubs only the paid AI response. Tests attempt to remove their own rows and uploaded files in cleanup; the account is retained.

The default target is `http://localhost:3000`; set `E2E_PORT` to start the local test server on another port. Set `E2E_BASE_URL` to use a staging deployment connected to the same Supabase project. This variable is separate from `PLAYWRIGHT_BASE_URL`. Missing feature-test credentials produce an error rather than a skipped test. Service workers are blocked in this suite so the AI response stub remains reliable.

On Windows, the feature and isolated mobile configurations use installed Chrome when available. Otherwise, install Chromium. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to select a different executable for those configurations.

### Isolated UI regressions

```bash
npm run test:mobile
npm run test:mobile -- notification-docx.spec.ts
```

These tests render application components with mocked routing, API responses, and Supabase behavior. They cover mobile gestures, forms, dialogs, stale notification responses, DOCX error recovery, iframe restrictions, and all five index/template/endorsement/calendar/equity UI workflows without writing to a live database. Run `npm run test:mobile -- roadmap.spec.ts` for the new workflows at mobile and desktop widths.

The authenticated feature suite also checks template persistence, equity creation and editing without overwriting existing salary fields, and real calendar downloads using temporary records. Endorsement SQL regression checks are in [supabase/tests/portfolio_skill_endorsements.sql](supabase/tests/portfolio_skill_endorsements.sql); run that transactional script against a disposable database after migration 056. It verifies duplicate protection, publication and ownership checks, persistent daily limits, deletion cleanup, and restricted role access.

Run `npm run test:mobile -- skeletons.spec.ts` to check page loaders; use `npm run test:mobile:webkit` for WebKit. After building, `npx playwright test --config tests/mobile-browser/playwright.production-css.config.ts` checks the emitted CSS.

### Accessibility review

The December 3, 2026 review covers keyboard navigation, dialog focus, text contrast, chart alternatives, and tooltip announcements in the tested workflows. Run `npm run test:mobile -- remaining-work.spec.ts` for the new regression checks.

| Area | Review and regression coverage |
| --- | --- |
| Keyboard and focus | Chart bars are buttons; chat actions and message history use modal dialogs with trapped focus, Escape dismissal, and focus restoration. |
| Contrast | axe checks pricing, message history, application forms, password recovery, and dashboard charts in light and dark themes. Pricing badges, form helper text, and chart benchmarks use stronger contrast. |
| Chart alternatives | Velocity and monthly charts include data tables. Other chart values remain available as text; weekday counts are always visible. |
| Tooltips | Velocity values appear on hover and keyboard focus, have accessible descriptions, remain hoverable, and dismiss with Escape. |
| Responsive access | Existing navigation and interaction checks exercise narrow screens, safe areas, zoomed layouts, and both themes. |

These checks use WCAG 2.1 A/AA axe rules and browser keyboard assertions. They record the tested scope; they do not establish conformance for every route or replace a full assistive-technology review.

### Pricing measurement and referral credits

Pricing uses a signed, first-party assignment cookie after **Accept all** consent. Essential-only visitors see the control CTA without experiment measurement. `pricing_experiment_events` records deduplicated impressions, checkout starts, and the first paid conversion for each attributed subscription; its variant and event columns support aggregate comparisons. Client-supplied variant values cannot override the signed checkout attribution.

Referral links persist first-touch attribution for 30 days. New email signups are attributed by a database trigger; the OAuth callback handles newly created OAuth accounts. Self-referrals and duplicate signup attribution are rejected by the database. A successful, nonzero Pro invoice prepares one credit for each person, using the configured monthly Pro price and currency. Credits apply to future Stripe invoices, including annual plans. Free trial invoices do not qualify. Durable reward rows, processing claims, Stripe idempotency keys, and credit-ledger reconciliation protect retries, including retries after Stripe's idempotency-key retention period.

## Repository layout

```text
web/
  app/          Pages, layouts, and API routes
  components/   UI and feature components
  lib/          Integrations, utilities, and security helpers
  services/     Data access
  tests/        Unit, flow, E2E, and isolated browser tests
  public/       Static assets, manifest, and service worker
  proxy.ts      Authentication, redirects, and security headers
supabase/
  migrations/   Database schema and access-policy changes
```

## Deployment

For Vercel, import the repository, select `web` as the root directory, use Node.js 26, and configure production environment variables. Apply the database migrations to the connected Supabase project and configure production Auth redirect URLs.

For billing, configure Stripe's webhook endpoint at `/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, and `invoice.payment_succeeded`. Keep `STRIPE_PRO_PRICE_ID` set to the monthly Pro price; referral credits use its amount and currency. Apply migrations 058–060 before deploying the new handlers, and verify the reward flow with Stripe test-mode payments before enabling it for live customers. Configure GitHub OAuth separately if portfolio repository synchronization is enabled.

Scheduled jobs are defined in [web/vercel.json](web/vercel.json) and authenticate with `CRON_SECRET`. Every expression is compatible with Vercel Hobby's once-per-day frequency limit. The weekly digest targets **Monday at 10:00 AM America/New_York**, automatically following EST/EDT. Two separate once-weekly jobs run at 14:00 and 15:00 UTC; their shared handler sends only during New York's 10 AM hour. Hobby may invoke a job anywhere within its scheduled hour, so expect delivery between **10:00 and 10:59 AM Eastern** rather than an exact minute. See [Vercel's cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing).

The recap covers the **complete previous Monday-Sunday week** in each user's saved IANA timezone (UTC if missing). Application dates use inclusive Monday and exclusive next-Monday boundaries; interview timestamps use corresponding local-midnight UTC boundaries, including DST. The email displays the reporting dates, applications and noncancelled interviews from that week, current active pipeline and overdue reminders, and upcoming interviews for the next seven days. Counts come from Supabase's `count` field, not `data`; failed queries or missing counts stop that user's email instead of presenting fabricated zeros.

The delivery table allows one email attempt per user and completed reporting week, including concurrent runs. Data is loaded successfully before claiming the email attempt. Failed or interrupted provider sends retain their claim because the provider cannot prove whether an uncertain request delivered a message; they are not automatically resent that week. Tests cover year boundaries, both DST transitions, fractional offsets, every runtime IANA timezone, and Hobby scheduling jitter.

The [CI workflow](.github/workflows/ci.yml) runs type, lint, unit, coverage, isolated browser/accessibility, and build checks on Node.js 26. The build requires all of those gates. Its general E2E job runs only when the repository variable `PLAYWRIGHT_BASE_URL` is set; the authenticated feature suite is a separate command requiring dedicated credentials. The secret-scan workflow also runs its policy tests and TruffleHog.

## Security and contributions

Data access uses Supabase row-level security, authenticated API handlers, and ownership checks. DOCX previews use a restricted iframe. Rate limiting, origin checks, and file validation are implemented in the relevant API paths; optional integrations require their own configuration.

Report vulnerabilities privately through the repository's GitHub security reporting tools. For substantial product changes, open an issue to discuss scope before implementation.

Before opening a pull request, run `npm test`, `npm run lint`, and `npm run typecheck` from `web/`. Include validation appropriate to the change and describe its user-visible behavior.
