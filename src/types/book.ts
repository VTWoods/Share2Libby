export type SourceId = "storygraph" | "goodreads";

export interface SupportedSourceInfo {
  id: SourceId;
  name: string;
  domains: string[];
  exampleUrl: string;
  description: string;
}

export interface SharedPayload {
  url?: string;
  text?: string;
  title?: string;
  librarySlug?: string;
}

export interface ParsedBook {
  source: SourceId;
  sourceName: string;
  sourceUrl: string;
  sourceBookId: string;
  title: string;
  series?: string;
  authors: string[];
  description?: string;
  coverUrl?: string;
  isbn?: string;
  pages?: number;
  publishedYear?: number;
  /** How details were obtained: live page fetch or fallback from shared title/text. */
  metadataOrigin: "page" | "share-fallback";
  warning?: string;
}

export interface LibbyMatch {
  titleId: string;
  title: string;
  author?: string;
  format?: "ebook" | "audiobook" | "magazine" | string;
  coverUrl?: string;
  shareUrl: string;
  libraryUrl?: string;
  isOwned?: boolean;
  isAvailable?: boolean;
}

export interface LookupSuccessResponse {
  ok: true;
  book: ParsedBook;
  libbyMatch?: LibbyMatch;
  suggestedQuery: string;
}

export interface LookupErrorResponse {
  ok: false;
  code:
    | "MISSING_URL"
    | "INVALID_URL"
    | "UNSUPPORTED_SOURCE"
    | "UNSUPPORTED_PAGE"
    | "FETCH_FAILED"
    | "PARSE_FAILED";
  error: string;
  extractedUrl?: string;
  supportedSources: SupportedSourceInfo[];
}

export type LookupResponse = LookupSuccessResponse | LookupErrorResponse;

export interface RecentLookup {
  id: string;
  book: ParsedBook;
  libbyMatch?: LibbyMatch;
  suggestedQuery: string;
  lookedUpAt: string;
}
