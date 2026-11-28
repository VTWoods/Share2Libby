const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MiB
const DEFAULT_TIMEOUT_MS = 10_000;

const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
];

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "::" ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:")
  ) {
    return true;
  }

  return PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host));
}

export interface SafeFetchResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  contentType: string;
  body: string;
}

export async function safeFetchText(
  rawUrl: string,
  options?: {
    timeoutMs?: number;
    accept?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<SafeFetchResult> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed.");
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("Fetching private or loopback addresses is not allowed.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  const fetchFn = options?.fetchImpl ?? fetch;

  try {
    const response = await fetchFn(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
        Accept:
          options?.accept ??
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    const finalUrl = response.url || parsed.toString();
    const finalParsed = new URL(finalUrl);
    if (
      (finalParsed.protocol !== "http:" && finalParsed.protocol !== "https:") ||
      isBlockedHostname(finalParsed.hostname)
    ) {
      throw new Error("Redirect target is not allowed.");
    }

    const contentLength = Number(response.headers.get("content-length") ?? "0");
    if (contentLength > MAX_RESPONSE_BYTES) {
      throw new Error("Remote response exceeded size limit.");
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_RESPONSE_BYTES) {
      throw new Error("Remote response exceeded size limit.");
    }

    const body = new TextDecoder("utf-8").decode(buffer);
    return {
      ok: response.ok,
      status: response.status,
      finalUrl,
      contentType: response.headers.get("content-type") ?? "",
      body,
    };
  } finally {
    clearTimeout(timeout);
  }
}
