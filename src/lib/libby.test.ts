import { describe, expect, it } from "vitest";
import { isBlockedHostname } from "@/lib/fetcher";
import {
  buildLibbySearchUrl,
  buildLibbyTitleUrl,
  buildSuggestedQuery,
  normalizeLibrarySlug,
} from "@/lib/libby";

describe("libby helpers", () => {
  it("normalizes plain slugs and full libbyapp.com URLs", () => {
    expect(normalizeLibrarySlug("NYPL")).toBe("nypl");
    expect(normalizeLibrarySlug("https://libbyapp.com/library/dclibrary")).toBe(
      "dclibrary",
    );
    expect(
      normalizeLibrarySlug(
        "https://libbyapp.com/search/lapl/search/query-dune/page-1",
      ),
    ).toBe("lapl");
    expect(normalizeLibrarySlug("   ")).toBe("");
  });

  it("builds standard, deep, and fallback Libby search URLs", () => {
    expect(buildLibbySearchUrl("Project Hail Mary Andy Weir", "nypl")).toBe(
      "https://libbyapp.com/search/nypl/search/query-Project%20Hail%20Mary%20Andy%20Weir/page-1",
    );
    expect(
      buildLibbySearchUrl("Project Hail Mary", "nypl", { deep: true }),
    ).toBe(
      "https://libbyapp.com/search/nypl/search/scope-deep/query-Project%20Hail%20Mary/page-1",
    );
    expect(buildLibbySearchUrl("Project Hail Mary")).toBe(
      "https://libbyapp.com/search/deep/query-Project%20Hail%20Mary/page-1",
    );
  });

  it("builds direct Libby title URLs for native app deep-linking", () => {
    expect(buildLibbyTitleUrl("5662538", "nypl")).toBe(
      "https://libbyapp.com/library/nypl/everything/page-1/5662538",
    );
    expect(buildLibbyTitleUrl("5662538")).toBe(
      "https://share.libbyapp.com/title/5662538",
    );
  });

  it("builds suggested query from title and primary author and strips series tags", () => {
    expect(
      buildSuggestedQuery({ title: "Dune", authors: ["Frank Herbert"] }),
    ).toBe("Dune Frank Herbert");
    expect(
      buildSuggestedQuery({
        title: "The Way of Kings (The Stormlight Archive, #1)",
        authors: ["Brandon Sanderson"],
      }),
    ).toBe("The Way of Kings Brandon Sanderson");
    expect(
      buildSuggestedQuery({
        title: "Dune (Dune Chronicles, Book 1) (Unabridged)",
        authors: ["Frank Herbert"],
      }),
    ).toBe("Dune Frank Herbert");
    expect(buildSuggestedQuery({ title: "Dune", authors: [] })).toBe("Dune");
  });
});

describe("isBlockedHostname", () => {
  it("blocks localhost and private RFC1918 networks", () => {
    expect(isBlockedHostname("localhost")).toBe(true);
    expect(isBlockedHostname("127.0.0.1")).toBe(true);
    expect(isBlockedHostname("10.0.0.5")).toBe(true);
    expect(isBlockedHostname("192.168.1.10")).toBe(true);
    expect(isBlockedHostname("172.16.0.1")).toBe(true);
    expect(isBlockedHostname("app.thestorygraph.com")).toBe(false);
  });
});
