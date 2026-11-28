import { safeFetchText } from "@/lib/fetcher";
import {
  cleanBookTitle,
  decodeHtmlEntities,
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

export { decodeHtmlEntities };

const STORYGRAPH_HOSTS = new Set([
  "app.thestorygraph.com",
  "thestorygraph.com",
  "www.thestorygraph.com",
]);

const BOOK_PATH_REGEX = /^\/books\/([a-zA-Z0-9-]{4,128})(?:\/.*)?$/;

/**
 * Parses StoryGraph title strings such as:
 * "Project Hail Mary by Andy Weir | The StoryGraph"
 * "The Left Hand of Darkness by Ursula K. Le Guin"
 */
export function parseStoryGraphTitleLine(raw: string): {
  title: string;
  authors: string[];
} | null {
  const withoutUrl = raw.replace(/https?:\/\/\S+/gi, " ").trim();
  const cleaned = withoutUrl
    .replace(/\s*[|\-–—]\s*(?:The\s+)?StoryGraph\s*$/i, "")
    .replace(/^\s*Check out\s+/i, "")
    .replace(/\s+on\s+(?:The\s+)?StoryGraph\s*[!.?]*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned || /^the\s+storygraph$/i.test(cleaned)) {
    return null;
  }

  // Use the last " by " occurrence so titles containing "by" still split properly.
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

export function parseStoryGraphHtml(
  html: string,
  match: SourceMatch,
): ParsedBook | null {
  const jsonLd = extractJsonLdBook(html);
  const ogTitle =
    extractMetaContent(html, "property", "og:title") ??
    extractMetaContent(html, "name", "twitter:title");
  const docTitle = extractTagText(html, "title");
  const h1Title = extractTagText(html, "h1");

  const parsedFromMeta =
    (ogTitle ? parseStoryGraphTitleLine(ogTitle) : null) ??
    (docTitle ? parseStoryGraphTitleLine(docTitle) : null);

  const rawTitle = jsonLd.title || parsedFromMeta?.title || h1Title;
  if (!rawTitle || /^the\s+storygraph$/i.test(rawTitle)) {
    return null;
  }

  const { title, series } = cleanBookTitle(rawTitle);

  const authors =
    jsonLd.authors && jsonLd.authors.length > 0
      ? jsonLd.authors
      : parsedFromMeta?.authors ?? [];

  const description =
    jsonLd.description ??
    extractMetaContent(html, "property", "og:description") ??
    extractMetaContent(html, "name", "description");

  const coverUrl =
    jsonLd.coverUrl ??
    extractMetaContent(html, "property", "og:image") ??
    extractMetaContent(html, "name", "twitter:image");

  const isbn = jsonLd.isbn ?? extractIsbn(html);
  const pages = jsonLd.pages ?? extractPages(html);
  const publishedYear = jsonLd.publishedYear ?? extractPublishedYear(html);

  return {
    source: "storygraph",
    sourceName: "The StoryGraph",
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
    const parsed = parseStoryGraphTitleLine(raw);
    if (parsed?.title) {
      const { title, series } = cleanBookTitle(parsed.title);
      return {
        source: "storygraph",
        sourceName: "The StoryGraph",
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

export const storyGraphProvider: BookSourceProvider = {
  info: {
    id: "storygraph",
    name: "The StoryGraph",
    domains: ["app.thestorygraph.com", "thestorygraph.com"],
    exampleUrl:
      "https://app.thestorygraph.com/books/2556b43e-4b3c-4e11-8f56-3f4e3c9c9a21",
    description: "Share any StoryGraph book page link.",
  },

  matchesHost(url: URL): boolean {
    return STORYGRAPH_HOSTS.has(url.hostname.toLowerCase());
  },

  parseUrl(url: URL): SourceMatch {
    const pathMatch = url.pathname.match(BOOK_PATH_REGEX);
    if (!pathMatch?.[1]) {
      throw new SourceValidationError(
        "UNSUPPORTED_PAGE",
        "That StoryGraph link does not point to a book page. Please share a link to a specific book (app.thestorygraph.com/books/...).",
      );
    }

    const bookId = pathMatch[1];
    return {
      bookId,
      normalizedUrl: `https://app.thestorygraph.com/books/${bookId}`,
    };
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
          `StoryGraph returned HTTP ${response.status}; using details from the shared text.`,
        );
        if (fallback) return fallback;

        throw new SourceValidationError(
          "FETCH_FAILED",
          `Could not fetch book details from StoryGraph (HTTP ${response.status}).`,
        );
      }

      const parsed = parseStoryGraphHtml(response.body, match);
      if (parsed) return parsed;

      const fallback = buildShareFallback(
        match,
        context,
        "StoryGraph page did not expose standard metadata; using details from the shared text.",
      );
      if (fallback) return fallback;

      throw new SourceValidationError(
        "PARSE_FAILED",
        "Could not extract book title and author from that StoryGraph page.",
      );
    } catch (error) {
      if (error instanceof SourceValidationError) {
        throw error;
      }

      const fallback = buildShareFallback(
        match,
        context,
        "Could not reach StoryGraph right now; using details from the shared text.",
      );
      if (fallback) return fallback;

      throw new SourceValidationError(
        "FETCH_FAILED",
        "Unable to reach StoryGraph to look up book details. Please try again in a moment.",
      );
    }
  },
};
