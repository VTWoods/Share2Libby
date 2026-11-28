# AGENTS.md

Instructions and project context for AI coding agents working on **Share2Libby**.

## Project Overview

**Share2Libby** is a public open-source Progressive Web App (PWA) for sharing book links from reading apps (**The StoryGraph** and **Goodreads**) and opening them directly in **Libby**, designed for self-hosted Docker deployment behind Caddy.

- **Repository:** `VTWoods/Share2Libby` (default branch: `main`)
- **License:** MIT
- **Status:** Bootstrapped PWA with Android Web Share Target (`/share`), extensible source provider registry (`StoryGraph`, `Goodreads`), SSRF-safe server-side metadata lookup, optional OverDrive Thunder title matching, configurable Libby library slug, and Docker/Caddy self-hosting examples.

## Keeping `AGENTS.md` Up to Date (Required)

Agents working in this repository **must** keep this file accurate and current as part of any change whenever features, repository structure, dependencies, commands, environment variables, or architecture conventions change.

## Features Implemented

1. **Web Share Target & PWA Shell (`src/app/manifest.ts`, `public/sw.js`, `src/app/share/page.tsx`):** Registers `/share` as a `GET` Web Share Target (`share_title`, `share_text`, `share_url`), caches the static shell without caching `/api/*` or `/share`, and includes an in-app `PwaInstallButton` (`beforeinstallprompt` + iOS/Android install instructions).
2. **Extensible Book Source Registry (`src/lib/sources/`):**
   - `url-extractor.ts` extracts the first valid `http(s)` URL from `share_url`, `share_text`, or pasted text (handling Android apps that embed URLs inside `share_text`).
   - `html-utils.ts` provides shared HTML entity decoding, meta/OpenGraph extraction, JSON-LD `Book` parsing, and ISBN/page/year extraction.
   - `storygraph.ts` validates StoryGraph book URLs (`app.thestorygraph.com/books/<id>` and `thestorygraph.com/books/<id>`), rejects non-book pages cleanly, fetches and parses OpenGraph/JSON-LD/HTML metadata, and falls back to parsing `shareTitle`/`shareText` if StoryGraph blocks or fails to respond.
   - `goodreads.ts` validates Goodreads book URLs (`goodreads.com/book/show/<id>`, `m.goodreads.com/book/show/<id>`, `goodreads.com/book/isbn/<isbn>`), rejects non-book pages cleanly, parses JSON-LD/OpenGraph/HTML metadata (stripping Goodreads review boilerplate), and falls back to parsing mobile share text on fetch failures.
   - `registry.ts` validates links against registered providers and returns structured errors (`MISSING_URL`, `INVALID_URL`, `UNSUPPORTED_SOURCE`, `UNSUPPORTED_PAGE`, `FETCH_FAILED`, `PARSE_FAILED`) along with the list of supported sources.
3. **Libby Link Builder & Direct Title Lookup (`src/lib/libby.ts`):** Normalizes a user's optional Libby library slug (or pasted `libbyapp.com/library/...` URL), generates standard and Deep Search Libby URLs, and performs a best-effort non-blocking OverDrive Thunder API lookup to offer direct `share.libbyapp.com/title/{id}` links.
4. **Mobile-First UI (`src/components/share2libby-app.tsx`, `src/components/book-result-card.tsx`):** Shows parsed book details, query refinement presets (Title + Author, Title only, ISBN, custom input), one-tap **Open in Libby**, Deep Search, copy-to-clipboard, local library slug settings, and local recent lookup history (`localStorage`).

## Repository Structure

```text
.
├── AGENTS.md                        # Agent instructions and living project reference
├── Dockerfile                       # Multi-stage production container (Next.js standalone)
├── LICENSE                          # MIT License
├── README.md                        # Project overview and quick start
├── .dockerignore                    # Docker build exclusions
├── .env.example                     # Sanitized environment template
├── .gitignore                       # Ignored build, editor, and secret files
├── eslint.config.mjs                # ESLint flat config (next/core-web-vitals + typescript)
├── examples/                        # Sanitized deployment examples (no personal info)
│   ├── README.md                    # Docker + Caddy self-hosting guide
│   ├── caddy/Caddyfile              # Caddy v2 reverse proxy config with automatic HTTPS
│   └── docker/
│       ├── .env.example             # Container environment template
│       └── docker-compose.yml       # Docker Compose service
├── next.config.ts                   # Next.js config (standalone output, htmlLimitedBots, /sw.js headers)
├── package.json                     # Dependencies and npm scripts
├── postcss.config.mjs               # Tailwind CSS v4 PostCSS config
├── public/
│   ├── icons/                       # PWA icons (SVG, 180/192/512/maskable-512 PNG)
│   └── sw.js                        # PWA service worker (caches shell, bypasses /api/* and /share)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── health/route.ts      # GET /api/health
│   │   │   └── lookup/route.ts      # POST /api/lookup (validates & looks up shared book links)
│   │   ├── share/page.tsx           # Web Share Target route (/share?share_title=...&share_text=...&share_url=...)
│   │   ├── globals.css              # Tailwind v4 global styles (dark mode default, no pull-to-refresh)
│   │   ├── layout.tsx               # Mobile-first root layout, PWA metadata, SW registration
│   │   ├── manifest.ts              # Next.js Web App Manifest route (with share_target)
│   │   └── page.tsx                 # Home page entry
│   ├── components/
│   │   ├── book-result-card.tsx     # Parsed book details card, query controls & Open in Libby CTA
│   │   ├── pwa-install-button.tsx   # Top-bar Install PWA button (beforeinstallprompt + mobile guide)
│   │   ├── pwa-register.tsx         # Client-side service worker registration
│   │   └── share2libby-app.tsx      # Main mobile-first PWA shell, library settings & recent lookups
│   ├── lib/
│   │   ├── fetcher.ts               # SSRF-safe server-side HTTP fetcher (blocks private/loopback IPs)
│   │   ├── libby.ts                 # Libby URL builders, slug normalizer & OverDrive Thunder lookup
│   │   ├── libby.test.ts            # Unit tests for Libby helpers and SSRF hostname checks
│   │   ├── storage.ts               # Browser localStorage helpers (library slug & recent lookups)
│   │   └── sources/
│   │       ├── goodreads.ts         # Goodreads URL validator, JSON-LD/OG/HTML parser & fallback
│   │       ├── goodreads.test.ts    # Unit tests for Goodreads parser
│   │       ├── html-utils.ts        # Shared HTML entity, meta, JSON-LD & ISBN/page/year helpers
│   │       ├── registry.ts          # Source provider registry & lookupSharedBook entrypoint
│   │       ├── registry.test.ts     # Unit tests for source validation & lookup orchestration
│   │       ├── storygraph.ts        # StoryGraph URL validator, HTML/OG/JSON-LD parser & fallback
│   │       ├── storygraph.test.ts   # Unit tests for StoryGraph parser
│   │       ├── types.ts             # BookSourceProvider interface & SourceValidationError
│   │       ├── url-extractor.ts     # Extracts URLs from share_url / share_text / raw text
│   │       └── url-extractor.test.ts# Unit tests for URL extraction
│   └── types/
│       └── book.ts                  # Shared frontend/API TypeScript interfaces
├── tsconfig.json                    # Strict TypeScript config (@/* -> ./src/*)
└── vitest.config.ts                 # Vitest test runner config
```

## Tech Stack & Dependencies

- **Runtime & Package Manager:** Node.js (20+ locally, `node:22-bookworm-slim` in Docker), `npm`
- **Framework:** Next.js 15 (App Router, `output: "standalone"`), React 19, TypeScript (strict)
- **Styling & Icons:** Tailwind CSS v4 (`4.1.11` pinned for Node 20 compatibility), `lucide-react`
- **PWA:** Next.js `src/app/manifest.ts` (with `share_target`), `public/sw.js`, `src/components/pwa-register.tsx`
- **Validation & Testing:** `zod`, Vitest, ESLint (`eslint-config-next`)

## Common Commands

- **Install:** `npm install`
- **Dev Server:** `npm run dev`
- **Build:** `npm run build`
- **Start (prod):** `npm run start`
- **Typecheck:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Test:** `npm test` (or `npm run test:watch`)

## Conventions & Architecture

- **Pluggable source providers:** Add new book sources by implementing `BookSourceProvider` in `src/lib/sources/` and registering it in `src/lib/sources/registry.ts`. Never bloat route handlers with scraping logic.
- **Server-side SSRF-safe fetching:** All remote page/API fetches must run server-side via `src/lib/fetcher.ts` (`safeFetchText`), blocking loopback/private/link-local hosts and enforcing size and timeout limits.
- **PWA invariants:** Keep `htmlLimitedBots: /.*/` in `next.config.ts` so `<link rel="manifest">` renders statically in `<head>` (required for Android WebAPK minting and Share Target registration); `public/sw.js` must never cache `/api/*`, `/share`, or non-GET requests; `src/app/globals.css` keeps `overscroll-behavior-y: none` on `html, body`.
- **Mobile-first UI:** Design for 360–430px portrait phones (zero horizontal overflow, `min-h-dvh`, safe-area bottom padding, `≥44px` touch targets, `text-base sm:text-sm` inputs to prevent iOS Safari zoom).
- **Offline unit tests:** Keep all Vitest tests offline by injecting `fetchImpl` mocks.

## Git Workflow & Mandatory Pre-Commit Privacy Audit

- Default branch is `main`.
- **Public repository hygiene:** Never commit `.env` files (except `.env.example`), personal domains, emails, private LAN IPs, API keys, or machine-specific paths (`/home/...`, `/Users/...`). Use RFC 2606 placeholders (`share2libby.example.com`) in examples and docs.
- Before committing, run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`, and confirm `AGENTS.md` is up to date.
