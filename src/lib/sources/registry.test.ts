import { describe, expect, it } from "vitest";
import { lookupSharedBook } from "@/lib/sources/registry";

describe("lookupSharedBook", () => {
  it("returns MISSING_URL when no URL is supplied", async () => {
    const result = await lookupSharedBook({ text: "hello world" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("MISSING_URL");
      expect(result.supportedSources.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("returns UNSUPPORTED_SOURCE for domains not yet supported", async () => {
    const result = await lookupSharedBook({
      url: "https://example.com/book/54493401",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("UNSUPPORTED_SOURCE");
      expect(result.error).toContain("example.com");
    }
  });

  it("parses StoryGraph HTML and enriches with OverDrive Thunder match", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("app.thestorygraph.com/books/")) {
        return new Response(
          `<html><head>
            <meta property="og:title" content="Project Hail Mary by Andy Weir | The StoryGraph" />
            <meta property="og:image" content="https://cdn.thestorygraph.com/phm.jpg" />
          </head></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }

      if (url.includes("thunder.api.overdrive.com")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "5662538",
                title: "Project Hail Mary",
                firstCreatorName: "Andy Weir",
                type: { id: "ebook", name: "eBook" },
                isOwned: true,
                isAvailable: true,
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response("Not Found", { status: 404 });
    };

    const result = await lookupSharedBook(
      {
        text: "https://app.thestorygraph.com/books/phm-uuid-1234",
        librarySlug: "nypl",
      },
      { fetchImpl: mockFetch },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.book.source).toBe("storygraph");
      expect(result.book.title).toBe("Project Hail Mary");
      expect(result.book.authors).toEqual(["Andy Weir"]);
      expect(result.suggestedQuery).toBe("Project Hail Mary Andy Weir");
      expect(result.libbyMatch?.titleId).toBe("5662538");
      expect(result.libbyMatch?.shareUrl).toBe(
        "https://share.libbyapp.com/title/5662538",
      );
    }
  });

  it("parses Goodreads book links end-to-end", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("www.goodreads.com/book/show/54493401")) {
        return new Response(
          `<html><head>
            <title>Project Hail Mary by Andy Weir | Goodreads</title>
            <meta property="og:title" content="Project Hail Mary" />
            <meta property="books:isbn" content="9780593135204" />
          </head></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const result = await lookupSharedBook(
      {
        text: "Check out this book on Goodreads: Project Hail Mary https://www.goodreads.com/book/show/54493401-project-hail-mary",
      },
      { fetchImpl: mockFetch },
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.book.source).toBe("goodreads");
      expect(result.book.title).toBe("Project Hail Mary");
      expect(result.book.authors).toEqual(["Andy Weir"]);
      expect(result.book.isbn).toBe("9780593135204");
      expect(result.suggestedQuery).toBe("Project Hail Mary Andy Weir");
    }
  });
});
