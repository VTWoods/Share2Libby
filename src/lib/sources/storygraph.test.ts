import { describe, expect, it } from "vitest";
import {
  decodeHtmlEntities,
  parseStoryGraphHtml,
  parseStoryGraphTitleLine,
  storyGraphProvider,
} from "@/lib/sources/storygraph";
import { SourceValidationError } from "@/lib/sources/types";

describe("storyGraphProvider", () => {
  it("matches supported StoryGraph hostnames", () => {
    expect(
      storyGraphProvider.matchesHost(
        new URL("https://app.thestorygraph.com/books/abc-1234"),
      ),
    ).toBe(true);
    expect(
      storyGraphProvider.matchesHost(
        new URL("https://thestorygraph.com/books/abc-1234"),
      ),
    ).toBe(true);
    expect(
      storyGraphProvider.matchesHost(new URL("https://example.com/books/1")),
    ).toBe(false);
  });

  it("normalizes valid book URLs and rejects non-book StoryGraph pages", () => {
    const match = storyGraphProvider.parseUrl(
      new URL("https://thestorygraph.com/books/2556b43e-4b3c?utm_source=share"),
    );
    expect(match).toEqual({
      bookId: "2556b43e-4b3c",
      normalizedUrl: "https://app.thestorygraph.com/books/2556b43e-4b3c",
    });

    expect(() =>
      storyGraphProvider.parseUrl(
        new URL("https://app.thestorygraph.com/profile/reader123"),
      ),
    ).toThrow(SourceValidationError);
  });

  it("parses StoryGraph OpenGraph HTML with entities, ISBN, pages, and year", () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <meta property="og:title" content="The Hitchhiker&#39;s Guide to the Galaxy by Douglas Adams | The StoryGraph" />
          <meta property="og:description" content="Seconds before Earth is demolished, Arthur Dent escapes." />
          <meta property="og:image" content="https://cdn.thestorygraph.com/covers/hitchhiker.jpg" />
        </head>
        <body>
          <div>224 pages • first pub 1979</div>
          <div>ISBN: 978-0-345-39180-3</div>
        </body>
      </html>
    `;

    const parsed = parseStoryGraphHtml(html, {
      bookId: "book-42",
      normalizedUrl: "https://app.thestorygraph.com/books/book-42",
    });

    expect(parsed).toEqual({
      source: "storygraph",
      sourceName: "The StoryGraph",
      sourceUrl: "https://app.thestorygraph.com/books/book-42",
      sourceBookId: "book-42",
      title: "The Hitchhiker's Guide to the Galaxy",
      authors: ["Douglas Adams"],
      description: "Seconds before Earth is demolished, Arthur Dent escapes.",
      coverUrl: "https://cdn.thestorygraph.com/covers/hitchhiker.jpg",
      isbn: "9780345391803",
      pages: 224,
      publishedYear: 1979,
      metadataOrigin: "page",
    });
  });

  it("handles titles containing 'by' and multiple authors", () => {
    expect(
      parseStoryGraphTitleLine(
        "Stand by Me by Stephen King, Richard Bachman | The StoryGraph",
      ),
    ).toEqual({
      title: "Stand by Me",
      authors: ["Stephen King", "Richard Bachman"],
    });
    expect(decodeHtmlEntities("A &amp; B &#x27;C&#x27;")).toBe("A & B 'C'");
  });

  it("falls back to shared title when StoryGraph fetch returns 403", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response("Forbidden", { status: 403 });

    const book = await storyGraphProvider.lookup(
      {
        bookId: "abc-9999",
        normalizedUrl: "https://app.thestorygraph.com/books/abc-9999",
      },
      {
        shareTitle: "Project Hail Mary by Andy Weir | The StoryGraph",
        fetchImpl: mockFetch,
      },
    );

    expect(book.title).toBe("Project Hail Mary");
    expect(book.authors).toEqual(["Andy Weir"]);
    expect(book.metadataOrigin).toBe("share-fallback");
    expect(book.warning).toContain("HTTP 403");
  });
});
