import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { APP_SESSION_COOKIE, hasValidAppSession } from "@/lib/app-session";

/**
 * Validasi sesi dan profil aktif untuk halaman /admin. Tidak valid -> diarahkan keluar.
 * cache(): layout dan halaman berbagi satu kali pemeriksaan dalam satu permintaan.
 */
export const ambilProfilSesi = cache(async function ambilProfilSesi() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/");

  const token = (await cookies()).get(APP_SESSION_COOKIE)?.value;
  if (!token) redirect("/");

  const [sesiValid, { data: profile, error: profileError }] = await Promise.all([
    hasValidAppSession(user.id, token),
    supabaseAdmin
      .from("user_profiles")
      .select("user_id, role, status, wajib_ganti_password")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  if (!sesiValid) redirect("/");
  if (profileError || !profile || profile.user_id !== user.id || profile.status !== "AKTIF") redirect("/");

  return profile;
});
