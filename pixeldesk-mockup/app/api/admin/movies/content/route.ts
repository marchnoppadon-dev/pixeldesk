import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "../../../../../lib/admin-auth";
import { supabase } from "../../../../../lib/supabase";

/**
 * POST { tmdbId, metaTitle, metaDescription, reviewBody, pros, cons, faq, author }
 * Saves a review written outside the AI pipeline (e.g. when the API has no credits)
 * and moves the movie into the review queue. Publishing is still a separate step.
 */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const b = await request.json().catch(() => null);
  const tmdbId = Number(b?.tmdbId);
  const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string" && x.trim());
  const faqOk =
    Array.isArray(b?.faq) &&
    b.faq.every((f: { question?: unknown; answer?: unknown }) => typeof f?.question === "string" && typeof f?.answer === "string");
  if (
    !Number.isInteger(tmdbId) ||
    typeof b?.metaTitle !== "string" ||
    typeof b?.metaDescription !== "string" ||
    typeof b?.reviewBody !== "string" ||
    b.reviewBody.length < 1200 ||
    !strings(b?.pros) ||
    !strings(b?.cons) ||
    !faqOk
  ) {
    return NextResponse.json({ error: "ข้อมูลไม่ครบหรือรีวิวสั้นกว่า 1200 ตัวอักษร" }, { status: 400 });
  }

  const { data: movie } = await supabase.from("movies").select("id, status, slug").eq("tmdb_id", tmdbId).maybeSingle();
  if (!movie) return NextResponse.json({ error: "ไม่พบหนังนี้ในระบบ" }, { status: 404 });

  await supabase.from("ai_content").delete().eq("movie_id", movie.id);
  const { error } = await supabase.from("ai_content").insert({
    movie_id: movie.id,
    meta_title: b.metaTitle,
    meta_description: b.metaDescription,
    review_body: b.reviewBody,
    pros_cons: { pros: b.pros, cons: b.cons },
    faq: b.faq,
    ai_model_used: typeof b.author === "string" ? b.author.slice(0, 60) : "manual",
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (movie.status !== "published") {
    await supabase.from("movies").update({ status: "ai_generated" }).eq("id", movie.id);
  }
  return NextResponse.json({ success: true, id: movie.id, slug: movie.slug });
}
