import { safeFetchText } from "@/lib/fetcher";
import {
  SourceValidationError,
  type BookSourceProvider,
  type SourceLookupContext,
  type SourceMatch,
} from "@/lib/sources/types";
import type { ParsedBook } from "@/types/book";

const STORYGRAPH_HOSTS = new Set([
  "app.thestorygraph.com",
  "thestorygraph.com",
  "www.thestorygraph.com",
]);

const BOOK_PATH_REGEX = /^\/books\/([a-zA-Z0-9-]{4,128})(?:\/.*)?$/;

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10)),
    );
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | undefined {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+${attrName}\\s*=\\s*["']${escaped}["'][^>]+content\\s*=\\s*["']([^"']+)["'][^>]*>`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content\\s*=\\s*["']([^"']+)["'][^>]+${attrName}\\s*=\\s*["']${escaped}["'][^>]*>`,
      "i",
    ),
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      const value = decodeHtmlEntities(match[1]).trim();
      if (value) return value;
    }
  }
  return undefined;
}

function extractTagText(html: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, "i");
  const match = html.match(regex);
  if (!match?.[1]) return undefined;
  const cleaned = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || undefined;
}

function splitAuthors(authorStr: string): string[] {
  return authorStr
    .split(/\s*,\s*|\s+&\s+|\s+and\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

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

interface JsonLdBook {
  title?: string;
  authors?: string[];
  isbn?: string;
  coverUrl?: string;
  description?: string;
  pages?: number;
}

function extractJsonLdBook(html: string): JsonLdBook {
  const scriptRegex =
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim()) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, unknown>;
        const typeVal = record["@type"];
        const isBook =
          typeVal === "Book" ||
          (Array.isArray(typeVal) && typeVal.includes("Book"));
        if (!isBook) continue;

        const authors: string[] = [];
        const rawAuthor = record.author;
        const authorList = Array.isArray(rawAuthor)
          ? rawAuthor
          : rawAuthor
            ? [rawAuthor]
            : [];
        for (const a of authorList) {
          if (typeof a === "string" && a.trim()) {
            authors.push(a.trim());
          } else if (
            a &&
            typeof a === "object" &&
            typeof (a as Record<string, unknown>).name === "string"
          ) {
            const name = ((a as Record<string, unknown>).name as string).trim();
            if (name) authors.push(name);
          }
        }

        const rawImage = record.image;
        const coverUrl =
          typeof rawImage === "string"
            ? rawImage
            : rawImage &&
                typeof rawImage === "object" &&
                typeof (rawImage as Record<string, unknown>).url === "string"
              ? ((rawImage as Record<string, unknown>).url as string)
              : undefined;

        const pagesRaw = Number(record.numberOfPages);

        return {
          title: typeof record.name === "string" ? record.name.trim() : undefined,
          authors: authors.length > 0 ? authors : undefined,
          isbn: typeof record.isbn === "string" ? record.isbn.trim() : undefined,
          coverUrl,
          description:
            typeof record.description === "string"
              ? record.description.trim()
              : undefined,
          pages: Number.isFinite(pagesRaw) && pagesRaw > 0 ? pagesRaw : undefined,
        };
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return {};
}

function extractIsbn(html: string): string | undefined {
  const labeledMatch = html.match(
    /ISBN(?:-1[03])?[:\s<\/span>]*([0-9][0-9\- ]{8,16}[0-9X])/i,
  );
  if (labeledMatch?.[1]) {
    const normalized = labeledMatch[1].replace(/[^0-9X]/gi, "");
    if (normalized.length === 13 || normalized.length === 10) {
      return normalized;
    }
  }
  return undefined;
}

function extractPages(html: string): number | undefined {
  const match = html.match(/\b(\d{2,4})\s+pages\b/i);
  if (!match?.[1]) return undefined;
  const pages = Number(match[1]);
  return Number.isFinite(pages) && pages > 0 && pages < 10000 ? pages : undefined;
}

function extractPublishedYear(html: string): number | undefined {
  const match = html.match(/(?:first\s+pub(?:lished)?|published)\s*[:\s]*(\d{4})/i);
  if (!match?.[1]) return undefined;
  const year = Number(match[1]);
  return year >= 1400 && year <= 2100 ? year : undefined;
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

  const title = jsonLd.title || parsedFromMeta?.title || h1Title;
  if (!title || /^the\s+storygraph$/i.test(title)) {
    return null;
  }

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
  const publishedYear = extractPublishedYear(html);

  return {
    source: "storygraph",
    sourceName: "The StoryGraph",
    sourceUrl: match.normalizedUrl,
    sourceBookId: match.bookId,
    title,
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
      return {
        source: "storygraph",
        sourceName: "The StoryGraph",
        sourceUrl: match.normalizedUrl,
        sourceBookId: match.bookId,
        title: parsed.title,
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
