import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import InfoPage from "../components/InfoPage";
import { supabase } from "../../lib/supabase";

export const revalidate = 86400;

export const metadata: Metadata = pageMeta("/about", {
  title: "เกี่ยวกับ pixeldeskth เว็บเช็คหนังดูได้ที่ไหน พร้อมรีวิวภาษาไทย",
  description:
    "pixeldeskth รวมรีวิวหนังภาษาไทยและบอกว่าหนังแต่ละเรื่องดูได้บน Netflix, HBO Max, Apple TV, Viu หรือแพลตฟอร์มไหนในไทย ข้อมูลมาจากไหนและอัปเดตอย่างไร",
});

export default async function AboutPage() {
  const [{ data: providers }, { count }] = await Promise.all([
    supabase.from("providers").select("name, slug").order("name"),
    supabase.from("movies").select("id", { count: "exact", head: true }).eq("status", "published"),
  ]);
  const list = providers ?? [];

  return (
    <InfoPage path="/about" title="เกี่ยวกับ pixeldeskth" schemaType="AboutPage">
      <p>
        pixeldeskth คือเว็บที่ตอบคำถามง่ายๆ ที่คนดูหนังถามกันทุกวัน: <strong>หนังเรื่องนี้ดูได้ที่ไหน</strong>{" "}
        และ <strong>น่าดูไหม</strong> เราไม่ต้องให้คุณเปิดสลับหลายแอปเพื่อหาว่าหนังเรื่องที่อยากดูอยู่บนแพลตฟอร์มไหน
        แต่ละหน้าบอกแพลตฟอร์มที่ดูได้ในไทย พร้อมรีวิวภาษาไทยที่เขียนขึ้นใหม่
      </p>

      <h2>เราทำอะไร</h2>
      <ul>
        <li>เช็คว่าหนังแต่ละเรื่องดูได้บนสตรีมมิ่งไหนในประเทศไทย</li>
        <li>เขียนรีวิวภาษาไทยที่บอกจุดเด่น จุดสังเกต และเหมาะกับใคร ไม่ใช่แค่แปลเรื่องย่อ</li>
        <li>รวมหนังใหม่ที่เพิ่งเข้าสตรีมมิ่งในแต่ละเดือน และจัดอันดับหนังน่าดู</li>
        <li>มีวิดเจ็ต &quot;ดูได้ที่ไหน&quot; ให้บล็อกเกอร์นำไปฝังในรีวิวของตัวเองได้ฟรี</li>
      </ul>
      {typeof count === "number" && count > 0 && (
        <p>ตอนนี้มีรีวิวหนังบนเว็บแล้ว {count.toLocaleString("th-TH")} เรื่อง และเพิ่มขึ้นทุกวัน</p>
      )}

      <h2>แพลตฟอร์มที่เราติดตาม</h2>
      <ul>
        {list.map((p) => (
          <li key={p.slug}>
            <Link href={`/platforms/${p.slug}`}>หนัง {p.name.toUpperCase()}</Link>
          </li>
        ))}
      </ul>

      <h2>ข้อมูลมาจากไหน</h2>
      <p>
        ข้อมูลพื้นฐานของหนัง เช่น ชื่อ วันที่ออกฉาย ความยาว นักแสดง โปสเตอร์ และรายชื่อแพลตฟอร์มที่ฉายในไทย
        มาจาก <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>{" "}
        ซึ่งเป็นฐานข้อมูลหนังแบบเปิดที่ใช้กันทั่วโลก รายการหนังบนสตรีมมิ่งเปลี่ยนได้ทุกเดือน
        แต่ละหน้าจึงบอกวันที่อัปเดตข้อมูลล่าสุดไว้ด้วย
      </p>

      <h2>รีวิวเขียนอย่างไร</h2>
      <p>
        เราใช้ AI ช่วยร่างรีวิวจากข้อมูลจริงของหนังแต่ละเรื่อง แล้วตรวจก่อนเผยแพร่ทุกครั้ง
        รายละเอียดทั้งหมดอยู่ใน <Link href="/editorial-policy">นโยบายการรีวิว</Link>
      </p>

      <h2>ติดต่อเรา</h2>
      <p>
        เจอข้อมูลผิด หรือหนังย้ายแพลตฟอร์มแล้ว แจ้งเราได้ที่ <Link href="/contact">หน้าติดต่อเรา</Link>
      </p>
    </InfoPage>
  );
}
