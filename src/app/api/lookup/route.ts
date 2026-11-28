import { NextResponse } from "next/server";
import { z } from "zod";
import { lookupSharedBook } from "@/lib/sources/registry";

const lookupRequestSchema = z.object({
  url: z.string().max(2048).optional(),
  text: z.string().max(4096).optional(),
  title: z.string().max(512).optional(),
  librarySlug: z.string().max(256).optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "INVALID_URL", error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = lookupRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_URL",
        error: "Invalid request payload.",
      },
      { status: 400 },
    );
  }

  const result = await lookupSharedBook(parsed.data);
  if (!result.ok) {
    const status =
      result.code === "MISSING_URL" ||
      result.code === "INVALID_URL" ||
      result.code === "UNSUPPORTED_SOURCE" ||
      result.code === "UNSUPPORTED_PAGE"
        ? 422
        : 502;
    return NextResponse.json(result, { status });
  }

  return NextResponse.json(result, { status: 200 });
}
