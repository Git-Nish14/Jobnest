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


The [CI workflow](.github/workflows/ci.yml) runs type, lint, unit, coverage, and build checks on Node.js 26. Playwright E2E runs when the repository variable `PLAYWRIGHT_BASE_URL` is set. The secret-scan workflow runs its policy tests and TruffleHog. PRs targeting `main` and direct pushes to `main` or `dev` run the configured checks. On a PR merge to `main`, jobs that passed before the merge are reused when GitHub can verify the tested changes match the merged commit. The remaining jobs run on `main`.

## Security and contributions

Data access uses Supabase row-level security, authenticated API handlers, and ownership checks. DOCX previews use a restricted iframe. Rate limiting, origin checks, and file validation are implemented in the relevant API paths; optional integrations require their own configuration.

Report vulnerabilities privately through the repository's GitHub security reporting tools. For substantial product changes, open an issue to discuss scope before implementation.

Before opening a pull request, run `npm test`, `npm run lint`, and `npm run typecheck` from `web/`. Include validation appropriate to the change and describe its user-visible behavior.
