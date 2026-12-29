import { NextResponse } from "next/server";
import { wajibSandiAdmin } from "@/lib/sandi-admin";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { catatAktivitas } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const KONFIRMASI = "RESET CABANG";

/**
 * Reset sistem untuk pindah cabang. Syarat:
 * 1. sandi login Admin benar,
 * 2. teks konfirmasi "RESET CABANG",
 * 3. ada backup pindah cabang yang dibuat dalam 2 jam terakhir dan sudah diunduh.
 * Akun Admin (beserta pegawai dan unitnya) dan tabel referensi tetap ada.
 */
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  if (body.konfirmasi !== KONFIRMASI) {
    return NextResponse.json({ success: false, error: `Ketik ${KONFIRMASI} untuk melanjutkan.` }, { status: 400 });
  }
  const { akun, tolak } = await wajibSandiAdmin(request, body.sandi, "reset pindah cabang");
  if (tolak) return tolak;

  const { data: b } = await supabaseAdmin
    .from("backup_riwayat")
    .select("id, nama_file, created_at")
    .eq("id", body.backup_id)
    .eq("jenis", "PINDAH_CABANG")
    .maybeSingle();
  if (!b || Date.now() - new Date(b.created_at).getTime() > 2 * 3600 * 1000) {
    return NextResponse.json({ success: false, error: "Buat dan unduh backup pindah cabang dulu (berlaku 2 jam)." }, { status: 400 });
  }
  const { count } = await supabaseAdmin
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("aksi", "UNDUH BACKUP")
    .ilike("deskripsi", `%${b.nama_file}%`);
  if (!count) {
    return NextResponse.json({ success: false, error: "Backup pindah cabang belum diunduh. Unduh dan simpan dulu file-nya." }, { status: 400 });
  }

  await catatAktivitas({ authId: akun.user_id, aksi: "RESET CABANG", modul: "Pindah Cabang", deskripsi: `Memulai reset sistem (backup ${b.nama_file})` });

  const { data: hasil, error } = await supabaseAdmin.rpc("reset_cabang");
  if (error) {
    await catatAktivitas({ authId: akun.user_id, aksi: "RESET CABANG", modul: "Pindah Cabang", deskripsi: `Reset gagal: ${error.message}`, status: "GAGAL" });
    return NextResponse.json({ success: false, error: `Reset gagal, tidak ada data yang terhapus: ${error.message}` }, { status: 500 });
  }

  // akun login selain Admin ikut dihapus dari sistem autentikasi
  let akunTerhapus = 0;
  for (const id of hasil?.akun_auth_dihapus || []) {
    const { error: e } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (!e) akunTerhapus += 1;
  }

  await catatAktivitas({
    authId: akun.user_id,
    aksi: "RESET CABANG",
    modul: "Pindah Cabang",
    deskripsi: `Sistem di-reset untuk cabang baru, ${akunTerhapus} akun non-Admin dihapus`,
    data: hasil?.dihapus || null,
  });
  return NextResponse.json({ success: true, dihapus: hasil?.dihapus || {}, akunTerhapus });
}
