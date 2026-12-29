import "server-only";

import { supabaseAdmin } from "@/lib/supabase-admin";
import { aktorSaatIni, asalPermintaan } from "@/lib/aktor";

type Catatan = {
  aksi: string;
  modul: string;
  deskripsi: string;
  status?: "BERHASIL" | "GAGAL" | "DITOLAK";
  data?: Record<string, unknown> | null;
  authId?: string | null;
  unitId?: string | null;
};

/** Mencatat satu aktivitas ke Audit Log. Kegagalan pencatatan tidak menggagalkan pekerjaan. */
export async function catatAktivitas(c: Catatan) {
  try {
    const { ip, ua } = await asalPermintaan();
    const { error } = await supabaseAdmin.rpc("catat_aktivitas", {
      p_auth_id: c.authId ?? aktorSaatIni(),
      p_aksi: c.aksi,
      p_modul: c.modul,
      p_deskripsi: c.deskripsi,
      p_status: c.status || "BERHASIL",
      p_data: c.data ?? null,
      p_ip: ip,
      p_ua: ua,
      p_unit_id: c.unitId ?? null,
    });
    if (error) console.error("Audit log gagal dicatat:", error.message);
  } catch (err) {
    console.error("Audit log gagal dicatat:", err);
  }
}

/** Halaman yang sedang diminta (diisi proxy.ts). */
export async function halamanDiminta(): Promise<string> {
  try {
    const { headers } = await import("next/headers");
    return (await headers()).get("x-josjis-path") || "";
  } catch {
    return "";
  }
}

const NAMA_AREA: Record<string, string> = { ADMIN: "Admin", MKS: "MKS", PENGAWAS: "Pengawas" };

/** Catat percobaan membuka halaman peran lain (mis. MKS mengetik alamat halaman Admin). */
export async function catatAksesDitolak(authId: string, peran: string, areaTujuan: string) {
  const path = await halamanDiminta();
  await catatAktivitas({
    authId,
    aksi: "AKSES DITOLAK",
    modul: "Keamanan",
    deskripsi: `${NAMA_AREA[peran] || peran} mencoba membuka halaman ${NAMA_AREA[areaTujuan] || areaTujuan}${path ? ` (${path})` : ""}`,
    status: "DITOLAK",
    data: path ? { halaman: path } : null,
  });
}
