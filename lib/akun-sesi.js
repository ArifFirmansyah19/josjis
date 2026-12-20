import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { APP_SESSION_COOKIE, hasValidAppSession } from "@/lib/app-session";

/** Pengguna yang sedang login (untuk API akun), atau null bila sesinya tidak valid. */
export async function ambilAkunSesi() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const token = (await cookies()).get(APP_SESSION_COOKIE)?.value;
  if (!token || !(await hasValidAppSession(user.id, token))) return null;

  const { data: profil } = await supabaseAdmin
    .from("user_profiles")
    .select("user_id, email_utama, role, status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!profil || profil.status !== "AKTIF") return null;
  return profil;
}

/** Untuk API khusus Admin: null bila boleh, atau jawaban penolakan. */
export async function izinAdmin(request) {
  const tolak = (error, status) => NextResponse.json({ success: false, error }, { status });
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return tolak("Permintaan tidak diizinkan.", 403);
  const akun = await ambilAkunSesi();
  if (!akun) return tolak("Sesi login tidak valid. Silakan login kembali.", 401);
  if (akun.role !== "ADMIN") return tolak("Khusus Admin.", 403);
  return null;
}

/** Untuk API yang juga boleh dibaca Pengawas: { tolak } atau { kodeUnit }; kodeUnit kosong berarti Admin. */
export async function izinAdminPengawas(request) {
  const akun = await ambilAkunSesi();
  if (akun?.role !== "PENGAWAS") return { tolak: await izinAdmin(request) };
  const { data } = await supabaseAdmin
    .from("pengguna")
    .select("unit:unit_id(kode_unit)")
    .eq("auth_user_id", akun.user_id)
    .eq("role", "PENGAWAS")
    .eq("aktif", true)
    .maybeSingle();
  const kodeUnit = data?.unit?.kode_unit;
  return kodeUnit ? { kodeUnit } : { tolak: NextResponse.json({ success: false, error: "Unit akun belum ditentukan." }, { status: 403 }) };
}

// Foto disimpan di bucket privat yang sudah ada, satu berkas per pengguna
export const BUCKET_FOTO = "templates";
export const FOLDER_FOTO = "foto-profil";
export const berkasFoto = (userId) => `${userId}.jpg`;
