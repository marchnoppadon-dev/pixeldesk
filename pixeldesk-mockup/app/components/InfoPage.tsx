import Link from "next/link";
import type { ReactNode } from "react";

const SITE_URL = "https://pixeldeskth.com";

/** Plain text page shell for About / Editorial policy / Contact. */
export default function InfoPage({
  path,
  title,
  schemaType,
  children,
}: {
  path: string;
  title: string;
  schemaType: "AboutPage" | "ContactPage" | "WebPage";
  children: ReactNode;
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": schemaType,
        "@id": `${SITE_URL}${path}#page`,
        url: `${SITE_URL}${path}`,
        name: title,
        inLanguage: "th",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#org` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "หน้าแรก", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: title, item: `${SITE_URL}${path}` },
        ],
      },
    ],
  };
  return (
    <main style={{ background: "#13090f", color: "#f5f0e8", padding: "1.5rem", width: "100%" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div style={{ maxWidth: 760, margin: "0 auto" }} className="pd-info">
        <nav aria-label="breadcrumb" style={{ fontSize: 12, color: "#b8a8b8", marginBottom: "1.5rem" }}>
          <Link href="/" style={{ color: "#b8a8b8" }}>หน้าแรก</Link> / {title}
        </nav>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: "#fff", margin: "0 0 1.25rem", lineHeight: 1.4 }}>{title}</h1>
        {children}
      </div>
    </main>
  );
}
