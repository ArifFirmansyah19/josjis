import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { APP_SESSION_COOKIE, hasValidAppSession } from "@/lib/app-session";
import { catatAksesDitolak } from "@/lib/audit";

/**
 * Validasi sesi akun Pengawas di server dan kembalikan unitnya. Bukan Pengawas aktif -> diarahkan keluar.
 * Pembatasan data ke unitnya sendiri tetap ditegakkan RLS di database.
 */
export const ambilKonteksPengawas = cache(async function ambilKonteksPengawas() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");

  const token = (await cookies()).get(APP_SESSION_COOKIE)?.value;
  if (!token) redirect("/login");

  const [sesiValid, { data: profil }, { data: pengguna }] = await Promise.all([
    hasValidAppSession(user.id, token),
    supabaseAdmin.from("user_profiles").select("role, status, wajib_ganti_password, email_utama").eq("user_id", user.id).maybeSingle(),
    supabaseAdmin
      .from("pengguna")
      .select("id, role, unit_id, aktif, pegawai:pegawai_id(nama, aktif), unit:unit_id(id, nama_unit, kode_unit, status), penugasan:pengguna_unit(unit_id)")
      .eq("auth_user_id", user.id)
      .maybeSingle(),
  ]);
  if (!sesiValid || !profil || profil.status !== "AKTIF") redirect("/login");
  if (profil.wajib_ganti_password) redirect("/ganti-password");
  if (profil.role !== "PENGAWAS") {
    if (profil.role === "MKS") await catatAksesDitolak(user.id, "MKS", "PENGAWAS");
    redirect(profil.role === "ADMIN" ? "/admin/dashboard" : profil.role === "MKS" ? "/mks/dashboard" : "/login");
  }
  if (
    !pengguna ||
    pengguna.aktif !== true ||
    pengguna.role !== "PENGAWAS" ||
    pengguna.pegawai?.aktif !== true ||
    pengguna.unit?.status !== "AKTIF" ||
    pengguna.penugasan?.length !== 1 ||
    pengguna.penugasan[0].unit_id !== pengguna.unit_id
  ) {
    redirect("/login");
  }

  return {
    nama: pengguna.pegawai.nama || "Pengawas",
    email: profil.email_utama || "",
    unit: { id: pengguna.unit.id, kode_unit: pengguna.unit.kode_unit, nama_unit: pengguna.unit.nama_unit },
  };
});
