import { safeFetchText } from "@/lib/fetcher";
import type { LibbyMatch, ParsedBook } from "@/types/book";

/**
 * Normalizes a user-entered Libby library slug or pasted Libby URL.
 * Accepts: "nypl", "https://libbyapp.com/library/nypl", "https://libbyapp.com/search/nypl/..."
 */
export function normalizeLibrarySlug(raw: string | undefined | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const urlMatch = trimmed.match(
    /libbyapp\.com\/(?:library|search)\/([a-zA-Z0-9_-]+)/i,
  );
  const candidate = urlMatch?.[1] ?? trimmed;

  return candidate
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 64);
}

export function buildSuggestedQuery(book: Pick<ParsedBook, "title" | "authors">): string {
  const primaryAuthor = book.authors[0]?.trim();
  if (primaryAuthor) {
    return `${book.title.trim()} ${primaryAuthor}`.trim();
  }
  return book.title.trim();
}

/**
 * Builds a Libby search URL.
 * - With a configured library slug, links directly into that library's catalog (or deep search).
 * - Without a library slug, uses Libby's search path (which prompts/uses the active library in Libby).
 */
export function buildLibbySearchUrl(
  query: string,
  librarySlug?: string,
  options?: { deep?: boolean },
): string {
  const cleanQuery = query.trim();
  const encoded = encodeURIComponent(cleanQuery);
  const slug = normalizeLibrarySlug(librarySlug);

  if (slug) {
    if (options?.deep) {
      return `https://libbyapp.com/search/${slug}/search/scope-deep/query-${encoded}/page-1`;
    }
    return `https://libbyapp.com/search/${slug}/search/query-${encoded}/page-1`;
  }

  return `https://libbyapp.com/search/deep/query-${encoded}/page-1`;
}

export function buildLibbyTitleUrl(titleId: string, librarySlug?: string): string {
  const cleanId = titleId.replace(/[^0-9a-zA-Z_-]/g, "");
  const slug = normalizeLibrarySlug(librarySlug);
  if (slug) {
    return `https://libbyapp.com/library/${slug}/generated-36531/page-1/${cleanId}`;
  }
  return `https://share.libbyapp.com/title/${cleanId}`;
}

export function buildLibbyShareUrl(titleId: string): string {
  const cleanId = titleId.replace(/[^0-9a-zA-Z_-]/g, "");
  return `https://share.libbyapp.com/title/${cleanId}`;
}

interface ThunderMediaItem {
  id?: string | number;
  title?: string;
  firstCreatorName?: string;
  type?: { id?: string; name?: string };
  covers?: {
    cover300Wide?: { href?: string };
    cover150Wide?: { href?: string };
  };
  isOwned?: boolean;
  isAvailable?: boolean;
}

interface ThunderSearchResponse {
  items?: ThunderMediaItem[];
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreThunderItem(item: ThunderMediaItem, book: ParsedBook): number {
  const itemTitle = normalizeForMatch(item.title ?? "");
  const bookTitle = normalizeForMatch(book.title);
  if (!itemTitle || !bookTitle) return 0;

  let score = 0;
  if (itemTitle === bookTitle) {
    score += 50;
  } else if (itemTitle.includes(bookTitle) || bookTitle.includes(itemTitle)) {
    score += 30;
  }

  const itemAuthor = normalizeForMatch(item.firstCreatorName ?? "");
  if (itemAuthor && book.authors.length > 0) {
    const matchedAuthor = book.authors.some((author) => {
      const normAuthor = normalizeForMatch(author);
      return (
        normAuthor === itemAuthor ||
        itemAuthor.includes(normAuthor) ||
        normAuthor.includes(itemAuthor)
      );
    });
    if (matchedAuthor) score += 40;
  }

  if (item.isOwned) score += 5;
  if (item.isAvailable) score += 3;
  return score;
}

/**
 * Best-effort lookup against OverDrive's public Thunder API so we can offer
 * a direct `share.libbyapp.com/title/{id}` link that opens the exact book in Libby.
 * Never throws; returns undefined on timeout or non-200 responses.
 */
export async function lookupLibbyMatch(
  book: ParsedBook,
  librarySlug?: string,
  options?: { fetchImpl?: typeof fetch },
): Promise<LibbyMatch | undefined> {
  const query = buildSuggestedQuery(book);
  if (!query) return undefined;

  const slug = normalizeLibrarySlug(librarySlug);
  const endpoint = slug
    ? `https://thunder.api.overdrive.com/v2/libraries/${encodeURIComponent(slug)}/media?query=${encodeURIComponent(query)}&perPage=5`
    : `https://thunder.api.overdrive.com/v2/media?query=${encodeURIComponent(query)}&perPage=5`;

  try {
    const response = await safeFetchText(endpoint, {
      timeoutMs: 4_000,
      accept: "application/json",
      fetchImpl: options?.fetchImpl,
    });
    if (!response.ok) return undefined;

    const data = JSON.parse(response.body) as ThunderSearchResponse;
    const items = data.items ?? [];
    if (items.length === 0) return undefined;

    let bestItem: ThunderMediaItem | undefined;
    let bestScore = 0;
    for (const item of items) {
      if (!item.id || !item.title) continue;
      const score = scoreThunderItem(item, book);
      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (!bestItem || bestScore < 30 || !bestItem.id || !bestItem.title) {
      return undefined;
    }

    const titleId = String(bestItem.id);
    return {
      titleId,
      title: bestItem.title,
      author: bestItem.firstCreatorName,
      format: bestItem.type?.id ?? bestItem.type?.name,
      coverUrl:
        bestItem.covers?.cover300Wide?.href ??
        bestItem.covers?.cover150Wide?.href,
      shareUrl: buildLibbyShareUrl(titleId),
      libraryUrl: slug
        ? `https://libbyapp.com/library/${slug}/search/query-${encodeURIComponent(query)}/page-1/${titleId}`
        : undefined,
      isOwned: bestItem.isOwned,
      isAvailable: bestItem.isAvailable,
    };
  } catch {
    return undefined;
  }
}
