import type { ParsedBook, SupportedSourceInfo } from "@/types/book";

export interface SourceMatch {
  normalizedUrl: string;
  bookId: string;
}

export interface SourceLookupContext {
  shareTitle?: string;
  shareText?: string;
  fetchImpl?: typeof fetch;
}

export class SourceValidationError extends Error {
  readonly code: "UNSUPPORTED_PAGE" | "FETCH_FAILED" | "PARSE_FAILED";

  constructor(
    code: "UNSUPPORTED_PAGE" | "FETCH_FAILED" | "PARSE_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "SourceValidationError";
    this.code = code;
  }
}

export interface BookSourceProvider {
  readonly info: SupportedSourceInfo;
  /** Returns true if this provider owns the URL's host/domain. */
  matchesHost(url: URL): boolean;
  /** Validates and normalizes a book URL for this provider. Throws SourceValidationError if the URL is on this domain but not a supported book page. */
  parseUrl(url: URL): SourceMatch;
  /** Fetches and parses book details for a validated match. */
  lookup(match: SourceMatch, context?: SourceLookupContext): Promise<ParsedBook>;
}
