import { describe, expect, it } from "vitest";
import { extractSharedUrl } from "@/lib/sources/url-extractor";

describe("extractSharedUrl", () => {
  it("extracts direct URL from url field", () => {
    expect(
      extractSharedUrl({
        url: "https://app.thestorygraph.com/books/1234-5678",
      }),
    ).toBe("https://app.thestorygraph.com/books/1234-5678");
  });

  it("extracts embedded URL from Android share_text and strips trailing punctuation", () => {
    expect(
      extractSharedUrl({
        text: "Check out Project Hail Mary by Andy Weir (https://app.thestorygraph.com/books/abc-123).",
      }),
    ).toBe("https://app.thestorygraph.com/books/abc-123");
  });

  it("returns null when no valid http(s) URL is present", () => {
    expect(extractSharedUrl({ text: "Just a book title without a link" })).toBe(
      null,
    );
    expect(extractSharedUrl({ url: "javascript:alert(1)" })).toBe(null);
  });
});
