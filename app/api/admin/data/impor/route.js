import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { wajibAdmin, wajibSandiAdmin } from "@/lib/sandi-admin";
import { bacaBerkas, imporData } from "@/lib/data-cadangan";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { catatAktivitas } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const gagal = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

/**
 * Langkah 1 (aksi "unggah"): minta tautan unggah, file dikirim browser langsung ke penyimpanan (tidak dibatasi 4,5 MB).
 * Langkah 2 (aksi "periksa" / "simpan"): server membaca file dari penyimpanan atau dari backup tersimpan.
 * Restore dari backup (ZIP) wajib sandi login.
 */
export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return gagal("Format permintaan tidak valid.");
  }

  if (body.aksi === "unggah") {
    const { tolak } = await wajibAdmin(request);
    if (tolak) return tolak;
    const nama = String(body.namaFile || "data.xlsx").replace(/[^\w.\- ]/g, "_").slice(0, 120);
    if (!/\.(xlsx|zip)$/i.test(nama)) return gagal("Pilih file Excel (.xlsx) atau ZIP backup.");
    const path = `impor/${randomUUID()}/${nama}`;
    const { data, error } = await supabaseAdmin.storage.from("backup").createSignedUploadUrl(path);
    if (error) return gagal(error.message, 500);
    return NextResponse.json({ success: true, path, token: data.token });
  }

  const simpan = body.aksi === "simpan";
  let path = typeof body.path === "string" ? body.path : "";
  let namaFile = path.split("/").pop() || "";

  if (body.backup_id) {
    const { data: b } = await supabaseAdmin.from("backup_riwayat").select("path, nama_file").eq("id", body.backup_id).maybeSingle();
    if (!b) return gagal("Backup tidak ditemukan.", 404);
    path = b.path;
    namaFile = b.nama_file;
  } else if (!path.startsWith("impor/")) {
    return gagal("File belum diunggah.");
  }

  const isZip = /\.zip$/i.test(namaFile);
  const cek = isZip && simpan ? await wajibSandiAdmin(request, body.sandi, "restore backup") : await wajibAdmin(request);
  if (cek.tolak) return cek.tolak;

  try {
    const { data: blob, error } = await supabaseAdmin.storage.from("backup").download(path);
    if (error || !blob) return gagal("File tidak bisa dibaca dari penyimpanan.", 500);
    const buffer = Buffer.from(await blob.arrayBuffer());
    const { tabel, dariBackup, dariJson } = await bacaBerkas(buffer, namaFile);
    if (!Object.keys(tabel).length) return gagal("Tidak ada sheet/tabel yang dikenali di file ini.");

    const db = simpan ? await createSupabaseServerClient() : undefined;
    const hasil = await imporData(tabel, { simpan, dariBackup, dariJson, db });

    if (simpan) {
      await catatAktivitas({
        authId: cek.akun.user_id,
        aksi: isZip ? "RESTORE" : "IMPOR",
        modul: "Backup & Export",
        deskripsi: `${isZip ? "Restore" : "Import"} ${namaFile}: ${hasil.totalTersimpan} baris tersimpan${hasil.totalMasalah ? `, ${hasil.totalMasalah} masalah` : ""}`,
        status: hasil.totalMasalah && !hasil.totalTersimpan ? "GAGAL" : "BERHASIL",
      });
      if (path.startsWith("impor/")) await supabaseAdmin.storage.from("backup").remove([path]);
    }
    return NextResponse.json({ success: true, isZip, ...hasil });
  } catch (err) {
    console.error("Import gagal:", err);
    return gagal(err.message || "File tidak bisa dibaca.", 500);
  }
}
