import { safeFetchText } from "@/lib/fetcher";
import {
  cleanBookTitle,
  extractIsbn,
  extractJsonLdBook,
  extractMetaContent,
  extractPages,
  extractPublishedYear,
  extractTagText,
  splitAuthors,
} from "@/lib/sources/html-utils";
import {
  SourceValidationError,
  type BookSourceProvider,
  type SourceLookupContext,
  type SourceMatch,
} from "@/lib/sources/types";
import type { ParsedBook } from "@/types/book";

const GOODREADS_HOSTS = new Set([
  "goodreads.com",
  "www.goodreads.com",
  "m.goodreads.com",
]);

// Matches /book/show/54493401-project-hail-mary, /book/show/54493401.Project_Hail_Mary, /book/show/54493401
const BOOK_SHOW_REGEX = /^\/book\/show\/(\d+)(?:[.\-/][^/]*)?\/?$/;
// Matches /book/isbn/9780593135204 or /book/isbn/0345391802
const BOOK_ISBN_REGEX = /^\/book\/isbn\/([0-9X-]{10,17})\/?$/i;

/**
 * Parses Goodreads title lines such as:
 * - "Project Hail Mary by Andy Weir | Goodreads"
 * - "Check out this book on Goodreads: Project Hail Mary https://www.goodreads.com/..."
 * - "Project Hail Mary"
 */
export function parseGoodreadsTitleLine(raw: string): {
  title: string;
  authors: string[];
} | null {
  const withoutUrl = raw.replace(/https?:\/\/\S+/gi, " ").trim();
  const cleaned = withoutUrl
    .replace(/^\s*Check out this book on Goodreads:\s*/i, "")
    .replace(/^\s*Check out\s+/i, "")
    .replace(/\s*[|\-–—]\s*Goodreads\s*$/i, "")
    .replace(/\s+on\s+Goodreads\s*[!.?]*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || /^goodreads$/i.test(cleaned)) {
    return null;
  }

  const byIndex = cleaned.toLowerCase().lastIndexOf(" by ");
  if (byIndex > 0) {
    const title = cleaned.slice(0, byIndex).trim();
    const authorPart = cleaned.slice(byIndex + 4).trim();
    if (title && authorPart) {
      return {
        title,
        authors: splitAuthors(authorPart),
      };
    }
  }

  return { title: cleaned, authors: [] };
}

function cleanGoodreadsDescription(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const stripped = raw
    .replace(
      /^Read\s+[\d,.kKmM]+\s+reviews?\s+from\s+the\s+world['’]s\s+largest\s+community\s+for\s+readers\.?\s*/i,
      "",
    )
    .trim();
  return stripped || raw.trim();
}

export function parseGoodreadsHtml(
  html: string,
  match: SourceMatch,
): ParsedBook | null {
  const jsonLd = extractJsonLdBook(html);
  const ogTitle =
    extractMetaContent(html, "property", "og:title") ??
    extractMetaContent(html, "name", "twitter:title");
  const docTitle = extractTagText(html, "title");
  const h1Title = extractTagText(html, "h1");

  const parsedFromDocTitle = docTitle ? parseGoodreadsTitleLine(docTitle) : null;
  const parsedFromOgTitle = ogTitle ? parseGoodreadsTitleLine(ogTitle) : null;

  const rawTitle =
    jsonLd.title ||
    parsedFromOgTitle?.title ||
    parsedFromDocTitle?.title ||
    h1Title;

  if (!rawTitle || /^goodreads$/i.test(rawTitle)) {
    return null;
  }

  const { title, series } = cleanBookTitle(rawTitle);

  const twitterAuthor = extractMetaContent(html, "name", "twitter:data1");
  const authors =
    jsonLd.authors && jsonLd.authors.length > 0
      ? jsonLd.authors
      : parsedFromDocTitle && parsedFromDocTitle.authors.length > 0
        ? parsedFromDocTitle.authors
        : parsedFromOgTitle && parsedFromOgTitle.authors.length > 0
          ? parsedFromOgTitle.authors
          : twitterAuthor
            ? splitAuthors(twitterAuthor)
            : [];

  const description = cleanGoodreadsDescription(
    jsonLd.description ??
      extractMetaContent(html, "property", "og:description") ??
      extractMetaContent(html, "name", "description"),
  );

  const coverUrl =
    jsonLd.coverUrl ??
    extractMetaContent(html, "property", "og:image") ??
    extractMetaContent(html, "name", "twitter:image");

  const metaIsbn = extractMetaContent(html, "property", "books:isbn");
  const normalizedMetaIsbn =
    metaIsbn && metaIsbn.toLowerCase() !== "null"
      ? metaIsbn.replace(/[^0-9X]/gi, "")
      : undefined;

  const isbn =
    jsonLd.isbn ||
    (normalizedMetaIsbn &&
    (normalizedMetaIsbn.length === 10 || normalizedMetaIsbn.length === 13)
      ? normalizedMetaIsbn
      : undefined) ||
    extractIsbn(html);

  const pages = jsonLd.pages ?? extractPages(html);
  const publishedYear = jsonLd.publishedYear ?? extractPublishedYear(html);

  return {
    source: "goodreads",
    sourceName: "Goodreads",
    sourceUrl: match.normalizedUrl,
    sourceBookId: match.bookId,
    title,
    ...(series ? { series } : {}),
    authors,
    description,
    coverUrl,
    isbn,
    pages,
    publishedYear,
    metadataOrigin: "page",
  };
}

function buildShareFallback(
  match: SourceMatch,
  context: SourceLookupContext | undefined,
  reason: string,
): ParsedBook | null {
  const candidates = [context?.shareTitle, context?.shareText];
  for (const raw of candidates) {
    if (!raw) continue;
    const parsed = parseGoodreadsTitleLine(raw);
    if (parsed?.title) {
      const { title, series } = cleanBookTitle(parsed.title);
      return {
        source: "goodreads",
        sourceName: "Goodreads",
        sourceUrl: match.normalizedUrl,
        sourceBookId: match.bookId,
        title,
        ...(series ? { series } : {}),
        authors: parsed.authors,
        metadataOrigin: "share-fallback",
        warning: reason,
      };
    }
  }
  return null;
}

export const goodreadsProvider: BookSourceProvider = {
  info: {
    id: "goodreads",
    name: "Goodreads",
    domains: ["www.goodreads.com", "goodreads.com", "m.goodreads.com"],
    exampleUrl:
      "https://www.goodreads.com/book/show/54493401-project-hail-mary",
    description: "Share any Goodreads book page link.",
  },

  matchesHost(url: URL): boolean {
    return GOODREADS_HOSTS.has(url.hostname.toLowerCase());
  },

  parseUrl(url: URL): SourceMatch {
    const showMatch = url.pathname.match(BOOK_SHOW_REGEX);
    if (showMatch?.[1]) {
      const bookId = showMatch[1];
      return {
        bookId,
        normalizedUrl: `https://www.goodreads.com/book/show/${bookId}`,
      };
    }

    const isbnMatch = url.pathname.match(BOOK_ISBN_REGEX);
    if (isbnMatch?.[1]) {
      const cleanIsbn = isbnMatch[1].replace(/[^0-9X]/gi, "");
      if (cleanIsbn.length === 10 || cleanIsbn.length === 13) {
        return {
          bookId: `isbn-${cleanIsbn}`,
          normalizedUrl: `https://www.goodreads.com/book/isbn/${cleanIsbn}`,
        };
      }
    }

    throw new SourceValidationError(
      "UNSUPPORTED_PAGE",
      "That Goodreads link does not point to a book page. Please share a link to a specific book (goodreads.com/book/show/...).",
    );
  },

  async lookup(
    match: SourceMatch,
    context?: SourceLookupContext,
  ): Promise<ParsedBook> {
    try {
      const response = await safeFetchText(match.normalizedUrl, {
        fetchImpl: context?.fetchImpl,
      });

      if (!response.ok) {
        const fallback = buildShareFallback(
          match,
          context,
          `Goodreads returned HTTP ${response.status}; using details from the shared text.`,
        );
        if (fallback) return fallback;

        throw new SourceValidationError(
          "FETCH_FAILED",
          `Could not fetch book details from Goodreads (HTTP ${response.status}).`,
        );
      }

      const parsed = parseGoodreadsHtml(response.body, match);
      if (parsed) return parsed;

      const fallback = buildShareFallback(
        match,
        context,
        "Goodreads page did not expose standard metadata; using details from the shared text.",
      );
      if (fallback) return fallback;

      throw new SourceValidationError(
        "PARSE_FAILED",
        "Could not extract book title and author from that Goodreads page.",
      );
    } catch (error) {
      if (error instanceof SourceValidationError) {
        throw error;
      }

      const fallback = buildShareFallback(
        match,
        context,
        "Could not reach Goodreads right now; using details from the shared text.",
      );
      if (fallback) return fallback;

      throw new SourceValidationError(
        "FETCH_FAILED",
        "Unable to reach Goodreads to look up book details. Please try again in a moment.",
      );
    }
  },
};
