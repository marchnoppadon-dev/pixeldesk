import { fetchMovieBundle, fetchNowPlaying } from "./tmdb";
import { isUntranslatedTitle } from "./quality";

/**
 * Data for /streaming-release: movies now in Thai cinemas and when they reach streaming.
 * Everything shown as fact comes from TMDB (release dates, Thai watch providers, which
 * TMDB sources from JustWatch). The streaming window is shown separately and labelled
 * as an estimate.
 */

export interface StreamingWindowMovie {
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  posterPath: string | null;
  overview: string;
  popularity: number;
  theatricalTH: string | null; // ISO date
  digitalDate: { date: string; country: string } | null;
  streamingNow: string[]; // Thai subscription platforms (flatrate) right now
  likelyPlatform: string | null;
  likelyReason: string | null;
  estimateFrom: string | null; // ISO date
  estimateTo: string | null;
}

// Studio → where its films usually land in Thailand. Only studios that own their service.
// TMDB company ids (checked on themoviedb.org 17 Dec 2026).
const STUDIO_HOMES: { ids: number[]; platform: string; studio: string }[] = [
  // Warner Bros. Pictures, New Line, DC Films, DC Entertainment, DC Studios
  { ids: [174, 12, 128064, 9993, 184898], platform: "HBO Max", studio: "Warner Bros." },
  // Walt Disney Pictures, Marvel Studios, Pixar, Lucasfilm, 20th Century Studios, Disney Animation
  { ids: [2, 420, 3, 1, 127928, 6125], platform: "Disney+ Hotstar", studio: "Disney" },
  { ids: [178464], platform: "Netflix", studio: "Netflix" },
];
// Columbia / Sony Pictures co-productions (e.g. Spider-Man) follow Sony's own deals: no guess.
const SONY_IDS = [5, 34];

const DAY = 24 * 3600 * 1000;
// Typical theatrical-to-subscription gap for big studio films: roughly 45–90 days.
const WINDOW_MIN_DAYS = 45;
const WINDOW_MAX_DAYS = 90;

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);
}

interface ReleaseDateEntry {
  iso_3166_1: string;
  release_dates: { type: number; release_date: string }[];
}

function theatricalInThailand(releaseDates: { results?: ReleaseDateEntry[] } | null): string | null {
  const th = releaseDates?.results?.find((r) => r.iso_3166_1 === "TH");
  const dates = (th?.release_dates ?? [])
    .filter((d) => d.type === 2 || d.type === 3)
    .map((d) => d.release_date.slice(0, 10))
    .sort();
  return dates[0] ?? null;
}

/** First digital (buy/rent) release date, Thailand first, then US. */
function digitalRelease(releaseDates: { results?: ReleaseDateEntry[] } | null): { date: string; country: string } | null {
  for (const country of ["TH", "US"]) {
    const entry = releaseDates?.results?.find((r) => r.iso_3166_1 === country);
    const d = (entry?.release_dates ?? []).filter((x) => x.type === 4).map((x) => x.release_date.slice(0, 10)).sort()[0];
    if (d) return { date: d, country: country === "TH" ? "ไทย" : "สหรัฐฯ" };
  }
  return null;
}

export async function getStreamingWindowMovies(limit = 24): Promise<StreamingWindowMovie[]> {
  const pages = await Promise.allSettled([fetchNowPlaying(1), fetchNowPlaying(2)]);
  const seen = new Set<number>();
  const base: { id: number; popularity: number }[] = [];
  for (const p of pages) {
    if (p.status !== "fulfilled") continue;
    for (const m of p.value.results ?? []) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      base.push({ id: m.id, popularity: m.popularity ?? 0 });
    }
  }
  base.sort((a, b) => b.popularity - a.popularity);

  const bundles = await Promise.allSettled(base.slice(0, limit + 8).map((m) => fetchMovieBundle(m.id)));
  const out: StreamingWindowMovie[] = [];
  bundles.forEach((b, i) => {
    if (b.status !== "fulfilled") return;
    const { detail, releaseDates, watchProviders } = b.value;
    const theatricalTH = theatricalInThailand(releaseDates) ?? (detail.release_date || null);
    if (!theatricalTH) return;
    // Skip old re-releases: only films that opened within the last ~5 months or are about to.
    if (Date.now() - Date.parse(theatricalTH) > 150 * DAY) return;
    // Re-releases of old classics (original premiere over ~18 months ago) aren't "new in cinemas".
    if (detail.release_date && Date.now() - Date.parse(detail.release_date) > 540 * DAY) return;

    const streamingNow: string[] = (watchProviders?.results?.TH?.flatrate ?? []).map(
      (p: { provider_name: string }) => p.provider_name
    );
    const companyIds: number[] = (detail.production_companies ?? []).map((c: { id: number }) => c.id);
    const isSony = companyIds.some((id) => SONY_IDS.includes(id));
    const home = isSony ? undefined : STUDIO_HOMES.find((s) => s.ids.some((id) => companyIds.includes(id)));

    // TMDB falls back to the native-script title when there is no Thai one. Keep Latin
    // originals; drop films only titled in another script (niche releases, unreadable here).
    let title: string = detail.title || detail.original_title;
    if (isUntranslatedTitle(title)) {
      if (detail.original_title && !isUntranslatedTitle(detail.original_title)) title = detail.original_title;
      else return;
    }

    out.push({
      tmdbId: detail.id,
      title,
      originalTitle: detail.original_title && detail.original_title !== title && !isUntranslatedTitle(detail.original_title)
        ? detail.original_title
        : null,
      posterPath: detail.poster_path ?? null,
      overview: detail.overview ?? "",
      popularity: base[i].popularity,
      theatricalTH,
      digitalDate: digitalRelease(releaseDates),
      streamingNow,
      likelyPlatform: home?.platform ?? null,
      likelyReason: home ? `เป็นหนังของค่าย ${home.studio}` : null,
      estimateFrom: addDays(theatricalTH, WINDOW_MIN_DAYS),
      estimateTo: addDays(theatricalTH, WINDOW_MAX_DAYS),
    });
  });
  return out.slice(0, limit);
}
