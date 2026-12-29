import { NextResponse } from "next/server";
import { wajibAdmin } from "@/lib/sandi-admin";
import { simpanBackup } from "@/lib/data-cadangan";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { catatAktivitas } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daftar backup tersimpan. */
export async function GET(request) {
  const { tolak } = await wajibAdmin(request);
  if (tolak) return tolak;
  const { data, error } = await supabaseAdmin.from("backup_riwayat").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, backup: data || [], otomatisAktif: Boolean(process.env.CRON_SECRET) });
}

/** Buat backup sekarang dan simpan di penyimpanan JOSJIS. */
export async function POST(request) {
  const { akun, tolak } = await wajibAdmin(request);
  if (tolak) return tolak;
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const jenis = body.jenis === "PINDAH_CABANG" ? "PINDAH_CABANG" : "MANUAL";
  try {
    const { data: p } = await supabaseAdmin.from("pengguna").select("username, pegawai:pegawai_id(nama)").eq("auth_user_id", akun.user_id).maybeSingle();
    const hasil = await simpanBackup({ jenis, dibuatOleh: p?.pegawai?.nama || p?.username || "Admin" });
    await catatAktivitas({ authId: akun.user_id, aksi: "BACKUP", modul: "Backup & Export", deskripsi: `Membuat backup ${hasil.riwayat.nama_file}` });
    return NextResponse.json({ success: true, backup: hasil.riwayat });
  } catch (err) {
    console.error("Backup gagal:", err);
    return NextResponse.json({ success: false, error: err.message || "Backup gagal." }, { status: 500 });
  }
}
