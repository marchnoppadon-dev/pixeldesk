import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { supabase } from "../../../lib/supabase";
import { tmdbIdFromSlug } from "../../../lib/slug";
import { isIndexable } from "../../../lib/quality";

// ISR: render each review on first visit, then serve it from cache and refresh hourly.
export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

const SITE_URL = "https://pixeldeskth.com";

const COLORS = {
  bg: "#13090f",
  surf: "#1f1419",
  card: "#1f1419",
  cardBorder: "#3d2a35",
  accent: "#ff7a5c",
  text: "#f5f0e8",
  muted: "#b8a8b8",
};

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

interface Provider {
  id: number;
  name: string;
  slug: string;
}

interface MovieDetail {
  id: string;
  slug: string;
  title_th: string;
  title_original: string | null;
  poster_path: string | null;
  release_date: string | null;
  runtime: number | null;
  vote_average: number | null;
  vote_count: number | null;
  certification_th: string | null;
  trailer_youtube_key: string | null;
  updated_at: string | null;
  created_at: string | null;
  ai_content: {
    meta_title: string | null;
    meta_description: string | null;
    review_body: string | null;
    pros_cons: { pros: string[]; cons: string[] } | null;
    faq: { question: string; answer: string }[] | null;
  } | null;
  movie_cast: { name: string; character: string | null; billing_order: number }[];
  movie_providers: { is_active: boolean | null; providers: Provider | null }[];
  movie_genres: { genres: { name_th: string | null } | null }[];
}

/** Shape of a joined `movies(...)` row; Supabase types it loosely. */
interface MovieRow extends MovieCard {
  status: string | null;
  popularity?: number | null;
}

interface MovieCard {
  slug: string;
  title_th: string;
  poster_path: string | null;
  vote_average: number | null;
}

// cache() dedupes the query between generateMetadata and the page render.
const getMovie = cache(async function getMovie(slug: string): Promise<MovieDetail | null> {
  const { data, error } = await supabase
    .from("movies")
    .select(
      `id, slug, title_th, title_original, poster_path, release_date, runtime,
       vote_average, vote_count, certification_th, trailer_youtube_key, updated_at, created_at,
       ai_content(meta_title, meta_description, review_body, pros_cons, faq),
       movie_cast(name, character, billing_order),
       movie_providers(is_active, providers(id, name, slug)),
       movie_genres(genres(name_th))`
    )
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error || !data) return null;

  return {
    ...data,
    ai_content: Array.isArray(data.ai_content) ? data.ai_content[0] ?? null : data.ai_content,
  } as unknown as MovieDetail;
});

// Old URLs (e.g. /movies/movie-766319) resolve by their TMDB id to the current slug.
const getCurrentSlug = cache(async function getCurrentSlug(slug: string): Promise<string | null> {
  const tmdbId = tmdbIdFromSlug(slug);
  if (tmdbId === null) return null;
  const { data } = await supabase
    .from("movies")
    .select("slug")
    .eq("tmdb_id", tmdbId)
    .eq("status", "published")
    .maybeSingle();
  return data && data.slug !== slug ? data.slug : null;
});

function activeProviders(movie: MovieDetail): Provider[] {
  return movie.movie_providers
    .filter((mp) => mp.is_active !== false)
    .map((mp) => mp.providers)
    .filter((p): p is Provider => !!p)
    .filter((p, i, all) => all.findIndex((q) => q.slug === p.slug) === i);
}

function uniquePublished(rows: (MovieRow | null | undefined)[], excludeSlug: string, limit: number): MovieCard[] {
  const seen = new Set<string>([excludeSlug]);
  const out: MovieCard[] = [];
  for (const m of rows) {
    if (!m || m.status !== "published" || seen.has(m.slug)) continue;
    seen.add(m.slug);
    out.push(m);
    if (out.length >= limit) break;
  }
  return out;
}

async function getSimilarMovies(movie: MovieDetail): Promise<MovieCard[]> {
  const { data: genreRows } = await supabase.from("movie_genres").select("genre_id").eq("movie_id", movie.id);
  const genreIds = (genreRows ?? []).map((g) => g.genre_id);
  if (genreIds.length === 0) return [];

  const { data } = await supabase
    .from("movie_genres")
    .select("movie_id, movies(slug, title_th, poster_path, vote_average, status, popularity)")
    .in("genre_id", genreIds)
    .neq("movie_id", movie.id)
    .limit(200);

  // Rank by how many genres a movie shares with this one, then by popularity.
  const score = new Map<string, { m: MovieRow; shared: number }>();
  for (const row of (data ?? []) as unknown as { movies: MovieRow | null }[]) {
    const m = row.movies;
    if (!m) continue;
    const cur = score.get(m.slug);
    score.set(m.slug, { m, shared: (cur?.shared ?? 0) + 1 });
  }
  const ranked = [...score.values()]
    .sort((a, b) => b.shared - a.shared || (b.m.popularity ?? 0) - (a.m.popularity ?? 0))
    .map((x) => x.m);
  return uniquePublished(ranked, movie.slug, 8);
}

async function getMoreOnProvider(provider: Provider | undefined, excludeSlug: string): Promise<MovieCard[]> {
  if (!provider) return [];
  const { data } = await supabase
    .from("movie_providers")
    .select("movies(slug, title_th, poster_path, vote_average, status)")
    .eq("provider_id", provider.id)
    .eq("is_active", true)
    .limit(30);
  return uniquePublished(
    ((data ?? []) as unknown as { movies: MovieRow | null }[]).map((r) => r.movies),
    excludeSlug,
    8
  );
}

async function getTrackedProviders(): Promise<string[]> {
  const { data } = await supabase.from("providers").select("name").order("name");
  return (data ?? []).map((p) => p.name.toUpperCase());
}

function thaiDate(iso: string | null): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return `${d} ${TH_MONTHS[m - 1]} ${y}`;
}

/** Released within the last year (or not yet): the "when will it stream" note applies. */
function isRecent(iso: string | null): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return !Number.isNaN(t) && Date.now() - t < 365 * 24 * 3600 * 1000;
}

/** "ชื่อไทย (Original)" unless the Thai title already carries the original name. */
function fullTitle(movie: MovieDetail): string {
  const orig = movie.title_original;
  if (!orig || orig === movie.title_th || movie.title_th.includes(orig)) return movie.title_th;
  return `${movie.title_th} (${orig})`;
}

function clip(s: string, max: number): string {
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const movie = await getMovie(slug);
  if (!movie) return {};

  const providers = activeProviders(movie);
  const names = providers.map((p) => p.name.toUpperCase());
  const year = movie.release_date?.slice(0, 4);
  const aiDescription = movie.ai_content?.meta_description ?? "";

  // People search "<movie> ดูได้ที่ไหน" far more than "รีวิว <movie>", and big Thai sites
  // own the review queries. Lead with where-to-watch when we actually know the answer.
  // The layout appends " | pixeldeskth" (14 chars); keep the whole title near 70 so
  // Google doesn't cut it.
  const title = providers.length
    ? clip(
        [
          `${fullTitle(movie)} ดูได้ที่ไหน? ${names.join(", ")} + รีวิว`,
          `${fullTitle(movie)} ดูได้ที่ไหน? ${names.join(", ")}`,
          `${movie.title_th} ดูได้ที่ไหน? ${names.join(", ")}`,
        ].find((t) => t.length <= 56) ?? `${movie.title_th} ดูได้ที่ไหน? ${names[0]}`,
        56
      )
    : clip(movie.ai_content?.meta_title ?? `รีวิว ${fullTitle(movie)}${year ? ` (${year})` : ""}`, 56);
  const description = providers.length
    ? clip(`${movie.title_th} ดูได้ที่ ${names.join(", ")} ในไทย ${aiDescription}`, 155)
    : aiDescription ? clip(aiDescription, 155) : undefined;
  const path = `/movies/${movie.slug}`;

  const indexable = isIndexable({
    title_th: movie.title_th,
    vote_average: movie.vote_average,
    review_body: movie.ai_content?.review_body,
  });

  return {
    title,
    description,
    alternates: { canonical: path },
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: {
      type: "article",
      publishedTime: movie.created_at ?? undefined,
      modifiedTime: movie.updated_at ?? undefined,
      locale: "th_TH",
      siteName: "pixeldeskth",
      url: path,
      title,
      description,
      images: movie.poster_path
        ? [{ url: `https://image.tmdb.org/t/p/w780${movie.poster_path}`, alt: movie.title_th }]
        : ["/logo.png"],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [movie.poster_path ? `https://image.tmdb.org/t/p/w780${movie.poster_path}` : "/logo.png"],
    },
  };
}

const h2Style = { fontSize: 17, fontWeight: 700, color: "#fff", margin: "0 0 12px", lineHeight: 1.5 } as const;
const sectionStyle = { marginBottom: "1.75rem" } as const;

function CardGrid({ movies }: { movies: MovieCard[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))", gap: 10 }}>
      {movies.map((m) => (
        <Link
          key={m.slug}
          href={`/movies/${m.slug}`}
          className="pd-card"
          style={{ background: COLORS.surf, border: "1px solid " + COLORS.cardBorder, borderRadius: 6, textDecoration: "none", overflow: "hidden" }}
        >
          <div className="pd-card-poster" style={{ height: 150, background: "rgba(0,0,0,0.2)", overflow: "hidden" }}>
            {m.poster_path && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`https://image.tmdb.org/t/p/w200${m.poster_path}`}
                alt={m.title_th}
                loading="lazy"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            )}
          </div>
          <div style={{ padding: 8 }}>
            <p style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, margin: "0 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {m.title_th}
            </p>
            {!!m.vote_average && m.vote_average > 0 && (
              <span style={{ color: COLORS.accent, fontSize: 11 }}>★ {Number(m.vote_average).toFixed(1)}</span>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}

export default async function MovieDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const movie = await getMovie(slug);
  if (!movie) {
    const current = await getCurrentSlug(slug);
    if (current) permanentRedirect(`/movies/${current}`);
    notFound();
  }

  const providers = activeProviders(movie);
  const primaryProvider = providers[0];
  const [similar, moreOnProvider, tracked] = await Promise.all([
    getSimilarMovies(movie),
    getMoreOnProvider(primaryProvider, movie.slug),
    providers.length ? Promise.resolve([] as string[]) : getTrackedProviders(),
  ]);

  const cast = [...movie.movie_cast].sort((a, b) => a.billing_order - b.billing_order);
  const genres = movie.movie_genres.map((g) => g.genres?.name_th).filter((g): g is string => !!g);
  const releaseYear = movie.release_date ? movie.release_date.slice(0, 4) : null;
  const trailerUrl = movie.trailer_youtube_key ? "https://www.youtube.com/watch?v=" + movie.trailer_youtube_key : null;
  const pageUrl = `${SITE_URL}/movies/${movie.slug}`;
  const ai = movie.ai_content;
  const updated = thaiDate(movie.updated_at);
  const providerNames = providers.map((p) => p.name.toUpperCase());
  const h1Text = providers.length ? `${fullTitle(movie)} ดูได้ที่ไหน + รีวิว` : `รีวิว ${fullTitle(movie)}`;

  // No aggregateRating: the only score we have is TMDB's community vote, and Google's
  // review-snippet policy forbids marking up ratings that weren't collected on this site.
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Movie",
        "@id": `${pageUrl}#movie`,
        name: movie.title_th,
        alternateName: movie.title_original && movie.title_original !== movie.title_th ? movie.title_original : undefined,
        url: pageUrl,
        image: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : undefined,
        dateCreated: movie.release_date ?? undefined,
        duration: movie.runtime ? `PT${movie.runtime}M` : undefined,
        contentRating: movie.certification_th ?? undefined,
        genre: genres.length ? genres : undefined,
        actor: cast.length ? cast.slice(0, 6).map((c) => ({ "@type": "Person", name: c.name })) : undefined,
      },
      // The review is marked up as an Article about the Movie, not as a nested Review:
      // Google's Review snippet requires a reviewRating, and we don't score films.
      {
        "@type": "Article",
        "@id": `${pageUrl}#article`,
        headline: h1Text,
        description: ai?.meta_description ?? undefined,
        image: movie.poster_path ? `https://image.tmdb.org/t/p/w780${movie.poster_path}` : undefined,
        datePublished: movie.created_at ?? movie.updated_at ?? undefined,
        dateModified: movie.updated_at ?? movie.created_at ?? undefined,
        inLanguage: "th",
        mainEntityOfPage: pageUrl,
        about: { "@id": `${pageUrl}#movie` },
        author: { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: "pixeldesk", url: `${SITE_URL}/about` },
        publisher: { "@id": `${SITE_URL}/#org` },
        isPartOf: { "@id": `${SITE_URL}/#website` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "หน้าแรก", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "รีวิวหนัง", item: `${SITE_URL}/movies` },
          { "@type": "ListItem", position: 3, name: movie.title_th, item: pageUrl },
        ],
      },
    ],
  };

  const facts: [string, React.ReactNode][] = [
    ["ชื่อภาษาไทย", movie.title_th],
    ...(movie.title_original && movie.title_original !== movie.title_th
      ? ([["ชื่อต้นฉบับ", movie.title_original]] as [string, string][])
      : []),
    ["วันที่ออกฉาย", thaiDate(movie.release_date) ?? "-"],
    ["ความยาว", movie.runtime ? `${movie.runtime} นาที (${Math.floor(movie.runtime / 60)} ชม. ${movie.runtime % 60} นาที)` : "-"],
    ["เรตในไทย", movie.certification_th ?? "ไม่ระบุ"],
    ["แนวหนัง", genres.length ? genres.join(", ") : "-"],
    [
      "คะแนน TMDB",
      movie.vote_average && movie.vote_average > 0
        ? `${movie.vote_average.toFixed(1)}/10${movie.vote_count ? ` จาก ${movie.vote_count.toLocaleString("th-TH")} โหวต` : ""}`
        : "ยังไม่มีคะแนน",
    ],
    [
      "ดูได้ที่",
      providers.length ? (
        <>
          {providers.map((p, i) => (
            <span key={p.slug}>
              {i > 0 && ", "}
              <Link href={`/platforms/${p.slug}`} style={{ color: COLORS.accent }}>
                {p.name.toUpperCase()}
              </Link>
            </span>
          ))}
        </>
      ) : (
        "ยังไม่พบบนแพลตฟอร์มที่เราติดตาม"
      ),
    ],
  ];

  return (
    <div style={{ background: COLORS.bg, color: COLORS.text, padding: "1.5rem", maxWidth: 960, margin: "0 auto", width: "100%" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <nav aria-label="breadcrumb" style={{ fontSize: 12, color: COLORS.muted, marginBottom: "1.5rem" }}>
        <Link href="/" style={{ color: COLORS.muted }}>หน้าแรก</Link> /{" "}
        <Link href="/movies" style={{ color: COLORS.muted }}>รีวิวหนัง</Link>
        {primaryProvider && (
          <>
            {" "}/{" "}
            <Link href={`/platforms/${primaryProvider.slug}`} style={{ color: COLORS.muted }}>
              หนัง {primaryProvider.name.toUpperCase()}
            </Link>
          </>
        )}
      </nav>

      <div
        style={{
          background: COLORS.surf,
          border: "1px solid " + COLORS.cardBorder,
          borderRadius: 10,
          padding: 18,
          display: "flex",
          gap: 16,
          marginBottom: "1.5rem",
        }}
      >
        <div style={{ width: 110, height: 160, background: "rgba(0,0,0,0.18)", borderRadius: 5, flexShrink: 0, overflow: "hidden" }}>
          {movie.poster_path && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
              alt={`โปสเตอร์ ${movie.title_th}`}
              width={110}
              height={160}
              style={{ objectFit: "cover", width: "100%", height: "100%" }}
            />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "#fff", margin: "0 0 8px", lineHeight: 1.45 }}>
            {h1Text}
          </h1>
          <p style={{ fontSize: 12, color: COLORS.muted, margin: "0 0 10px" }}>
            {releaseYear ?? "-"} · {movie.runtime ? `${movie.runtime} นาที` : "-"} · {movie.certification_th ?? "ไม่ระบุเรต"}
            {genres.length > 0 && ` · ${genres.slice(0, 3).join(" / ")}`}
          </p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {!!movie.vote_average && movie.vote_average > 0 && (
              <span style={{ color: COLORS.accent, fontSize: 13, fontWeight: 600 }}>
                ★ {movie.vote_average.toFixed(1)}/10{" "}
                <span style={{ color: COLORS.muted, fontWeight: 400, fontSize: 11 }}>(TMDB)</span>
              </span>
            )}
            {trailerUrl && (
              <a
                href={trailerUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ background: COLORS.accent, color: "#3d1006", fontSize: 11, padding: "4px 10px", borderRadius: 4, textDecoration: "none" }}
              >
                ▶ ดูเทรลเลอร์
              </a>
            )}
          </div>
          {updated && (
            <p style={{ fontSize: 11, color: COLORS.muted, margin: "10px 0 0" }}>อัปเดตข้อมูลล่าสุด {updated}</p>
          )}
        </div>
      </div>

      <section
        id="where-to-watch"
        style={{
          background: providers.length ? COLORS.accent : COLORS.surf,
          border: providers.length ? "none" : "1px solid " + COLORS.cardBorder,
          borderRadius: 10,
          padding: 16,
          marginBottom: "1.75rem",
        }}
      >
        <h2 style={{ ...h2Style, color: providers.length ? "#412a06" : "#fff", margin: "0 0 6px" }}>
          {movie.title_th} ดูได้ที่ไหน?
        </h2>
        {providers.length ? (
          <>
            <p style={{ fontSize: 14, color: "#412a06", margin: "0 0 12px", lineHeight: 1.7 }}>
              {movie.title_th} ดูได้บน <strong>{providerNames.join(", ")}</strong> ในประเทศไทย
              สมาชิกแบบรายเดือนดูได้ทันทีโดยไม่ต้องเช่าเพิ่ม
              {updated && <> (ข้อมูล ณ {updated} ตรวจกับแอปอีกครั้งก่อนดู เพราะรายการหนังเปลี่ยนได้ทุกเดือน)</>}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {providers.map((p) => (
                <Link
                  key={p.slug}
                  href={`/platforms/${p.slug}`}
                  style={{ background: "#fff", color: "#412a06", fontSize: 12, padding: "6px 14px", borderRadius: 5, textDecoration: "none" }}
                >
                  หนังอื่นบน {p.name.toUpperCase()} →
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p style={{ fontSize: 14, color: COLORS.muted, margin: 0, lineHeight: 1.7 }}>
            {updated ? `ข้อมูล ณ ${updated} ` : ""}เรายังไม่พบ {movie.title_th} บน {tracked.join(", ")} ในไทย
            {isRecent(movie.release_date) &&
              " โดยทั่วไปหนังที่เพิ่งเข้าโรงจะลงสตรีมมิ่งหลังฉายในโรงราว 1.5–4 เดือน"}{" "}
            เช็ค{" "}
            <Link href="/streaming-release" style={{ color: COLORS.accent }}>หนังโรงเข้าสตรีมมิ่งเมื่อไหร่</Link>{" "}
            หรือดู{" "}
            <Link href="/new" style={{ color: COLORS.accent }}>หนังใหม่เดือนนี้บนสตรีมมิ่ง</Link>
          </p>
        )}
      </section>
      <p style={{ fontSize: 12, color: COLORS.muted, margin: "-1rem 0 1.75rem" }}>
        เขียนรีวิวหนังเรื่องนี้อยู่?{" "}
        {/* nofollow: 155 ?movie= variants of /widget were eating crawl budget. */}
        <Link href={`/widget?movie=${movie.slug}`} rel="nofollow" style={{ color: COLORS.accent }}>
          ฝังกล่อง &quot;ดูได้ที่ไหน&quot; ในบล็อกของคุณฟรี →
        </Link>
      </p>

      <section style={sectionStyle}>
        <h2 style={h2Style}>ข้อมูลหนัง {movie.title_th}</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <tbody>
            {facts.map(([k, v]) => (
              <tr key={k} style={{ borderBottom: "1px solid " + COLORS.cardBorder }}>
                <th scope="row" style={{ textAlign: "left", fontWeight: 500, color: COLORS.muted, padding: "8px 12px 8px 0", width: 130, verticalAlign: "top" }}>
                  {k}
                </th>
                <td style={{ padding: "8px 0", lineHeight: 1.6 }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {ai?.review_body && (
        <section style={sectionStyle}>
          <h2 style={h2Style}>รีวิว {movie.title_th}</h2>
          {ai.review_body.split("\n\n").map((para, i) => (
            <p key={i} style={{ fontSize: 15, lineHeight: 1.85, margin: "0 0 1rem" }}>
              {para}
            </p>
          ))}
        </section>
      )}

      {ai?.pros_cons && (ai.pros_cons.pros?.length || ai.pros_cons.cons?.length) ? (
        <section style={sectionStyle}>
          <h2 style={h2Style}>จุดเด่นและจุดสังเกต</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <div style={{ background: COLORS.surf, borderRadius: 10, padding: 14 }}>
              <h3 style={{ fontSize: 14, color: "#5dcaa5", margin: "0 0 10px" }}>จุดเด่น</h3>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {(ai.pros_cons.pros ?? []).map((p, i) => (
                  <li key={i} style={{ fontSize: 13, margin: "0 0 6px", lineHeight: 1.6 }}>{p}</li>
                ))}
              </ul>
            </div>
            <div style={{ background: COLORS.surf, borderRadius: 10, padding: 14 }}>
              <h3 style={{ fontSize: 14, color: "#f0997b", margin: "0 0 10px" }}>จุดสังเกต</h3>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {(ai.pros_cons.cons ?? []).map((c, i) => (
                  <li key={i} style={{ fontSize: 13, margin: "0 0 6px", lineHeight: 1.6 }}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {cast.length > 0 && (
        <section style={sectionStyle}>
          <h2 style={h2Style}>นักแสดง {movie.title_th}</h2>
          <ul style={{ display: "flex", gap: 8, flexWrap: "wrap", listStyle: "none", padding: 0, margin: 0 }}>
            {cast.slice(0, 10).map((c, i) => (
              <li key={i} style={{ background: COLORS.surf, color: COLORS.text, fontSize: 12, padding: "6px 12px", borderRadius: 20 }}>
                {c.name}
                {c.character && <span style={{ color: COLORS.muted }}> รับบท {c.character}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {ai?.faq && ai.faq.length > 0 && (
        <section style={sectionStyle}>
          <h2 style={h2Style}>คำถามที่พบบ่อยเกี่ยวกับ {movie.title_th}</h2>
          <div style={{ background: COLORS.surf, borderRadius: 10, padding: 14 }}>
            {ai.faq.map((f, i) => (
              <div key={i} style={{ marginBottom: i < ai.faq!.length - 1 ? 14 : 0 }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 4px" }}>{f.question}</h3>
                <p style={{ fontSize: 13, color: COLORS.muted, margin: 0, lineHeight: 1.7 }}>{f.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section style={sectionStyle}>
          <h2 style={h2Style}>หนังแนวเดียวกับ {movie.title_th}</h2>
          <CardGrid movies={similar} />
        </section>
      )}

      {primaryProvider && moreOnProvider.length > 0 && (
        <section style={sectionStyle}>
          <h2 style={h2Style}>หนังอื่นที่ดูได้บน {primaryProvider.name.toUpperCase()}</h2>
          <CardGrid movies={moreOnProvider} />
          <p style={{ fontSize: 13, margin: "12px 0 0" }}>
            <Link href={`/platforms/${primaryProvider.slug}`} style={{ color: COLORS.accent }}>
              ดูหนัง {primaryProvider.name.toUpperCase()} ทั้งหมด →
            </Link>
          </p>
        </section>
      )}

      <p style={{ fontSize: 11, color: COLORS.muted, lineHeight: 1.7, borderTop: "1px solid " + COLORS.cardBorder, paddingTop: 12 }}>
        ข้อมูลหนังและแพลตฟอร์มที่ฉายมาจาก TMDB รีวิวโดย pixeldeskth ใช้ AI ช่วยร่างจากข้อมูลจริงและผ่านการตรวจก่อนเผยแพร่ อ่าน{" "}
        <Link href="/editorial-policy" style={{ color: COLORS.muted, textDecoration: "underline" }}>นโยบายการรีวิว</Link>
      </p>
    </div>
  );
}
