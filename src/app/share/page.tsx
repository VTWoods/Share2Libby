import { Share2LibbyApp } from "@/components/share2libby-app";
import { listSupportedSources } from "@/lib/sources/registry";

export const dynamic = "force-dynamic";

interface SharePageProps {
  searchParams: Promise<{
    share_title?: string | string[];
    share_text?: string | string[];
    share_url?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function SharePage({ searchParams }: SharePageProps) {
  const params = await searchParams;
  const defaultLibrarySlug =
    process.env.DEFAULT_LIBBY_LIBRARY ||
    process.env.NEXT_PUBLIC_DEFAULT_LIBBY_LIBRARY ||
    "";

  return (
    <Share2LibbyApp
      supportedSources={listSupportedSources()}
      defaultLibrarySlug={defaultLibrarySlug}
      initialShare={{
        title: firstParam(params.share_title),
        text: firstParam(params.share_text),
        url: firstParam(params.share_url),
      }}
    />
  );
}
