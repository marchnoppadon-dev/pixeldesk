"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "หน้าแรก" },
  { href: "/movies", label: "รีวิวหนัง" },
  { href: "/platforms", label: "แพลตฟอร์ม" },
  { href: "/new", label: "หนังใหม่เดือนนี้" },
  { href: "/streaming-release", label: "หนังโรงเข้าสตรีมมิ่งเมื่อไหร่" },
  { href: "/ranking", label: "จัดอันดับ" },
  { href: "/widget", label: "วิดเจ็ตสำหรับบล็อก" },
  { href: "/about", label: "เกี่ยวกับเรา" },
  { href: "/editorial-policy", label: "นโยบายการรีวิว" },
  { href: "/contact", label: "ติดต่อเรา" },
];

/** Site-wide footer. Hidden inside the embeddable widget and the admin pages. */
export default function SiteFooter() {
  const path = usePathname() ?? "";
  if (path.startsWith("/embed") || path.startsWith("/admin")) return null;
  return (
    <footer style={{ background: "#0f070c", borderTop: "1px solid #3d2a35", padding: "1.75rem 1.5rem", marginTop: "auto" }}>
      <nav aria-label="footer" style={{ display: "flex", flexWrap: "wrap", gap: "10px 20px", fontSize: 13, marginBottom: 14 }}>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} style={{ color: "#f5f0e8", textDecoration: "none" }}>
            {l.label}
          </Link>
        ))}
      </nav>
      <p style={{ fontSize: 11, color: "#b8a8b8", lineHeight: 1.7, margin: 0, maxWidth: 760 }}>
        pixeldeskth รวมรีวิวหนังภาษาไทยและเช็คว่าหนังแต่ละเรื่องดูได้บนสตรีมมิ่งไหนในไทย
        ข้อมูลหนังจาก TMDB (This product uses the TMDB API but is not endorsed or certified by TMDB.)
      </p>
    </footer>
  );
}
