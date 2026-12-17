import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { APP_SESSION_COOKIE, hasValidAppSession } from "@/lib/app-session";

/**
 * Validasi sesi akun MKS di server (sama seperti halaman Data PK MKS) dan kembalikan
 * unit serta identitas MKS-nya. Bukan MKS aktif -> diarahkan keluar.
 * Pembatasan data tetap ditegakkan RLS di database.
 */
export async function ambilKonteksMks() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error("Konfigurasi Supabase belum lengkap.");

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const token = cookieStore.get(APP_SESSION_COOKIE)?.value;
  if (!token || !(await hasValidAppSession(user.id, token))) redirect("/login");

  const { data: profile } = await supabaseAdmin
    .from("user_profiles")
    .select("user_id, role, status, wajib_ganti_password, email_utama")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!profile || profile.user_id !== user.id || profile.status !== "AKTIF") redirect("/login");
  if (profile.wajib_ganti_password) redirect("/ganti-password");
  if (profile.role !== "MKS") {
    redirect(profile.role === "ADMIN" ? "/admin/dashboard" : profile.role === "PENGAWAS" ? "/pengawas/dashboard" : "/login");
  }

  const { data: pengguna } = await supabaseAdmin
    .from("pengguna")
    .select("id, pegawai_id, role, unit_id, aktif")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (!pengguna || pengguna.aktif !== true || pengguna.role !== "MKS" || !pengguna.unit_id || !pengguna.pegawai_id) {
    redirect("/login");
  }

  const [{ data: unit }, { data: pegawai }, { data: mks }] = await Promise.all([
    supabaseAdmin.from("unit").select("id, nama_unit, kode_unit").eq("id", pengguna.unit_id).eq("status", "AKTIF").maybeSingle(),
    supabaseAdmin.from("pegawai").select("id, nama, unit_id, aktif").eq("id", pengguna.pegawai_id).maybeSingle(),
    supabaseAdmin.from("mks").select("id").eq("pegawai_id", pengguna.pegawai_id).maybeSingle(),
  ]);
  if (!unit || !pegawai || pegawai.aktif !== true || pegawai.unit_id !== pengguna.unit_id || !mks) redirect("/login");

  return {
    unit: { id: unit.id, kode_unit: unit.kode_unit, nama_unit: unit.nama_unit },
    mksId: mks.id,
    namaMks: pegawai.nama || "MKS",
    email: profile.email_utama || "",
  };
}
