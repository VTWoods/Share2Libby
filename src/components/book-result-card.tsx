"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Search,
  Sparkles,
} from "lucide-react";
import {
  buildLibbySearchUrl,
  buildLibbyTitleUrl,
  normalizeLibrarySlug,
} from "@/lib/libby";
import type { LibbyMatch, ParsedBook } from "@/types/book";

interface BookResultCardProps {
  book: ParsedBook;
  libbyMatch?: LibbyMatch;
  suggestedQuery: string;
  librarySlug: string;
  onOpenLibrarySettings: () => void;
}

export function BookResultCard({
  book,
  libbyMatch,
  suggestedQuery,
  librarySlug,
  onOpenLibrarySettings,
}: BookResultCardProps) {
  const [query, setQuery] = useState(suggestedQuery);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setQuery(suggestedQuery);
  }, [suggestedQuery, book.sourceUrl]);

  const normalizedSlug = normalizeLibrarySlug(librarySlug);
  const searchUrl = buildLibbySearchUrl(query || book.title, normalizedSlug);
  const deepSearchUrl = buildLibbySearchUrl(
    query || book.title,
    normalizedSlug,
    { deep: true },
  );

  const directTitleUrl = libbyMatch
    ? buildLibbyTitleUrl(libbyMatch.titleId, normalizedSlug)
    : undefined;
  const queryWasEdited = query.trim() !== suggestedQuery.trim();

  // When OverDrive Thunder matched the book ID and the user hasn't edited the query,
  // link directly to the book in Libby (/library/<slug>/everything/page-1/<id>)
  // so Android/iOS opens the exact title inside the native Libby app.
  const useDirectPrimary = Boolean(directTitleUrl && !queryWasEdited);
  const primaryLibbyUrl = useDirectPrimary ? directTitleUrl! : searchUrl;

  const formatLabel =
    libbyMatch?.format === "audiobook"
      ? "Audiobook"
      : libbyMatch?.format === "ebook"
        ? "eBook"
        : "Book";

  const primaryButtonLabel = useDirectPrimary
    ? `Open ${formatLabel} in Libby`
    : normalizedSlug
      ? `Search in Libby (${normalizedSlug})`
      : "Search in Libby";

  const coverSrc = book.coverUrl || libbyMatch?.coverUrl;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(query || book.title);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/90 shadow-xl">
      {book.warning && (
        <div className="flex items-start gap-2.5 border-b border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">{book.warning}</p>
        </div>
      )}

      <div className="p-4 sm:p-5">
        <div className="flex gap-4">
          <div className="h-32 w-22 shrink-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-800/70 shadow-md">
            {coverSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={coverSrc}
                alt={`Cover of ${book.title}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-zinc-500">
                <BookOpen className="h-8 w-8" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full border border-teal-500/30 bg-teal-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-teal-300">
                {book.sourceName}
              </span>
              {book.publishedYear && (
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                  {book.publishedYear}
                </span>
              )}
              {book.pages && (
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                  {book.pages} pages
                </span>
              )}
            </div>

            <h2 className="mt-2 break-words text-lg font-bold leading-snug text-zinc-50">
              {book.title}
            </h2>

            {book.series && (
              <p className="mt-0.5 break-words text-xs font-medium text-teal-300/90">
                {book.series}
              </p>
            )}

            {book.authors.length > 0 && (
              <p className="mt-1 break-words text-sm font-medium text-zinc-300">
                by {book.authors.join(", ")}
              </p>
            )}

            {book.isbn && (
              <p className="mt-1.5 font-mono text-xs text-zinc-500">
                ISBN {book.isbn}
              </p>
            )}
          </div>
        </div>

        {book.description && (
          <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-zinc-400">
            {book.description}
          </p>
        )}

        {libbyMatch && directTitleUrl && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Direct Libby match
                  {libbyMatch.isAvailable ? " • Available now" : ""}
                </span>
              </p>
              <p className="mt-0.5 truncate text-zinc-300">
                {libbyMatch.title}
                {libbyMatch.author ? ` — ${libbyMatch.author}` : ""}
                {libbyMatch.format ? ` (${libbyMatch.format})` : ""}
              </p>
            </div>
            <a
              href={directTitleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1.5 font-semibold text-emerald-200 transition hover:bg-emerald-500/30"
            >
              Open
            </a>
          </div>
        )}

        {/* Query refinement controls */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="libby-query-input"
              className="text-xs font-medium text-zinc-400"
            >
              Libby search query
            </label>
            <div className="flex flex-wrap gap-1.5">
              {book.authors.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery(suggestedQuery)}
                  className="rounded-lg bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-700"
                >
                  Title + Author
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuery(book.title)}
                className="rounded-lg bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-700"
              >
                Title only
              </button>
              {book.isbn && (
                <button
                  type="button"
                  onClick={() => setQuery(book.isbn!)}
                  className="rounded-lg bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-700"
                >
                  ISBN
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <input
              id="libby-query-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-teal-500 focus:outline-none sm:text-sm"
              placeholder="Book title or author"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800/80 text-zinc-200 transition hover:bg-zinc-700"
              aria-label="Copy search query"
              title="Copy search query"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Primary CTA: Open in Libby */}
        <div className="mt-5 flex flex-col gap-2.5">
          <a
            href={primaryLibbyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-500 px-4 py-3 text-base font-semibold text-zinc-950 shadow-lg shadow-teal-500/20 transition hover:bg-teal-400 active:scale-[0.99]"
          >
            <BookOpen className="h-5 w-5" />
            <span>{primaryButtonLabel}</span>
            <ExternalLink className="h-4 w-4" />
          </a>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {useDirectPrimary ? (
              <a
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/70 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search All Formats</span>
              </a>
            ) : normalizedSlug ? (
              <a
                href={deepSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/70 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Deep Search (Notify Me)</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={onOpenLibrarySettings}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/70 px-3 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Set Your Libby Library</span>
              </button>
            )}

            <a
              href={book.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5 text-xs font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              <span>View on {book.sourceName}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
