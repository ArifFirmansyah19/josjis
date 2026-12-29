import "server-only";

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ambilAkunSesi } from "@/lib/akun-sesi";
import { catatAktivitas } from "@/lib/audit";

const tolak = (error, status) => NextResponse.json({ success: false, error }, { status });

/** Admin yang sedang login; { akun } atau { tolak }. */
export async function wajibAdmin(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return { tolak: tolak("Permintaan tidak diizinkan.", 403) };
  const akun = await ambilAkunSesi();
  if (!akun) return { tolak: tolak("Sesi login tidak valid. Silakan login kembali.", 401) };
  if (akun.role !== "ADMIN") {
    await catatAktivitas({
      authId: akun.user_id,
      aksi: "AKSES DITOLAK",
      modul: "Keamanan",
      deskripsi: `Mencoba memakai fitur khusus Admin (${request.nextUrl.pathname})`,
      status: "DITOLAK",
    });
    return { tolak: tolak("Khusus Admin.", 403) };
  }
  return { akun };
}

/**
 * Admin + sandi login yang sama dengan sandi masuk. Dipakai untuk export, unduh backup, restore, dan reset.
 * Sesi yang dibuat untuk memeriksa sandi langsung diakhiri, sesi login utama tidak berubah.
 */
export async function wajibSandiAdmin(request, sandi, untuk = "export data") {
  const { akun, tolak: t } = await wajibAdmin(request);
  if (t) return { tolak: t };
  if (typeof sandi !== "string" || !sandi || sandi.length > 256) return { tolak: tolak("Masukkan sandi login Anda.", 400) };
  if (!akun.email_utama) return { tolak: tolak("Akun belum punya email login.", 400) };

  const klien = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await klien.auth.signInWithPassword({ email: akun.email_utama, password: sandi });
  if (error || data.user?.id !== akun.user_id) {
    await catatAktivitas({ authId: akun.user_id, aksi: "SANDI SALAH", modul: "Keamanan", deskripsi: `Sandi salah saat ${untuk}`, status: "DITOLAK" });
    return { tolak: tolak("Sandi salah.", 401) };
  }
  await klien.auth.signOut({ scope: "local" }).catch(() => {});
  return { akun };
}
