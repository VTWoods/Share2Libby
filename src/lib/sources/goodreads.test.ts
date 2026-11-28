import { describe, expect, it } from "vitest";
import {
  goodreadsProvider,
  parseGoodreadsHtml,
  parseGoodreadsTitleLine,
} from "@/lib/sources/goodreads";
import { SourceValidationError } from "@/lib/sources/types";

describe("goodreadsProvider", () => {
  it("matches supported Goodreads hostnames", () => {
    expect(
      goodreadsProvider.matchesHost(
        new URL("https://www.goodreads.com/book/show/54493401-project-hail-mary"),
      ),
    ).toBe(true);
    expect(
      goodreadsProvider.matchesHost(
        new URL("https://goodreads.com/book/show/54493401"),
      ),
    ).toBe(true);
    expect(
      goodreadsProvider.matchesHost(
        new URL("https://m.goodreads.com/book/show/54493401.Project_Hail_Mary"),
      ),
    ).toBe(true);
    expect(
      goodreadsProvider.matchesHost(new URL("https://example.com/book/show/1")),
    ).toBe(false);
  });

  it("normalizes /book/show and /book/isbn URLs and rejects non-book pages", () => {
    expect(
      goodreadsProvider.parseUrl(
        new URL(
          "https://www.goodreads.com/book/show/54493401-project-hail-mary?from_search=true",
        ),
      ),
    ).toEqual({
      bookId: "54493401",
      normalizedUrl: "https://www.goodreads.com/book/show/54493401",
    });

    expect(
      goodreadsProvider.parseUrl(
        new URL("https://m.goodreads.com/book/show/54493401.Project_Hail_Mary"),
      ),
    ).toEqual({
      bookId: "54493401",
      normalizedUrl: "https://www.goodreads.com/book/show/54493401",
    });

    expect(
      goodreadsProvider.parseUrl(
        new URL("https://www.goodreads.com/book/isbn/978-0-593-13520-4"),
      ),
    ).toEqual({
      bookId: "isbn-9780593135204",
      normalizedUrl: "https://www.goodreads.com/book/isbn/9780593135204",
    });

    expect(() =>
      goodreadsProvider.parseUrl(
        new URL("https://www.goodreads.com/author/show/6540057.Andy_Weir"),
      ),
    ).toThrow(SourceValidationError);
  });

  it("parses Goodreads JSON-LD and OpenGraph metadata cleanly", () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Project Hail Mary by Andy Weir | Goodreads</title>
          <meta property="og:title" content="Project Hail Mary" />
          <meta property="og:description" content="Read 142k reviews from the world's largest community for readers. Ryland Grace is the sole survivor on a desperate, last-chance mission." />
          <meta property="og:image" content="https://images-na.ssl-images-amazon.com/images/phm.jpg" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Book",
              "name": "Project Hail Mary",
              "image": "https://images-na.ssl-images-amazon.com/images/phm.jpg",
              "numberOfPages": 476,
              "isbn": "9780593135204",
              "author": [
                { "@type": "Person", "name": "Andy Weir" }
              ]
            }
          </script>
        </head>
        <body>
          <div>First published May 4, 2021</div>
        </body>
      </html>
    `;

    const parsed = parseGoodreadsHtml(html, {
      bookId: "54493401",
      normalizedUrl: "https://www.goodreads.com/book/show/54493401",
    });

    expect(parsed).toEqual({
      source: "goodreads",
      sourceName: "Goodreads",
      sourceUrl: "https://www.goodreads.com/book/show/54493401",
      sourceBookId: "54493401",
      title: "Project Hail Mary",
      authors: ["Andy Weir"],
      description:
        "Ryland Grace is the sole survivor on a desperate, last-chance mission.",
      coverUrl: "https://images-na.ssl-images-amazon.com/images/phm.jpg",
      isbn: "9780593135204",
      pages: 476,
      publishedYear: 2021,
      metadataOrigin: "page",
    });
  });

  it("parses Goodreads mobile share text and falls back on HTTP errors", async () => {
    expect(
      parseGoodreadsTitleLine(
        "Check out this book on Goodreads: Tomorrow, and Tomorrow, and Tomorrow by Gabrielle Zevin https://www.goodreads.com/book/show/58784475",
      ),
    ).toEqual({
      title: "Tomorrow, and Tomorrow, and Tomorrow",
      authors: ["Gabrielle Zevin"],
    });

    const mockFetch: typeof fetch = async () =>
      new Response("Too Many Requests", { status: 429 });

    const book = await goodreadsProvider.lookup(
      {
        bookId: "58784475",
        normalizedUrl: "https://www.goodreads.com/book/show/58784475",
      },
      {
        shareText:
          "Check out this book on Goodreads: Tomorrow, and Tomorrow, and Tomorrow https://www.goodreads.com/book/show/58784475",
        fetchImpl: mockFetch,
      },
    );

    expect(book.title).toBe("Tomorrow, and Tomorrow, and Tomorrow");
    expect(book.metadataOrigin).toBe("share-fallback");
    expect(book.warning).toContain("HTTP 429");
  });

  it("strips series annotations from Goodreads titles and preserves series metadata", () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>The Way of Kings (The Stormlight Archive, #1) by Brandon Sanderson | Goodreads</title>
          <meta property="og:title" content="The Way of Kings (The Stormlight Archive, #1)" />
          <script type="application/ld+json">
            {
              "@type": "Book",
              "name": "The Way of Kings (The Stormlight Archive, #1)",
              "author": [{ "@type": "Person", "name": "Brandon Sanderson" }]
            }
          </script>
        </head>
      </html>
    `;

    const parsed = parseGoodreadsHtml(html, {
      bookId: "7235533",
      normalizedUrl: "https://www.goodreads.com/book/show/7235533",
    });

    expect(parsed?.title).toBe("The Way of Kings");
    expect(parsed?.series).toBe("The Stormlight Archive, #1");
    expect(parsed?.authors).toEqual(["Brandon Sanderson"]);
  });
});
