# Share2Libby

A lightweight, self-hosted Progressive Web App (PWA) that lets you share book links from reading apps directly into **Libby**.

## Features

- **Native Web Share Target (Android PWA):** Install Share2Libby on your phone and share books directly from supported apps via the system Share menu.
- **Extensible Source Validation & Lookup:** Supports **The StoryGraph** (`app.thestorygraph.com/books/...`) and **Goodreads** (`goodreads.com/book/show/...` & `goodreads.com/book/isbn/...`), validates that shared links are supported, fetches book metadata (title, author, cover, ISBN, pages, publication year, description), and falls back cleanly to shared text if a page is temporarily unavailable.
- **One-Tap Open in Libby:** Displays the parsed book card, lets you refine the search query (Title + Author, Title only, ISBN, or custom text), optionally resolves a direct Libby title link (`share.libbyapp.com/title/...`), and opens **Libby** (including your configured library catalog or Deep Search for *Notify Me*).
- **Mobile-First & Stateless:** Built with Next.js 15, Tailwind CSS v4, and Docker standalone output — no database required. Your optional Libby library slug and recent lookups stay locally on your device.

## Quick Start (Local Development)

```bash
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), paste a StoryGraph book link, and test the lookup flow.

## Commands

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build the production standalone bundle
- `npm run start` — Start the production server
- `npm run typecheck` — Run TypeScript strict type checking
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit tests

## Self-Hosting (Docker + Caddy)

See [examples/README.md](examples/README.md) for a ready-to-use Docker Compose and Caddy HTTPS setup. HTTPS is required for PWA installation and Android Web Share Target registration.

## Adding New Book Sources

Sources live behind the `BookSourceProvider` interface in `src/lib/sources/`. To add another source (e.g. Bookshop.org, Amazon, Open Library):

1. Create a provider module in `src/lib/sources/<source>.ts`.
2. Add its `SourceId` in `src/types/book.ts`.
3. Register it in `PROVIDERS` inside `src/lib/sources/registry.ts`.
4. Add co-located unit tests (`src/lib/sources/<source>.test.ts`).

## License

MIT
