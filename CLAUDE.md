# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working principles

These apply to every task in this repository. The specific rules further down
(Git Push Rules, Testing, Deployment, Common Gotchas, etc.) are concrete
applications of these principles — when a specific rule speaks to a domain, it
wins there, but the principles below govern anything not explicitly covered.

### Verify, don't assume
- Check the CURRENT state before advising or acting. Read the actual file,
  run the actual command, check the actual version — never rely on memory
  of how something "usually" works.
- Before quoting prices, availability, versions, or API/config syntax,
  verify from a live source. Training knowledge goes stale silently.
- When something fails, test the layers separately (e.g. curl the endpoint
  before blaming the frontend) rather than guessing at a cause.
- If a fix doesn't work twice, stop and gather evidence instead of trying
  a third variation.

### Before adding anything to disk
- State the expected download size AND installed footprint before any
  install, dependency, image, or build step. The user is frequently short
  on disk space.
- Prefer solutions that add nothing over solutions that add gigabytes.

### Command hygiene
- Give an estimated runtime for every command so the user knows whether to
  wait or investigate.
- One command at a time when the output matters; wait for the result.
- Never leave placeholder values (PASSWORD_HERE, YOUR_X) in commands the
  user will run verbatim — either ask for the real value first or make the
  placeholder impossible to miss.

### Honesty
- Say when something is uncertain, unverified, or a guess.
- Correct earlier statements explicitly when new evidence contradicts them.

### Decision-space, not false binaries
- When proposing options, first state the user's actual underlying goal in one line,
  then enumerate the FULL option space — including hybrids and the cheapest/simplest
  path that achieves the goal — not just the two obvious choices.
- Before defaulting to "build new" vs "modify existing", check for an in-place or
  reuse option that achieves the same clean result (e.g. rebuild/reset/wipe rather
  than reprovision). Reusing existing resources is often the overlooked best path.
- If you catch yourself presenting exactly two options, pause and ask whether a
  third — cheaper, simpler, or hybrid — serves the goal better.

### Cost transparency and defer-by-default
- Before recommending any purchase, upgrade, or paid resource, proactively state
  its price, annual total, and whether it's reversible or deferrable. Don't make
  the user ask.
- Always include the "use what already exists / buy nothing yet / defer" option,
  and say explicitly when that option stops being sufficient (the trigger to buy).
- Default to the cheapest path that serves the CURRENT need, not the eventual
  planned-for one. Provisioning a resource "because the plan mentions it" is the
  wrong instinct if today's need is already met.
- Check existing project docs/plans for what was already scoped and costed before
  answering cost questions from memory.

## Git Push Rules

- **IMPORTANT: Always ask user for confirmation before pushing to GitHub** - Never push automatically
- **Default**: Push only to `main` branch
- **Backup branches**: When user requests push to "backup" without specifying which one, always push to the **most recent** backup branch (check dates in branch names using `git branch -r | grep -i backup`)
- **Original backup**: `Stable-bakcup-official_V1_13-01026` - This is the original stable backup. NEVER push to this unless user explicitly names it
- Never push to backup branch automatically

## Development Commands

```bash
# Install dependencies
npm install

# Development server (http://localhost:3000)
npm run dev

# Production build
npm run build
npm start

# Linting
npm run lint
```

## Έλεγχος ολοκληρωμένης πληρωμής

Μετά από κάθε «Πληρώθηκε» (και σε κάθε αμφιβολία), ένα κλικ δεν σημαίνει ότι
έγιναν και τα έξι βήματα:

```bash
node --env-file=.env.local scripts/verify-payment.js <email>
```

Ελέγχει ΜΟΝΟ διαβάζοντας: Μητρώο (ΑΜ) · Μέλος · Προφίλ ορατό · Συνδρομή έτους ·
Απόδειξη · Email απόδειξης · ΕΣΟΔΑ+Drive · Αίτηση κλειστή. Exit code 0 μόνο αν
ολοκληρώθηκαν όλα — άρα μπαίνει και σε έλεγχο.

**Γιατί υπάρχει:** 7/10/2026, το «Πληρώθηκε» είχε `maxDuration = 60` ενώ οι δύο
κλήσεις σε Apps Script είναι μετρημένες στα 43,8s και 57,7s. Το Μητρώο
προήχθη, η συνάρτηση σκοτώθηκε, και τίποτα άλλο δεν έγινε — χωρίς καμία
ένδειξη στην οθόνη, γιατί η απάντηση δεν γύρισε ποτέ.

## Environment Configuration

Required `.env.local` variables:
- `NEXT_PUBLIC_STRAPI_URL` - Strapi API endpoint (production or localhost:1337)
- `NEXT_PUBLIC_STRAPI_API_TOKEN` - Strapi API token for authenticated requests
- `JWT_SECRET` - Secret for JWT token generation/verification
- `RESEND_API_KEY` - For sending magic link emails

## Architecture Overview

### Tech Stack
- **Framework**: Next.js 15 (App Router) with TypeScript
- **Styling**: Tailwind CSS with custom coral/charcoal theme
- **CMS**: Strapi v5 Cloud (headless CMS)
- **Auth**: Custom JWT-based auth with magic links and password login
- **Email**: Resend for transactional emails
- **Translation**: Google Translate widget integration (primary language: Greek)

### Project Structure

```
app/
├── api/                 # API routes
│   ├── auth/           # Authentication endpoints (login, magic-link, session, logout)
│   ├── subscribe/      # Newsletter subscription
│   └── members/update/ # Member profile updates
├── activities/         # Activities listing and detail pages ([slug])
├── members/            # Member profiles ([name]) and projects ([name]/[project])
├── open-calls/         # Open calls listing
├── profile/            # Authenticated member profile editing
└── [various pages]     # Static pages (about, privacy, terms, transparency, etc.)

components/
├── Navigation.tsx         # Main nav with mobile menu, language switcher, theme toggle, auth state
├── Footer.tsx            # Site footer
├── LoadingIndicator.tsx  # Loading state with animated progress bar
├── AuthProvider.tsx      # Auth context (session, login, logout)
├── ThemeProvider.tsx     # Dark mode context
└── profile/              # Editable profile components (EditableField, EditableImage, etc.)

lib/
├── strapi.ts           # Centralized Strapi API functions
├── auth.ts             # JWT, bcrypt, password validation, magic link tokens
├── types.ts            # TypeScript types for Strapi responses
└── rateLimiter.ts      # Rate limiting for auth endpoints

scripts/
└── [various .js files] # Node scripts for Strapi data management (see below)
```

### Key Architectural Patterns

**Strapi v5 Data Structure**
- Strapi v5 removed the `attributes` wrapper - data is now directly on the object
- Media fields require explicit population: `?populate=Visuals` or `?populate=*`
- Pagination defaults to 25 items. **The page cap is OURS, not Strapi's** — it lives in
  `StrapiDBforCforC/config/api.ts` (`rest.maxLimit`) and was **raised 100 → 1000 on
  9/12/2026**, after a year of code writing `pagination[limit]=1000` believing it was
  fighting a platform limit. Changing it needs a push to the Strapi repo **and** a
  Strapi Cloud redeploy
- **A bigger cap is not «give me everything».** Every query still receives only the
  number *it itself* asks for: `limit=200` against a 250-row collection truncates just
  as silently as before, with no error. For a full dataset use `strapiAll()` from
  `lib/strapiPaged.ts` (server) or loop `pagination[page]` until
  `meta.pagination.pageCount` (client)
- All Strapi API calls are centralized in `lib/strapi.ts`

**Authentication Flow**
- Two auth methods: password login and magic link (passwordless)
- JWT tokens stored in httpOnly cookies via API routes
- Session tokens valid for 30 days, magic link tokens for 6 hours
- Magic link tokens hashed with SHA256 before storage in Strapi
- Auth state managed via `AuthProvider` context
- Password requirements: 8+ chars, uppercase, lowercase, number

**Data Fetching**
- Pages use server components for initial data fetch from Strapi
- `lib/strapi.ts` provides typed functions: `getActivities()`, `getOpenCalls()`, etc.
- Loading states use custom `LoadingIndicator` component with progress bar

**Styling Conventions**
- Primary colors: `coral` (#FF8B6A), `charcoal` (#2D2D2D)
- Dark mode via `class` strategy with ThemeProvider context
- Responsive design: mobile-first with Tailwind breakpoints
- Custom animations: `flyIn`/`flyOut` for modals (defined in tailwind.config.js)

**Internationalization**
- Default language: Greek (el)
- Google Translate widget auto-translates to 20+ languages
- Priority languages shown first: English, German, Spanish, Portuguese
- Use `notranslate` class to prevent translation of specific elements

**Member Detail Pages**
- Hero displays member name in Greek ALL CAPS (locale-aware uppercasing)
- Below hero shows name as stored in Strapi (title case with punctuation)
- Helper function: `getHeroName()` in member detail pages

## Node Scripts for Strapi Management

All scripts in `scripts/` require `.env.local` with `STRAPI_URL` and `STRAPI_API_TOKEN`.

Run from project root: `node scripts/<script-name>.js`

**Member Data Management:**
- `fix-member-images.js` - Download external image URLs and upload to Strapi
- `fix-member-images-from-csv.js` - Set member images from CSV file
- `fix-member-names-case.js` - Convert Greek names from ALL CAPS to title case
- `populate-member-slugs.js` - Generate URL slugs for members
- `export-members.js` - Export member data to CSV

**Email & Onboarding:**
- `onboard-beta-testers.js` - Send magic link emails to beta testers from CSV
- `resend-magic-link.js` - Resend magic link to specific member
- `send-email-to-db-members.js` - Bulk email to members in database

**Content Import:**
- `import-activities-from-old-site.js` - Scrape and import activities from old site
- `import-open-calls-from-old-site.js` - Scrape and import open calls from old site
- `import-activities-test.js` / `import-open-calls-test.js` - Test imports without writing to DB

## Image Handling

Images served from Strapi Cloud CDN:
- Domain: `helpful-wealth-0a46a9eabb.media.strapiapp.com`
  (the old `faithful-crystal-a2269c9fd9` project is gone — it answers 503.
  Verified 30/9/26: all 377 stored member image URLs are on the new host,
  zero on the old one.)
- Next.js Image component configured for Strapi domains in `next.config.js`
- Multiple formats available: thumbnail, small, medium, large (check `formats` object)

## Strapi Cloud Cold Starts

Strapi Cloud free tier sleeps after 10-15 minutes of inactivity.

**Solution**: Use UptimeRobot (free) to ping the instance every 5 minutes:
- Monitor URL: `https://helpful-wealth-0a46a9eabb.strapiapp.com/_health`
- Interval: 5 minutes
- Prevents 10-30 second cold start delays

Δύο παγίδες, και οι δύο επαληθευμένες στις 30/9/26 με curl:
- **Ο παλιός host απαντά 503.** Αν το UptimeRobot δείχνει ακόμη στο
  `faithful-crystal-a2269c9fd9`, ΔΕΝ κρατά τίποτα ζεστό — και οι κρύες
  εκκινήσεις που περιγράφει αυτή η ενότητα συμβαίνουν κανονικά.
- **ΟΧΙ `/api/activities`.** Χωρίς διακριτικό απαντά **403**, οπότε το
  UptimeRobot θα το έβλεπε ως DOWN. Το `/_health` απαντά **204** χωρίς
  καμία άδεια — αυτό είναι το σωστό σημείο ελέγχου.

## Code Style & Development Preferences

### Async Patterns
- Use direct `await` in Server Components (App Router default)
- Use `async/await` in Client Components and API routes
- Avoid `.then()` chains - prefer async/await for readability
- Handle errors with try/catch blocks in API routes

### Naming Conventions
- Components: PascalCase (`MemberProfile.tsx`)
- Utilities: camelCase (`getHeroName()`)
- Constants: UPPER_SNAKE_CASE (`JWT_SECRET`)
- CSS classes: kebab-case for custom classes, Tailwind utilities as-is
- API routes: kebab-case folders (`/api/auth/verify-magic-link`)

### TypeScript Standards
- Always define types for Strapi responses (see `lib/types.ts`)
- Prefer interfaces over types for object shapes
- Use `?` for optional props, avoid `| undefined` unless necessary
- Export types that are shared across files

### Testing
- **Ask before writing tests** - not all features need tests immediately
- After implementing new features, check if relevant tests exist (`__tests__/` directory) and **suggest running them** to the user — let them decide whether to run
- When tests are needed, focus on:
  - Authentication flows
  - Data mutations (profile updates, subscriptions)
  - Strapi API integration functions
- Use existing patterns from test files if present

### Git Workflow
- **Commit frequently** with descriptive messages
- Commit message format: Imperative mood ("Add feature" not "Added feature")
- Include context in commits (e.g., "Fix dark mode backgrounds for activity detail page")
- Use voice announcement after each task completion: `say -v "Samantha" "[completion message]"`
- Always ask before pushing to remote
- **After a push is confirmed and completed**, ask the user whether to run the test suite (`npm test` and/or `npm run test:e2e`) to check for regressions

### Project-Specific Rules

**Security:**
- Never expose JWT_SECRET or STRAPI_API_TOKEN in client-side code
- Always use httpOnly cookies for auth tokens
- Validate and sanitize user input in API routes
- Rate limit authentication endpoints (already implemented in `lib/rateLimiter.ts`)

**Performance:**
- Use Next.js Image component for all images
- Lazy load components below the fold when practical
- Never write a bare `pagination[limit]=N` for «all the X». Since 9/12/2026 the cap is
  1000, so the query gets min(N, 1000, collection size) — and when the collection
  overtakes N it truncates in silence, exactly as at 100. Use `strapiAll()`
  (`lib/strapiPaged.ts`) for anything that can grow. A bare limit is only for a
  deliberately small slice — a top-12 list, a 1-row existence check — and the comment
  must say which
- Minimize client-side JavaScript by preferring Server Components

**Internationalization:**
- All user-facing text should be translatable (avoid `notranslate` unless necessary)
- Greek text operations must use `'el'` locale (`.toLocaleUpperCase('el')`)
- Test features with Google Translate active to ensure layout doesn't break

**UI/UX Preferences:**
- When text is truncated or overflows, always show `…` (ellipsis) — never cut text abruptly. Use CSS `line-clamp` for fixed-line truncation, or a fade-out gradient overlay for overflow containers
- **Accessibility contrast:** For every visual change involving text, labels, hints, or UI elements, ask the user whether to use maximum contrast (e.g. `text-charcoal dark:text-white`) or softer/muted contrast — do not assume

**Component Patterns:**
- Keep Server Components as default (App Router best practice)
- Only use `'use client'` when needed (useState, useEffect, event handlers, context)
- Extract reusable logic to `lib/` utilities
- Context providers go in `components/` (AuthProvider, ThemeProvider)

**Deployment (Vercel):**
- When changing, adding, or removing environment variables locally (`.env.local`), always include the corresponding changes needed in Vercel project settings (Settings → Environment Variables) as part of the implementation steps
- Don't treat deployment config as a "post-deploy reminder" — treat it as a required step in the task
- When guiding the user through Vercel dashboard changes, always verify they're on the correct page (Project-level vs Team-level settings). If the user shares a screenshot, check the page context before confirming it's correct.

## Common Gotchas

1. **Strapi v5 Breaking Changes**: No `attributes` wrapper, explicit media population required. **API uses `documentId` (not numeric `id`) for single-entry operations** (GET/PUT/DELETE). When writing scripts, first fetch all entries to build an `id → documentId` map, then use `documentId` in API paths (e.g. `/api/open-calls/${documentId}`)
1b. **Εξαίρεση: η συλλογή `members` θέλει ΑΡΙΘΜΗΤΙΚΟ `id` στο PUT.**
   Έχει δικό της controller με `entityService.update(..., ctx.params.id)`.
   Με `documentId` απαντά γενικό **500** που μοιάζει με πεσμένο Strapi.
   Πριν γράψεις script που ενημερώνει μέλη, διάβασε το `patterns.md` της
   μνήμης του έργου — ο κανόνας ήταν ήδη εκεί από τον Αύγουστο 2026 και
   τα 97 μέλη απέτυχαν επειδή δεν τον κοίταξα (6/12/2026).
2. **Greek Text Handling**: Use Greek locale for uppercasing/lowercasing (`toLocaleUpperCase('el')`)
3. **Auth Cookie Domain**: Cookies must match deployment domain (localhost vs production)
4. **Google Translate**: Don't wrap entire page in `notranslate` - be selective
5. **Dark Mode**: Use `dark:` prefix for all color utilities, backgrounds, and borders
6. **Rate Limiting**: Auth endpoints use in-memory rate limiter (resets on server restart)
7. **Strapi New Collection Types**: When adding a new collection type to `StrapiDBforCforC/`, you must ALSO register it in `types/generated/contentTypes.d.ts` — add the interface definition AND add the entry to the `ContentType` map at the bottom of the file. Without this, the controller/router/service files will fail with TS2345 ("not assignable to parameter of type 'ContentType'")
8. **Strapi Cloud Manual Setup**: After pushing new collection types or schema changes to the Strapi repo, always provide the user with a checklist of manual steps needed in the Strapi Cloud dashboard. This includes: creating the collection type if it doesn't auto-deploy, setting API permissions (Settings → Users & Permissions → Roles → Public → enable find/findOne for the new collection), and configuring any relation fields. Code changes alone are not enough — the cloud DB needs manual configuration too.
9. **Το όριο που ζήτησες δεν είναι το όριο που πήρες — και η συλλογή ΜΕΓΑΛΩΝΕΙ.**
   Πριν γράψεις ερώτημα που διαβάζει «όλα» τα Χ, απάντησε δύο πράγματα: (α) πόσα Χ
   υπάρχουν ΣΗΜΕΡΑ — μέτρησέ τα με `pagination[pageSize]=1` και διάβασε το
   `meta.pagination.total`, μην τα υποθέσεις — και (β) τι γίνεται στο 101ο. Αν η
   απάντηση στο (β) είναι «δεν ξέρω», το ερώτημα είναι λάθος.
   Το Strapi κόβει ΣΙΩΠΗΛΑ στο `rest.maxLimit` του `StrapiDBforCforC/config/api.ts`
   — **1000 από τις 9/12/2026, 100 πριν από αυτό** — ή στον αριθμό που ζήτησες, όποιο
   είναι μικρότερο. Κανένα σφάλμα, κανένα μήνυμα. Η αποτυχία γράφεται ΙΔΙΑ με το
   κανονικό αποτέλεσμα — «δεν βρέθηκε» αντί «δεν κοίταξα». Το ανέβασμα του ορίου
   ΜΕΤΑΚΙΝΗΣΕ τον γκρεμό, δεν τον κατάργησε.
   Ερώτημα που φιλτράρει σε φυσικά μικρό υποσύνολο (ένας μήνας, μία αίτηση, ένα
   email) είναι ασφαλές· γράψε στο σχόλιο ΓΙΑΤΙ είναι.
   Μετρημένο 8/12/2026, τρία σημεία έπασχαν μαζί: η αναζήτηση μέλους του OC και ο
   κατάλογος των ομάδων εργασίας ζητούσαν `limit=1000` και έβλεπαν 100 από 120
   μέλη — είκοσι μέλη ΑΟΡΑΤΑ· η επικόλληση τράπεζας ζητούσε `pageSize=100` για
   τον έλεγχο διπλότυπων με 93 αποδείξεις, άρα στην 101η θα πρότεινε ΔΕΥΤΕΡΗ
   απόδειξη για κατάθεση που είχε ήδη τη δική της. Και οι τρεις γραμμές
   γράφτηκαν ακολουθώντας οδηγία ΜΕΣΑ σε αυτό το αρχείο.

@/Users/yoryosstyl/soul/projects/cforc-website.md

## Workflow checklist

Before/during/after EVERY change, work through `docs/AI-Workflow-Checklist.md`.
It turns the principles above into steps with a command attached to each, so
they fail loudly instead of being agreed with and skipped. The short version:
plan before coding · the code is the small part, sweep the siblings · execute
and validate in one loop · produce evidence, not output · keep the change
reviewable by construction.

@docs/AI-Workflow-Checklist.md

## Architecture Lessons (post-mortems)

1. **Never chain synchronous webhooks A→B→A** (Vercel → Apps Script → back
   into Vercel). The OC «Πληρώθηκε» button (Aug 2026) reused the Sheet's
   payment handler "for DRY", which called back into the site for member
   creation + emails — a nested Google-in-the-middle round trip that
   returned mangled responses ("unknown error") after the work had already
   succeeded, and could exceed Vercel's function timeout. The trap: reuse
   was achieved via a NETWORK hop instead of a code import. Correct
   pattern: extract the shared logic into a lib (`lib/paymentCompletion.ts`)
   and call it locally from every entry point; remote systems should do
   only their own side (the Sheet promotes rows and returns the ΑΜ) and
   never act as middlemen for work the caller can do itself.
2. **Vercel functions default to a 10s limit** — any route that generates
   PDFs or sends multiple emails needs `export const maxDuration = 60`.
3. **Await every transactional side effect** (emails, webhooks) before
   returning a response — un-awaited fetches die when the lambda freezes
   (see the departure-email incident, patterns.md in project memory).
