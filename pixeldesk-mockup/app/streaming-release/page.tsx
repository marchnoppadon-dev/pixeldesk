import type { Metadata } from "next";
import Link from "next/link";
import { supabase } from "../../lib/supabase";
import { getStreamingWindowMovies, type StreamingWindowMovie } from "../../lib/streaming-window";

// Rebuild every 6 hours: cinema line-ups and streaming dates change daily at most.
export const revalidate = 21600;

const SITE_URL = "https://pixeldeskth.com";
const PATH = "/streaming-release";
const LOCALE = "th-TH-u-ca-gregory";

const C = {
  bg: "#13090f",
  surf: "#1f1419",
  border: "#3d2a35",
  accent: "#ff7a5c",
  text: "#f5f0e8",
  muted: "#b8a8b8",
  good: "#5dcaa5",
};

function monthYear(d = new Date()): string {
  return d.toLocaleDateString(LOCALE, { month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
}

function thDate(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso + "T00:00:00+07:00").toLocaleDateString(LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
}

function daysSince(iso: string): number {
  return Math.floor((Date.now() - Date.parse(iso + "T00:00:00+07:00")) / 86400000);
}

export async function generateMetadata(): Promise<Metadata> {
  const my = monthYear();
  const title = `หนังโรงเข้าสตรีมมิ่งเมื่อไหร่ ${my} เช็ควันลง Netflix, HBO Max, Disney+`;
  const description = `รวมหนังที่กำลังฉายในโรงไทย ${my} พร้อมเช็คว่าเข้า Netflix, HBO Max, Disney+ Hotstar เมื่อไหร่ ดูได้แล้วหรือยัง และช่วงเวลาที่คาดว่าจะลงสตรีมมิ่ง อัปเดตทุกวัน`;
  return {
    title,
    description,
    alternates: { canonical: PATH },
    openGraph: { type: "website", locale: "th_TH", siteName: "pixeldeskth", url: PATH, title, description, images: ["/logo.png"] },
    twitter: { card: "summary_large_image", title, description, images: ["/logo.png"] },
  };
}

function statusOf(m: StreamingWindowMovie) {
  if (m.streamingNow.length) return { label: `ดูได้แล้วบน ${m.streamingNow.join(", ")}`, color: C.good };
  if (daysSince(m.theatricalTH!) < 0) return { label: "ยังไม่เข้าโรง", color: C.muted };
  return { label: "ยังไม่ลงสตรีมมิ่งในไทย", color: C.accent };
}

function MovieBlock({ m, reviewSlug }: { m: StreamingWindowMovie; reviewSlug?: string }) {
  const st = statusOf(m);
  const since = daysSince(m.theatricalTH!);
  return (
    <section id={`m-${m.tmdbId}`} style={{ background: C.surf, border: "1px solid " + C.border, borderRadius: 10, padding: 16, marginBottom: 16, scrollMarginTop: 80 }}>
      <div style={{ display: "flex", gap: 14 }}>
        <div style={{ width: 92, height: 136, flexShrink: 0, borderRadius: 6, overflow: "hidden", background: "rgba(0,0,0,0.25)" }}>
          {m.posterPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://image.tmdb.org/t/p/w200${m.posterPath}`}
              alt={`โปสเตอร์ ${m.title}`}
              loading="lazy"
              width={92}
              height={136}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: "#fff", margin: "0 0 6px", lineHeight: 1.45 }}>
            {m.title}
            {m.originalTitle && <span style={{ color: C.muted, fontWeight: 400 }}> ({m.originalTitle})</span>}{" "}
            {(m.streamingNow[0] ?? m.likelyPlatform) ? `เข้า ${m.streamingNow[0] ?? m.likelyPlatform}` : "เข้าสตรีมมิ่ง"} เมื่อไหร่?
          </h2>
          <p style={{ margin: "0 0 10px" }}>
            <span style={{ display: "inline-block", fontSize: 12, fontWeight: 700, color: C.bg, background: st.color, borderRadius: 4, padding: "3px 8px" }}>
              {st.label}
            </span>
          </p>
          <table style={{ borderCollapse: "collapse", fontSize: 13, width: "100%" }}>
            <tbody>
              <tr>
                <th scope="row" style={th}>เข้าโรงในไทย</th>
                <td style={td}>
                  {thDate(m.theatricalTH)}
                  {since >= 0 ? ` (ผ่านมา ${since} วัน)` : ` (อีก ${-since} วัน)`}
                </td>
              </tr>
              {m.digitalDate && (
                <tr>
                  <th scope="row" style={th}>วันลงดิจิทัล (เช่า/ซื้อ)</th>
                  <td style={td}>
                    {thDate(m.digitalDate.date)} ({m.digitalDate.country})
                  </td>
                </tr>
              )}
              {!m.streamingNow.length && (
                <tr>
                  <th scope="row" style={th}>คาดว่าเข้าสตรีมมิ่ง</th>
                  <td style={td}>
                    ราว {thDate(m.estimateFrom)} – {thDate(m.estimateTo)}{" "}
                    <span style={{ color: C.muted }}>(ประมาณการ ยังไม่ใช่วันประกาศจริง)</span>
                  </td>
                </tr>
              )}
              {m.likelyPlatform && !m.streamingNow.length && (
                <tr>
                  <th scope="row" style={th}>แพลตฟอร์มที่น่าจะลง</th>
                  <td style={td}>
                    {m.likelyPlatform} <span style={{ color: C.muted }}>({m.likelyReason})</span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {m.overview && (
        <p style={{ fontSize: 13, color: C.muted, lineHeight: 1.75, margin: "12px 0 0" }}>
          <strong style={{ color: C.text }}>เรื่องย่อ:</strong> {m.overview.length > 260 ? m.overview.slice(0, 259) + "…" : m.overview}
        </p>
      )}
      {reviewSlug && (
        <p style={{ fontSize: 13, margin: "10px 0 0" }}>
          <Link href={`/movies/${reviewSlug}`} style={{ color: C.accent }}>อ่านรีวิว {m.title} →</Link>
        </p>
      )}
    </section>
  );
}

const th = { textAlign: "left", fontWeight: 500, color: C.muted, padding: "4px 10px 4px 0", width: 150, verticalAlign: "top" } as const;
const td = { padding: "4px 0", lineHeight: 1.6 } as const;

const FAQ = [
  {
    q: "หนังโรงเข้า Netflix หรือสตรีมมิ่งหลังฉายกี่วัน?",
    a: "ไม่มีตัวเลขตายตัว หนังค่ายใหญ่ส่วนมากเปิดให้เช่าหรือซื้อแบบดิจิทัลก่อน ราว 3–6 สัปดาห์หลังเข้าโรง แล้วจึงเข้าบริการแบบรายเดือนราว 45–90 วันหลังเข้าโรง ส่วนหนังที่ทำรายได้ดีมากอาจอยู่ในโรงนานกว่านั้น ตัวเลขช่วงคาดการณ์ในหน้านี้คำนวณจากกรอบ 45–90 วันนี้",
  },
  {
    q: "หนังค่ายไหนลงแพลตฟอร์มไหน?",
    a: "ค่ายที่มีบริการของตัวเองมักนำหนังไปลงบริการนั้น เช่น หนัง Warner Bros. และ DC มักลง HBO Max หนัง Disney, Marvel Studios, Pixar และ 20th Century Studios มักลง Disney+ Hotstar ส่วนค่ายอื่นขึ้นกับสัญญาในแต่ละประเทศ จึงต้องรอประกาศ",
  },
  {
    q: "วันลงดิจิทัลต่างจากวันเข้าสตรีมมิ่งอย่างไร?",
    a: "วันลงดิจิทัลคือวันที่เริ่มเช่าหรือซื้อหนังเป็นรายเรื่องได้ เช่น บน Apple TV หรือ Google Play ส่วนการเข้าสตรีมมิ่งแบบรายเดือนอย่าง Netflix หรือ HBO Max มักตามมาทีหลัง",
  },
  {
    q: "ข้อมูลในหน้านี้อัปเดตบ่อยแค่ไหน?",
    a: "หน้านี้ดึงรายชื่อหนังที่กำลังฉายในไทยและข้อมูลแพลตฟอร์มใหม่ทุก 6 ชั่วโมง เมื่อหนังเรื่องไหนเข้าสตรีมมิ่งในไทย สถานะจะเปลี่ยนเป็น ดูได้แล้ว พร้อมชื่อแพลตฟอร์ม",
  },
];

export default async function StreamingReleasePage() {
  let movies: StreamingWindowMovie[] = [];
  try {
    movies = await getStreamingWindowMovies(24);
  } catch (err) {
    console.error("[streaming-release] TMDB fetch failed", err);
  }

  const { data: reviewed } = movies.length
    ? await supabase.from("movies").select("tmdb_id, slug").eq("status", "published").in("tmdb_id", movies.map((m) => m.tmdbId))
    : { data: [] as { tmdb_id: number; slug: string }[] };
  const reviewSlug = new Map((reviewed ?? []).map((r) => [Number(r.tmdb_id), r.slug as string]));

  const streamingNow = movies.filter((m) => m.streamingNow.length);
  const waiting = movies.filter((m) => !m.streamingNow.length);
  const my = monthYear();
  const updated = new Date().toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE_URL}${PATH}#page`,
        url: `${SITE_URL}${PATH}`,
        name: `หนังโรงเข้าสตรีมมิ่งเมื่อไหร่ ${my}`,
        inLanguage: "th",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: movies.map((m, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${SITE_URL}${PATH}#m-${m.tmdbId}`,
            name: m.title,
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "หน้าแรก", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "หนังโรงเข้าสตรีมมิ่งเมื่อไหร่", item: `${SITE_URL}${PATH}` },
        ],
      },
    ],
  };

  return (
    <main style={{ background: C.bg, color: C.text, padding: "1.5rem", width: "100%" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <nav aria-label="breadcrumb" style={{ fontSize: 12, color: C.muted, marginBottom: "1.25rem" }}>
          <Link href="/" style={{ color: C.muted }}>หน้าแรก</Link> / หนังโรงเข้าสตรีมมิ่งเมื่อไหร่
        </nav>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: "#fff", margin: "0 0 10px", lineHeight: 1.4 }}>
          หนังโรงเข้าสตรีมมิ่งเมื่อไหร่ {my}
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.8, margin: "0 0 8px" }}>
          ดูหนังในโรงไม่ทัน หรืออยากรอดูที่บ้าน หน้านี้รวมหนังที่กำลังฉายในโรงหนังไทยตอนนี้
          พร้อมบอกว่าเรื่องไหนเข้า Netflix, HBO Max หรือ Disney+ Hotstar แล้ว
          และเรื่องที่ยังไม่เข้าน่าจะลงช่วงไหน
        </p>
        <p style={{ fontSize: 12, color: C.muted, margin: "0 0 1.5rem" }}>
          อัปเดตล่าสุด {updated} · ข้อมูลหนังและแพลตฟอร์มจาก TMDB และ JustWatch · ช่วงวันที่คาดการณ์เป็นการประมาณ ไม่ใช่วันประกาศจริง
        </p>

        {movies.length === 0 ? (
          <p style={{ color: C.muted }}>ตอนนี้ดึงรายชื่อหนังไม่ได้ ลองเปิดหน้านี้ใหม่อีกครั้งภายหลัง</p>
        ) : (
          <>
            <nav aria-label="สารบัญ" style={{ background: C.surf, border: "1px solid " + C.border, borderRadius: 10, padding: 14, marginBottom: "1.75rem" }}>
              <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 8px" }}>หนังในหน้านี้ ({movies.length} เรื่อง)</p>
              <ul style={{ columns: "220px", margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.9 }}>
                {movies.map((m) => (
                  <li key={m.tmdbId}>
                    <a href={`#m-${m.tmdbId}`} style={{ color: C.text }}>{m.title}</a>
                    {m.streamingNow.length > 0 && <span style={{ color: C.good }}> ✓</span>}
                  </li>
                ))}
              </ul>
            </nav>

            {streamingNow.length > 0 && (
              <>
                <p style={{ fontSize: 18, fontWeight: 800, color: C.good, margin: "0 0 12px" }}>
                  เข้าสตรีมมิ่งในไทยแล้ว ({streamingNow.length} เรื่อง)
                </p>
                {streamingNow.map((m) => (
                  <MovieBlock key={m.tmdbId} m={m} reviewSlug={reviewSlug.get(m.tmdbId)} />
                ))}
              </>
            )}

            {waiting.length > 0 && (
              <>
                <p style={{ fontSize: 18, fontWeight: 800, color: C.accent, margin: "1.5rem 0 12px" }}>
                  ยังไม่เข้าสตรีมมิ่ง ({waiting.length} เรื่อง)
                </p>
                {waiting.map((m) => (
                  <MovieBlock key={m.tmdbId} m={m} reviewSlug={reviewSlug.get(m.tmdbId)} />
                ))}
              </>
            )}
          </>
        )}

        <section style={{ marginTop: "2rem" }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, color: "#fff", margin: "0 0 12px" }}>คำถามที่พบบ่อย</h2>
          {FAQ.map((f) => (
            <div key={f.q} style={{ marginBottom: 14 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 4px" }}>{f.q}</h3>
              <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.8, margin: 0 }}>{f.a}</p>
            </div>
          ))}
        </section>

        <p style={{ fontSize: 14, margin: "1.5rem 0 0", lineHeight: 1.8 }}>
          อยากดูหนังที่เข้าสตรีมมิ่งแล้ว ดู <Link href="/new" style={{ color: C.accent }}>หนังใหม่เดือนนี้บนสตรีมมิ่ง</Link>{" "}
          หรือเลือกตาม <Link href="/platforms" style={{ color: C.accent }}>แพลตฟอร์มที่คุณใช้</Link>
        </p>
      </div>
    </main>
  );
}
