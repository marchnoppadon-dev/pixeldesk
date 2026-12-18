import type { Metadata } from "next";

/**
 * Metadata for a hub/info page. Next.js replaces (not merges) the layout's openGraph,
 * so without this every hub page shared the homepage's og:title and had no og:url.
 */
export function pageMeta(
  path: string,
  m: { title: string; description: string; image?: string }
): Metadata {
  const image = m.image ?? "/logo.png";
  return {
    title: m.title,
    description: m.description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "th_TH",
      siteName: "pixeldeskth",
      url: path,
      title: m.title,
      description: m.description,
      images: [image],
    },
    twitter: { card: "summary_large_image", title: m.title, description: m.description, images: [image] },
  };
}
