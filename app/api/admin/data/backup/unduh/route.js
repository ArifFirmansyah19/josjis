import { NextResponse } from "next/server";
import { wajibSandiAdmin } from "@/lib/sandi-admin";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { catatAktivitas } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tautan unduh backup (berlaku 2 menit). Wajib sandi login. */
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const { akun, tolak } = await wajibSandiAdmin(request, body.sandi, "mengunduh backup");
  if (tolak) return tolak;
  const { data: b } = await supabaseAdmin.from("backup_riwayat").select("id, path, nama_file").eq("id", body.id).maybeSingle();
  if (!b) return NextResponse.json({ success: false, error: "Backup tidak ditemukan." }, { status: 404 });
  const { data, error } = await supabaseAdmin.storage.from("backup").createSignedUrl(b.path, 120, { download: b.nama_file });
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  await catatAktivitas({ authId: akun.user_id, aksi: "UNDUH BACKUP", modul: "Backup & Export", deskripsi: `Mengunduh ${b.nama_file}` });
  return NextResponse.json({ success: true, url: data.signedUrl, namaFile: b.nama_file });
}
