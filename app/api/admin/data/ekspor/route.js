import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { wajibSandiAdmin } from "@/lib/sandi-admin";
import { buatTemplate, buatZipBackup, PAKET } from "@/lib/data-cadangan";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { catatAktivitas } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Export data ke Excel (satu paket) atau ZIP (semua data). Wajib sandi login.
 * File disimpan sebentar di penyimpanan lalu diunduh lewat tautan sekali pakai (berlaku 2 menit).
 */
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const paket = typeof body.paket === "string" ? body.paket : "semua";
  const { akun, tolak } = await wajibSandiAdmin(request, body.sandi, "export data");
  if (tolak) return tolak;

  try {
    const tanggal = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    let buffer;
    let namaFile;
    let jenis;
    if (paket === "semua") {
      const hasil = await buatZipBackup({ judul: "Export semua data JOSJIS" });
      buffer = hasil.buffer;
      namaFile = `JOSJIS semua data ${tanggal}.zip`;
      jenis = "application/zip";
    } else {
      const p = PAKET.find((x) => x.id === paket);
      if (!p) return NextResponse.json({ success: false, error: "Jenis data tidak dikenal." }, { status: 400 });
      const hasil = await buatTemplate(paket, { denganData: true });
      buffer = hasil.buffer;
      namaFile = `JOSJIS ${p.nama} ${tanggal}.xlsx`;
      jenis = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }

    const path = `ekspor/${randomUUID()}/${namaFile}`;
    const { error: upErr } = await supabaseAdmin.storage.from("backup").upload(path, buffer, { contentType: jenis });
    if (upErr) throw new Error(upErr.message);
    const { data: tautan, error: urlErr } = await supabaseAdmin.storage.from("backup").createSignedUrl(path, 120, { download: namaFile });
    if (urlErr) throw new Error(urlErr.message);

    await catatAktivitas({
      authId: akun.user_id,
      aksi: "EXPORT",
      modul: "Backup & Export",
      deskripsi: paket === "semua" ? "Export semua data (ZIP)" : `Export ${PAKET.find((x) => x.id === paket)?.nama} ke Excel`,
    });
    return NextResponse.json({ success: true, url: tautan.signedUrl, namaFile, ukuran: buffer.length });
  } catch (err) {
    console.error("Export gagal:", err);
    return NextResponse.json({ success: false, error: err.message || "Export gagal." }, { status: 500 });
  }
}
