import { Share2LibbyApp } from "@/components/share2libby-app";
import { listSupportedSources } from "@/lib/sources/registry";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const defaultLibrarySlug =
    process.env.DEFAULT_LIBBY_LIBRARY ||
    process.env.NEXT_PUBLIC_DEFAULT_LIBBY_LIBRARY ||
    "";

  return (
    <Share2LibbyApp
      supportedSources={listSupportedSources()}
      defaultLibrarySlug={defaultLibrarySlug}
    />
  );
}
