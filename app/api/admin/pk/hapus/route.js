import { NextResponse } from "next/server";
import { izinAdmin } from "@/lib/akun-sesi";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const gagal = (error, status = 400) => NextResponse.json({ success: false, error }, { status });

/*
 * Hapus satu PK beserta semua proses yang terhubung. Datanya dihapus fungsi hapus_pk_semua
 * (semua atau tidak sama sekali), lalu foto dan dokumennya dihapus dari penyimpanan.
 */
export async function POST(request) {
  try {
    const tolak = await izinAdmin(request);
    if (tolak) return tolak;
    const { id } = await request.json().catch(() => ({}));
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id || "")) return gagal("PK tidak dikenal.");

    // dijalankan dengan sesi Admin yang login, bukan kunci server
    const supabase = await createSupabaseServerClient();
    const { data: berkas, error } = await supabase.rpc("hapus_pk_semua", { p_pk_id: id });
    if (error) {
      console.error("Hapus PK:", error);
      // P0001 dan P0002: pesan yang ditulis fungsi itu sendiri
      return gagal(/^P000[12]$/.test(error.code) ? error.message : "PK gagal dihapus. Tidak ada data yang terhapus.", 409);
    }

    const perEmber = {};
    (berkas || []).forEach(({ ember, jalur }) => (perEmber[ember] ??= []).push(jalur));
    let berkasGagal = 0;
    for (const [ember, jalur] of Object.entries(perEmber)) {
      const { error: galat } = await supabaseAdmin.storage.from(ember).remove(jalur);
      if (!galat) continue;
      berkasGagal += jalur.length;
      console.error(`Hapus PK, berkas di ${ember} belum terhapus:`, jalur, galat);
    }
    return NextResponse.json({ success: true, berkasGagal });
  } catch (err) {
    console.error("Hapus PK:", err);
    return gagal("Server gagal memproses penghapusan. Muat ulang daftar PK untuk memastikan.", 500);
  }
}
