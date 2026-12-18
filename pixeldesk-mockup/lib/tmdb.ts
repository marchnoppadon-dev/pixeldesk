import { config } from "dotenv";
config({ path: ".env.local" });

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_API_KEY = process.env.TMDB_API_KEY!;

async function tmdbFetch(path: string, params: Record<string, string> = {}) {
  const url = new URL(`${TMDB_BASE}${path}`);
  url.searchParams.set("language", "th-TH");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TMDB_API_KEY}` },
  });
  if (!res.ok) {
    throw new Error(`TMDB ${path} failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export interface TmdbMovieBundle {
  detail: any;
  credits: any;
  releaseDates: any;
  videos: any;
  watchProviders: any;
  similar: any;
}

export async function fetchMovieBundle(tmdbId: number): Promise<TmdbMovieBundle> {
  const detail = await tmdbFetch(`/movie/${tmdbId}`, {
    append_to_response: "credits,release_dates,videos,watch/providers,similar",
  });

  return {
    detail,
    credits: detail.credits,
    releaseDates: detail.release_dates,
    videos: detail.videos,
    watchProviders: detail["watch/providers"],
    similar: detail.similar,
  };
}

/** Data for a movie pinned to the homepage hero that may not be in our database yet. */
export async function fetchHeroMovie(tmdbId: number) {
  const d = await tmdbFetch(`/movie/${tmdbId}`, {
    append_to_response: "videos",
    include_video_language: "th,en,null",
  });
  const vids: { site: string; type: string; key: string; iso_639_1: string | null; official?: boolean }[] =
    d.videos?.results ?? [];
  const trailers = vids.filter((v) => v.site === "YouTube" && v.type === "Trailer");
  const trailer =
    trailers.find((v) => v.iso_639_1 === "th") ?? trailers.find((v) => v.official) ?? trailers[0] ?? null;
  return {
    title_th: (d.title as string) || (d.original_title as string),
    title_original: d.original_title as string,
    overview: (d.overview as string) || "",
    backdrop_path: (d.backdrop_path as string | null) ?? null,
    vote_average: (d.vote_average as number | null) ?? null,
    trailer_youtube_key: trailer?.key ?? null,
    genres: ((d.genres ?? []) as { name: string }[]).map((g) => g.name),
  };
}

/** English title from TMDB, used for Latin URL slugs when the original title isn't Latin. */
export async function fetchEnglishTitle(tmdbId: number): Promise<string | null> {
  try {
    const detail = await tmdbFetch(`/movie/${tmdbId}`, { language: "en-US" });
    return detail.title ?? null;
  } catch {
    return null;
  }
}

/** Cast names in English (TMDB returns native-script names for Korean/Chinese casts in th-TH). */
export async function fetchEnglishCastNames(tmdbId: number): Promise<Map<number, string>> {
  try {
    const credits = await tmdbFetch(`/movie/${tmdbId}/credits`, { language: "en-US" });
    return new Map((credits.cast ?? []).map((c: { id: number; name: string }) => [c.id, c.name]));
  } catch {
    return new Map();
  }
}

export function extractThaiCertification(releaseDates: any): string | null {
  const thEntry = releaseDates?.results?.find((r: any) => r.iso_3166_1 === "TH");
  const cert = thEntry?.release_dates?.find((d: any) => d.certification)?.certification;
  return cert || null;
}

export function extractTrailerKey(videos: any): string | null {
  const trailer = videos?.results?.find(
    (v: any) => v.site === "YouTube" && v.type === "Trailer"
  );
  return trailer?.key || null;
}

export function extractThaiProviders(watchProviders: any): number[] {
  const thFlatrate = watchProviders?.results?.TH?.flatrate || [];
  return thFlatrate.map((p: any) => p.provider_id);
}

export async function fetchNowPlaying(page = 1) {
  return tmdbFetch("/movie/now_playing", { page: String(page), region: "TH" });
}

export async function fetchMoviesByProvider(providerId: number, page = 1) {
  return tmdbFetch("/discover/movie", {
    watch_region: "TH",
    with_watch_providers: String(providerId),
    watch_monetization_types: "flatrate",
    sort_by: "popularity.desc",
    page: String(page),
  });
}