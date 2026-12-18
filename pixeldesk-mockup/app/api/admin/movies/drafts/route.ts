import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "../../../../../lib/admin-auth";
import { supabase } from "../../../../../lib/supabase";

/** GET — movies stuck in "draft" (AI review never generated), with the facts a writer needs. */
export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data, error } = await supabase
    .from("movies")
    .select(
      `id, tmdb_id, slug, title_th, title_original, release_date, runtime, certification_th,
       vote_average, popularity, created_at,
       movie_cast(name, character, billing_order), movie_genres(genres(name_th)),
       movie_providers(providers(name))`
    )
    .eq("status", "draft")
    .order("popularity", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ count: data?.length ?? 0, movies: data ?? [] });
}
