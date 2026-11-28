import type { SharedPayload } from "@/types/book";

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi;
const TRAILING_PUNCTUATION = /[),.;!?\]}'"]+$/;

function cleanCandidateUrl(candidate: string): string | null {
  const cleaned = candidate.trim().replace(TRAILING_PUNCTUATION, "");
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts the first valid http(s) URL from a Web Share Target payload or pasted text.
 * Android apps frequently place the shared URL inside `text` instead of `url`.
 */
export function extractSharedUrl(payload: SharedPayload): string | null {
  const candidates = [payload.url, payload.text, payload.title];

  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;

    // Direct URL check first
    const direct = cleanCandidateUrl(trimmed);
    if (direct) return direct;

    // Search for embedded URLs in share text
    const matches = trimmed.match(URL_REGEX);
    if (matches) {
      for (const match of matches) {
        const cleaned = cleanCandidateUrl(match);
        if (cleaned) return cleaned;
      }
    }
  }

  return null;
}
