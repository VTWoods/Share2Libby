import { goodreadsProvider } from "@/lib/sources/goodreads";
import { storyGraphProvider } from "@/lib/sources/storygraph";
import {
  SourceValidationError,
  type BookSourceProvider,
  type SourceLookupContext,
} from "@/lib/sources/types";
import { extractSharedUrl } from "@/lib/sources/url-extractor";
import { buildSuggestedQuery, lookupLibbyMatch } from "@/lib/libby";
import type {
  LookupResponse,
  SharedPayload,
  SupportedSourceInfo,
} from "@/types/book";

const PROVIDERS: readonly BookSourceProvider[] = [
  storyGraphProvider,
  goodreadsProvider,
];

export function listSupportedSources(): SupportedSourceInfo[] {
  return PROVIDERS.map((provider) => provider.info);
}

export function findProviderForUrl(url: URL): BookSourceProvider | undefined {
  return PROVIDERS.find((provider) => provider.matchesHost(url));
}

export async function lookupSharedBook(
  payload: SharedPayload,
  options?: { fetchImpl?: typeof fetch },
): Promise<LookupResponse> {
  const supportedSources = listSupportedSources();
  const extractedUrl = extractSharedUrl(payload);

  if (!extractedUrl) {
    const names = supportedSources.map((s) => s.name).join(" or ");
    return {
      ok: false,
      code: "MISSING_URL",
      error: `No valid link was found in what you shared. Paste or share a ${names} book link.`,
      supportedSources,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(extractedUrl);
  } catch {
    return {
      ok: false,
      code: "INVALID_URL",
      error: "The shared link is not a valid URL.",
      extractedUrl,
      supportedSources,
    };
  }

  const provider = findProviderForUrl(parsedUrl);
  if (!provider) {
    const names = supportedSources.map((s) => s.name).join(", ");
    return {
      ok: false,
      code: "UNSUPPORTED_SOURCE",
      error: `"${parsedUrl.hostname}" is not supported yet. Currently supported sources: ${names}.`,
      extractedUrl,
      supportedSources,
    };
  }

  try {
    const match = provider.parseUrl(parsedUrl);
    const context: SourceLookupContext = {
      shareTitle: payload.title,
      shareText: payload.text,
      fetchImpl: options?.fetchImpl,
    };
    const book = await provider.lookup(match, context);
    const suggestedQuery = buildSuggestedQuery(book);

    const libbyMatch = await lookupLibbyMatch(book, payload.librarySlug, {
      fetchImpl: options?.fetchImpl,
    });

    return {
      ok: true,
      book,
      libbyMatch,
      suggestedQuery,
    };
  } catch (error) {
    if (error instanceof SourceValidationError) {
      return {
        ok: false,
        code: error.code,
        error: error.message,
        extractedUrl,
        supportedSources,
      };
    }

    return {
      ok: false,
      code: "FETCH_FAILED",
      error: "Unexpected error while looking up book details.",
      extractedUrl,
      supportedSources,
    };
  }
}
