import { NextResponse } from "next/server";
import { rapikanBackupOtomatis, simpanBackup } from "@/lib/data-cadangan";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { catatAktivitas } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Backup otomatis harian (dipanggil Vercel Cron, lihat vercel.json).
 * Wajib header Authorization: Bearer CRON_SECRET (diisi otomatis oleh Vercel bila CRON_SECRET diatur).
 */
export async function GET(request) {
  const rahasia = process.env.CRON_SECRET;
  if (!rahasia || request.headers.get("authorization") !== `Bearer ${rahasia}`) {
    return NextResponse.json({ success: false }, { status: 401 });
  }
  try {
    const hasil = await simpanBackup({ jenis: "OTOMATIS", dibuatOleh: "Backup otomatis" });
    const dihapus = await rapikanBackupOtomatis(14);

    // file export dan unggahan import yang tertinggal lebih dari sehari dibersihkan
    for (const folder of ["ekspor", "impor"]) {
      const { data: isi } = await supabaseAdmin.storage.from("backup").list(folder, { limit: 1000 });
      const lama = (isi || []).filter((f) => !f.created_at || Date.now() - new Date(f.created_at).getTime() > 86400000);
      for (const d of lama) {
        const { data: berkas } = await supabaseAdmin.storage.from("backup").list(`${folder}/${d.name}`, { limit: 100 });
        const paths = (berkas || []).map((f) => `${folder}/${d.name}/${f.name}`);
        if (paths.length) await supabaseAdmin.storage.from("backup").remove(paths);
      }
    }

    await catatAktivitas({ authId: null, aksi: "BACKUP", modul: "Backup & Export", deskripsi: `Backup otomatis ${hasil.riwayat.nama_file} (${hasil.jumlahBaris} baris)` });
    return NextResponse.json({ success: true, file: hasil.riwayat.nama_file, dihapus });
  } catch (err) {
    console.error("Backup otomatis gagal:", err);
    await catatAktivitas({ authId: null, aksi: "BACKUP", modul: "Backup & Export", deskripsi: `Backup otomatis gagal: ${err.message}`, status: "GAGAL" });
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
