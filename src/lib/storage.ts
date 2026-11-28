import type { RecentLookup } from "@/types/book";

const LIBRARY_SLUG_KEY = "share2libby:librarySlug";
const RECENT_LOOKUPS_KEY = "share2libby:recentLookups";
const MAX_RECENT_LOOKUPS = 15;

export function loadLibrarySlug(fallbackSlug?: string): string {
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(LIBRARY_SLUG_KEY);
      if (saved !== null) return saved;
    } catch {
      // Ignore storage access errors
    }
  }
  return fallbackSlug ?? process.env.NEXT_PUBLIC_DEFAULT_LIBBY_LIBRARY ?? "";
}

export function saveLibrarySlug(slug: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIBRARY_SLUG_KEY, slug);
  } catch {
    // Ignore storage access errors
  }
}

export function loadRecentLookups(): RecentLookup[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_LOOKUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as RecentLookup[];
  } catch {
    return [];
  }
}

export function saveRecentLookup(entry: RecentLookup): RecentLookup[] {
  const existing = loadRecentLookups().filter(
    (item) => item.book.sourceUrl !== entry.book.sourceUrl,
  );
  const updated = [entry, ...existing].slice(0, MAX_RECENT_LOOKUPS);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECENT_LOOKUPS_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage access errors
    }
  }
  return updated;
}

export function clearRecentLookups(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECENT_LOOKUPS_KEY);
  } catch {
    // Ignore storage access errors
  }
}
