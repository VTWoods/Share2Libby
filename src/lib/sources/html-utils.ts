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

export function extractMetaContent(
  html: string,
  attrName: string,
  attrValue: string,
): string | undefined {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+${attrName}\\s*=\\s*["']${escaped}["'][^>]+content\\s*=\\s*"([^"]+)"[^>]*>`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+${attrName}\\s*=\\s*["']${escaped}["'][^>]+content\\s*=\\s*'([^']+)'[^>]*>`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content\\s*=\\s*"([^"]+)"[^>]+${attrName}\\s*=\\s*["']${escaped}["'][^>]*>`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content\\s*=\\s*'([^']+)'[^>]+${attrName}\\s*=\\s*["']${escaped}["'][^>]*>`,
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

export function extractTagText(
  html: string,
  tagName: string,
): string | undefined {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, "i");
  const match = html.match(regex);
  if (!match?.[1]) return undefined;
  const cleaned = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || undefined;
}

export function splitAuthors(authorStr: string): string[] {
  return authorStr
    .split(/\s*,\s*|\s+&\s+|\s+and\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

const TRAILING_SERIES_REGEX =
  /\s*\(([^()]*?(?:#\s*\d+(?:[.\-–—]\d+)?|\b(?:book|vol(?:ume)?|part|tome|episode|installment)\s*\.?\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)|\b(?:series|trilogy|quartet|duology|saga|chronicles|cycle|novels))\b[^()]*)\)\s*$/i;

const TRAILING_EDITION_REGEX =
  /\s*\((?:unabridged|abridged|illustrated(?:\s+edition)?|special\s+edition|anniversary\s+edition|kindle\s+edition|hardcover|paperback|audiobook)\)\s*$/i;

/**
 * Strips trailing Goodreads/StoryGraph series annotations like
 * "(The Stormlight Archive, #1)" or "(Dune Chronicles, Book 1)"
 * and edition qualifiers like "(Unabridged)" from a book title.
 */
export function cleanBookTitle(rawTitle: string): {
  title: string;
  series?: string;
} {
  let title = rawTitle.replace(/\s+/g, " ").trim();
  let series: string | undefined;

  // Strip trailing edition tags and series markers iteratively
  for (let i = 0; i < 3; i++) {
    const editionMatch = title.match(TRAILING_EDITION_REGEX);
    if (editionMatch) {
      title = title.slice(0, editionMatch.index).trim();
      continue;
    }

    const seriesMatch = title.match(TRAILING_SERIES_REGEX);
    if (seriesMatch?.[1]) {
      const candidate = title.slice(0, seriesMatch.index).trim();
      if (candidate) {
        series = series ?? seriesMatch[1].trim();
        title = candidate;
        continue;
      }
    }

    break;
  }

  return { title, series };
}

export interface JsonLdBook {
  title?: string;
  authors?: string[];
  isbn?: string;
  coverUrl?: string;
  description?: string;
  pages?: number;
  publishedYear?: number;
}

export function extractJsonLdBook(html: string): JsonLdBook {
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
            authors.push(decodeHtmlEntities(a.trim()));
          } else if (
            a &&
            typeof a === "object" &&
            typeof (a as Record<string, unknown>).name === "string"
          ) {
            const name = decodeHtmlEntities(
              ((a as Record<string, unknown>).name as string).trim(),
            );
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

        let publishedYear: number | undefined;
        if (typeof record.datePublished === "string") {
          const yearMatch = record.datePublished.match(/\b(\d{4})\b/);
          if (yearMatch?.[1]) {
            const yr = Number(yearMatch[1]);
            if (yr >= 1400 && yr <= 2100) publishedYear = yr;
          }
        }

        return {
          title:
            typeof record.name === "string"
              ? decodeHtmlEntities(record.name.trim())
              : undefined,
          authors: authors.length > 0 ? authors : undefined,
          isbn:
            typeof record.isbn === "string"
              ? record.isbn.replace(/[^0-9X]/gi, "")
              : undefined,
          coverUrl,
          description:
            typeof record.description === "string"
              ? decodeHtmlEntities(record.description.trim())
              : undefined,
          pages: Number.isFinite(pagesRaw) && pagesRaw > 0 ? pagesRaw : undefined,
          publishedYear,
        };
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return {};
}

export function extractIsbn(html: string): string | undefined {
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

export function extractPages(html: string): number | undefined {
  const match = html.match(/\b(\d{2,4})\s+pages\b/i);
  if (!match?.[1]) return undefined;
  const pages = Number(match[1]);
  return Number.isFinite(pages) && pages > 0 && pages < 10000
    ? pages
    : undefined;
}

export function extractPublishedYear(html: string): number | undefined {
  const match = html.match(
    /(?:first\s+pub(?:lished)?|published)\s*[:\s]*[A-Za-z0-9,\s]{0,20}?(\d{4})/i,
  );
  if (!match?.[1]) return undefined;
  const year = Number(match[1]);
  return year >= 1400 && year <= 2100 ? year : undefined;
}
