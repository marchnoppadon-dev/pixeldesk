import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "../../../../../lib/admin-auth";
import { importOrRetryMovie } from "../../../../../lib/movie-pipeline";

export const maxDuration = 300;

/** POST { tmdbId } — import a movie from TMDB, or retry its AI review if stuck in draft. */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const tmdbId = Number(body?.tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return NextResponse.json({ error: "tmdbId ไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    return NextResponse.json(await importOrRetryMovie(tmdbId));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "unknown error" }, { status: 500 });
  }
}
