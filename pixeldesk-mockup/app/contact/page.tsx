import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import InfoPage from "../components/InfoPage";

export const metadata: Metadata = pageMeta("/contact", {
  title: "ติดต่อ pixeldeskth แจ้งข้อมูลผิดหรือเสนอหนัง",
  description: "แจ้งข้อมูลหนังผิด หนังย้ายแพลตฟอร์ม หรือเสนอหนังที่อยากให้รีวิว ติดต่อทีม pixeldeskth ได้ที่นี่",
});

const ISSUES_URL = "https://github.com/marchnoppadon-dev/pixeldesk/issues/new";

export default function ContactPage() {
  return (
    <InfoPage path="/contact" title="ติดต่อเรา" schemaType="ContactPage">
      <p>เราอยากให้ข้อมูลบน pixeldeskth ถูกต้องที่สุด ถ้าคุณเจอเรื่องเหล่านี้ บอกเราได้เลย</p>
      <ul>
        <li>หนังออกจากแพลตฟอร์มแล้ว หรือเข้าแพลตฟอร์มใหม่แต่หน้าเว็บยังไม่อัปเดต</li>
        <li>ชื่อหนัง ชื่อนักแสดง หรือข้อมูลในรีวิวผิด</li>
        <li>หนังที่อยากให้เรารีวิว</li>
        <li>ปัญหาการใช้งานวิดเจ็ต &quot;ดูได้ที่ไหน&quot;</li>
      </ul>

      <h2>ช่องทางติดต่อ</h2>
      <p>
        แจ้งผ่าน <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">GitHub ของ pixeldeskth</a>{" "}
        ใส่ชื่อหนังและลิงก์หน้าที่เจอปัญหา เราอ่านทุกเรื่องและแก้ไขให้เร็วที่สุด
      </p>

      <h2>ก่อนแจ้ง</h2>
      <p>
        อ่านวิธีที่เราเก็บข้อมูลและเขียนรีวิวได้ที่ <Link href="/editorial-policy">นโยบายการรีวิว</Link>{" "}
        และรู้จักเราเพิ่มเติมที่ <Link href="/about">เกี่ยวกับเรา</Link>
      </p>
    </InfoPage>
  );
}
