"use client";

import { useState } from "react";
import Link from "next/link";

type Movie = {
  slug: string;
  title_th: string;
  backdrop_path: string | null;
  vote_average: number | null;
  trailer_youtube_key: string | null;
  ai_content?: { meta_description?: string } | null;
  movie_genres?: any[];
  /** Link for "ดูรายละเอียด" when the movie has no review page yet. */
  href?: string;
};

type Props = {
  trending: Movie | null;
  popular: Movie | null;
  latest: Movie | null;
  heroTrailerOverride: string | null;
  colors: { bg: string; surf: string; accent: string; text: string; muted: string };
  pixelFontClassName: string;
};

type TabKey = "trending" | "popular" | "latest";
const TABS: { key: TabKey; label: string }[] = [
  { key: "trending", label: "กำลังมาแรง" },
  { key: "popular", label: "ยอดนิยม" },
  { key: "latest", label: "เพิ่มล่าสุด" },
];
const ROTATE_SECONDS = 8;

// Fixed positions so server and client render the same particles.
const PIXELS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: (i * 1.7) % 12,
  duration: 9 + ((i * 5) % 8),
}));

export default function HeroBanner({ trending, popular, latest, heroTrailerOverride, colors, pixelFontClassName }: Props) {
  const [tab, setTab] = useState<TabKey>("trending");
  const movies: Record<TabKey, Movie | null> = { trending, popular, latest };
  const available = TABS.filter((t) => movies[t.key]);
  const featured = movies[tab] ?? (available[0] ? movies[available[0].key] : null);

  if (!featured) return null;

  // Move to the next tab when the progress bar under the current one fills up.
  // The bar pauses on hover and is off for reduced-motion users, so rotation follows it.
  const next = () => {
    const i = available.findIndex((t) => t.key === tab);
    setTab(available[(i + 1) % available.length].key);
  };

  const genreNames = featured.movie_genres
    ?.map((g: any) => g.genres?.name_th)
    .filter(Boolean)
    .join(" · ");

  const tabStyle = (key: string) => ({
    color: tab === key ? colors.accent : colors.muted,
    paddingBottom: 6,
    cursor: "pointer",
    background: "none",
    border: "none",
    borderBottom: "2px solid rgba(255,255,255,0.12)",
    fontSize: 12,
    fontFamily: "inherit",
    transition: "color .2s ease",
  });

  return (
    <div
      className="pd-hero"
      style={{
        minHeight: 560,
        backgroundColor: colors.surf,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "1.25rem 1.5rem 2rem",
      }}
    >
      {featured.backdrop_path && (
        <div
          key={"bg-" + featured.slug}
          className="pd-hero-bg"
          style={{ backgroundImage: "url(https://image.tmdb.org/t/p/w1280" + featured.backdrop_path + ")" }}
        />
      )}
      <div className="pd-hero-shade" />
      <div className="pd-pixels" aria-hidden="true">
        {PIXELS.map((p, i) => (
          <i key={i} style={{ left: p.left + "%", animationDelay: p.delay + "s", animationDuration: p.duration + "s" }} />
        ))}
      </div>

      <div style={{ display: "flex", gap: 18 }} role="tablist">
        {available.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className="pd-tab"
            onClick={() => setTab(t.key)}
            style={tabStyle(t.key)}
          >
            {t.label}
            {tab === t.key && available.length > 1 && (
              <span
                key={"bar-" + t.key}
                className="pd-tab-bar"
                style={{ animationDuration: ROTATE_SECONDS + "s" }}
                onAnimationEnd={next}
              />
            )}
          </button>
        ))}
      </div>

      <div key={"text-" + featured.slug} className="pd-hero-text" style={{ maxWidth: 560 }}>
        <p className={pixelFontClassName} style={{ fontSize: 22, color: "#fff", margin: "0 0 12px", lineHeight: 1.5, textShadow: "0 2px 18px rgba(0,0,0,.6)" }}>
          {featured.title_th}
        </p>
        <p style={{ fontSize: 13, color: colors.muted, margin: "0 0 10px" }}>
          {genreNames || "ภาพยนตร์"}
          {(featured.vote_average ?? 0) > 0 ? "  ★ " + Number(featured.vote_average).toFixed(1) : ""}
        </p>
        {featured.ai_content?.meta_description ? (
          <p style={{ fontSize: 14, color: colors.text, margin: "0 0 18px", lineHeight: 1.6, maxWidth: 480 }}>
            {featured.ai_content.meta_description}
          </p>
        ) : (
          <span />
        )}
        <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
          {(heroTrailerOverride || featured.trailer_youtube_key) && (
            <a
              href="#trailer-embed"
              className="pd-btn-primary"
              style={{ background: colors.accent, color: "#3d2b04", fontSize: 13, fontWeight: 600, padding: "10px 20px", borderRadius: 6, textDecoration: "none" }}
            >
              ▶ ดูเทรลเลอร์
            </a>
          )}
          <Link
            href={featured.href ?? "/movies/" + featured.slug}
            className="pd-btn-ghost"
            style={{ background: "rgba(255,255,255,0.15)", color: "#fff", fontSize: 13, fontWeight: 600, padding: "10px 20px", borderRadius: 6, textDecoration: "none" }}
          >
            + ดูรายละเอียด
          </Link>
        </div>
      </div>
    </div>
  );
}
