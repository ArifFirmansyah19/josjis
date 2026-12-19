"use client";

import { supabase } from "@/lib/supabase";

/**
 * Akun yang sedang login beserta pegawainya, dalam satu permintaan.
 * Sesi dibaca dari browser; hak akses datanya tetap ditegakkan RLS di database.
 * Kembali: { user, pengguna, pegawai }
 */
export async function ambilIdentitas() {
  const { data: sesi, error: sesiError } = await supabase.auth.getSession();
  const user = sesi?.session?.user;
  if (sesiError || !user) throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");

  const { data, error } = await supabase
    .from("pengguna")
    .select("id, auth_user_id, pegawai_id, unit_id, role, aktif, pegawai:pegawai_id(id, nama, unit_id)")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.aktif !== true) throw new Error("Akun pengguna tidak aktif atau tidak ditemukan.");

  const { pegawai, ...pengguna } = data;
  return { user, pengguna, pegawai: pegawai || null };
}
