import { NextResponse } from "next/server";
import { listSupportedSources } from "@/lib/sources/registry";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "Share2Libby",
    supportedSources: listSupportedSources().map((s) => s.id),
  });
}
