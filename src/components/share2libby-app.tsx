"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookMarked,
  Clock,
  Library,
  Link2,
  Loader2,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { BookResultCard } from "@/components/book-result-card";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { normalizeLibrarySlug } from "@/lib/libby";
import {
  clearRecentLookups,
  loadLibrarySlug,
  loadRecentLookups,
  saveLibrarySlug,
  saveRecentLookup,
} from "@/lib/storage";
import type {
  LookupErrorResponse,
  LookupResponse,
  LookupSuccessResponse,
  RecentLookup,
  SharedPayload,
  SupportedSourceInfo,
} from "@/types/book";

interface Share2LibbyAppProps {
  supportedSources: SupportedSourceInfo[];
  defaultLibrarySlug?: string;
  initialShare?: {
    title?: string;
    text?: string;
    url?: string;
  };
}

export function Share2LibbyApp({
  supportedSources,
  defaultLibrarySlug,
  initialShare,
}: Share2LibbyAppProps) {
  const [inputText, setInputText] = useState(
    initialShare?.url || initialShare?.text || "",
  );
  const [librarySlug, setLibrarySlug] = useState("");
  const [libraryDraft, setLibraryDraft] = useState("");
  const [showLibrarySettings, setShowLibrarySettings] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<LookupSuccessResponse | null>(null);
  const [errorState, setErrorState] = useState<LookupErrorResponse | null>(
    null,
  );
  const [recentLookups, setRecentLookups] = useState<RecentLookup[]>([]);
  const initialLookupTriggered = useRef(false);

  useEffect(() => {
    const savedSlug = loadLibrarySlug(defaultLibrarySlug);
    setLibrarySlug(savedSlug);
    setLibraryDraft(savedSlug);
    setRecentLookups(loadRecentLookups());
  }, [defaultLibrarySlug]);

  const runLookup = useCallback(
    async (payload: SharedPayload) => {
      setIsLoading(true);
      setErrorState(null);

      try {
        const currentSlug =
          payload.librarySlug ?? loadLibrarySlug(defaultLibrarySlug);
        const response = await fetch("/api/lookup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            librarySlug: currentSlug || undefined,
          }),
        });

        const data = (await response.json()) as LookupResponse;
        if (!data.ok) {
          setResult(null);
          setErrorState(data);
          return;
        }

        setResult(data);
        setErrorState(null);

        const updated = saveRecentLookup({
          id: `${data.book.source}:${data.book.sourceBookId}`,
          book: data.book,
          libbyMatch: data.libbyMatch,
          suggestedQuery: data.suggestedQuery,
          lookedUpAt: new Date().toISOString(),
        });
        setRecentLookups(updated);
      } catch {
        setResult(null);
        setErrorState({
          ok: false,
          code: "FETCH_FAILED",
          error:
            "Could not connect to the Share2Libby server. Check your connection and try again.",
          supportedSources,
        });
      } finally {
        setIsLoading(false);
      }
    },
    [defaultLibrarySlug, supportedSources],
  );

  // Auto-run lookup when launched via the Web Share Target (/share?...)
  useEffect(() => {
    if (initialLookupTriggered.current) return;
    if (initialShare?.url || initialShare?.text || initialShare?.title) {
      initialLookupTriggered.current = true;
      void runLookup({
        url: initialShare.url,
        text: initialShare.text,
        title: initialShare.title,
      });
    }
  }, [initialShare, runLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    void runLookup({ text: trimmed });
  };

  const handleSaveLibrary = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeLibrarySlug(libraryDraft);
    setLibrarySlug(normalized);
    setLibraryDraft(normalized);
    saveLibrarySlug(normalized);
    setShowLibrarySettings(false);
  };

  const handleClearLibrary = () => {
    setLibrarySlug("");
    setLibraryDraft("");
    saveLibrarySlug("");
  };

  const handleSelectRecent = (item: RecentLookup) => {
    setInputText(item.book.sourceUrl);
    setErrorState(null);
    setResult({
      ok: true,
      book: item.book,
      libbyMatch: item.libbyMatch,
      suggestedQuery: item.suggestedQuery,
    });
  };

  const handleClearHistory = () => {
    clearRecentLookups();
    setRecentLookups([]);
  };

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-50 pb-[max(2rem,env(safe-area-inset-bottom))]">
      {/* Sticky Compact Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-3">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 text-zinc-50"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-cyan-600 text-zinc-950 shadow-md shadow-teal-500/20">
              <BookMarked className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight">
                Share2Libby
              </h1>
              <p className="hidden text-[11px] text-zinc-400 sm:block">
                Share books straight to Libby
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLibrarySettings((prev) => !prev)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                librarySlug
                  ? "border-teal-500/40 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20"
                  : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
              aria-expanded={showLibrarySettings}
            >
              <Library className="h-3.5 w-3.5" />
              <span className="max-w-20 truncate">
                {librarySlug || "Library"}
              </span>
            </button>
            <PwaInstallButton />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 pt-5">
        {/* Library Slug Settings Panel */}
        {showLibrarySettings && (
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Your Libby Library
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Enter your Libby library slug (or paste your{" "}
                  <span className="font-mono text-zinc-300">
                    libbyapp.com/library/...
                  </span>{" "}
                  URL) to search your library&apos;s catalog directly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibrarySettings(false)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                aria-label="Close library settings"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveLibrary}
              className="mt-3 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={libraryDraft}
                onChange={(e) => setLibraryDraft(e.target.value)}
                placeholder="e.g. nypl, lapl, or libbyapp.com/library/..."
                className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-teal-500 focus:outline-none sm:text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="min-h-11 flex-1 rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-teal-400 sm:flex-none"
                >
                  Save
                </button>
                {librarySlug && (
                  <button
                    type="button"
                    onClick={handleClearLibrary}
                    className="min-h-11 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-zinc-700"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        {/* Paste / Lookup Link Form */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="share-link-input"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                <Link2 className="h-3.5 w-3.5 text-teal-400" />
                <span>Book Link</span>
              </label>
              {inputText && (
                <button
                  type="button"
                  onClick={() => {
                    setInputText("");
                    setResult(null);
                    setErrorState(null);
                  }}
                  className="text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="share-link-input"
                type="text"
                inputMode="url"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Paste a StoryGraph or Goodreads book link..."
                className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-teal-500 focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={isLoading || !inputText.trim()}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Looking up...</span>
                  </>
                ) : (
                  <span>Lookup Book</span>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Loading State */}
        {isLoading && (
          <section className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-6 py-10 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
            <div>
              <p className="text-sm font-semibold text-zinc-100">
                Validating link &amp; fetching book details...
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Checking metadata and preparing your Libby link.
              </p>
            </div>
          </section>
        )}

        {/* Validation / Lookup Error */}
        {!isLoading && errorState && (
          <section className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-rose-200">
                  {errorState.code === "UNSUPPORTED_SOURCE" ||
                  errorState.code === "UNSUPPORTED_PAGE"
                    ? "Unsupported Link"
                    : "Could Not Look Up Book"}
                </h2>
                <p className="mt-1 break-words text-sm leading-relaxed text-rose-100/90">
                  {errorState.error}
                </p>
                {errorState.extractedUrl && (
                  <p className="mt-2 truncate rounded-lg bg-zinc-950/60 px-2.5 py-1.5 font-mono text-xs text-zinc-400">
                    {errorState.extractedUrl}
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Parsed Book Result */}
        {!isLoading && result && (
          <BookResultCard
            book={result.book}
            libbyMatch={result.libbyMatch}
            suggestedQuery={result.suggestedQuery}
            librarySlug={librarySlug}
            onOpenLibrarySettings={() => setShowLibrarySettings(true)}
          />
        )}

        {/* Supported Sources & Share Sheet Tip */}
        {!result && !isLoading && (
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Share2 className="h-3.5 w-3.5 text-teal-400" />
              <span>How It Works</span>
            </div>
            <ol className="mt-2.5 space-y-2 text-sm text-zinc-300">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-teal-300">
                  1
                </span>
                <span>
                  Install Share2Libby as a PWA on your phone so it appears in
                  your system Share menu.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-teal-300">
                  2
                </span>
                <span>
                  Tap <strong>Share</strong> on any book in a supported app (or
                  paste its link above).
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-teal-300">
                  3
                </span>
                <span>
                  Review the parsed book details and tap{" "}
                  <strong>Open in Libby</strong>.
                </span>
              </li>
            </ol>

            <div className="mt-4 border-t border-zinc-800/80 pt-3">
              <p className="text-xs font-medium text-zinc-400">
                Supported Sources
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {supportedSources.map((source) => (
                  <span
                    key={source.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-200"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                    {source.name}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Recent Lookups */}
        {recentLookups.length > 0 && (
          <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Clock className="h-3.5 w-3.5" />
                <span>Recent Books</span>
              </div>
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-300"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            </div>

            <ul className="mt-3 divide-y divide-zinc-800/70">
              {recentLookups.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectRecent(item)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left transition hover:opacity-90"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-zinc-100">
                        {item.book.title}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {item.book.authors.length > 0
                          ? item.book.authors.join(", ")
                          : item.book.sourceName}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-teal-300">
                      Open
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
