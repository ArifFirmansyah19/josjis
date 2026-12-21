import { supabase } from "@/lib/supabase";

/*
 * Upgrade terpadu: Data Kol > 1, Sudah DG to 2A, Potensi DG H+1, AGF Cukup Belum Posting,
 * dan AGF Kurang Belum Posting dianggap satu debitur per nomor rekening pinjaman.
 * Upgrade di salah satu tempat disimpan ke semua tempat lewat fungsi database upgrade_terpadu.
 */

export const normRek = (v) => String(v ?? "").replace(/\D/g, "");

// Tunggakan sampai Rp200.000 boleh di-upgrade sebagai Easy Call
export const BATAS_EASYCALL = 200000;

/** Pendebetan AGF / Easy Call memakai versi NPL untuk KUR kol 3 ke atas (sama dengan di database). */
export function kategoriBaris(kategori, kol, produk) {
  if (!kategori) return null;
  const dasar = kategori.replace(/^NPL_/, "");
  const nplKur = /^0?[345]/.test(String(kol ?? "").trim().toUpperCase()) && String(produk ?? "").toUpperCase().includes("KUR");
  if (dasar === "DEBET_AGF" || dasar === "EASYCALL") return nplKur ? `NPL_${dasar}` : dasar;
  return kategori;
}

/** Status AGF Cukup dari kategori Laporan Upgrade. */
export function statusAgfDari(kategori) {
  if (!kategori) return "BELUM_UPGRADE";
  const dasar = kategori.replace(/^NPL_/, "");
  if (dasar === "DEBET_AGF") return "PENDEBETAN_AGF";
  if (dasar === "EASYCALL") return "EASYCALL";
  return "UPGRADE_LAIN";
}

/** Kategori Laporan Upgrade dari baris AGF Cukup. */
export function kategoriDariAgf(r) {
  if (!r || r.status === "BELUM_UPGRADE") return null;
  if (r.kategori_upgrade) return r.kategori_upgrade;
  return kategoriBaris(r.status === "EASYCALL" ? "EASYCALL" : "DEBET_AGF", r.kol, r.jenis_kredit);
}

/**
 * Simpan upgrade satu atau beberapa debitur ke semua tempat.
 * kategori null = kembali belum upgrade. sumber "AGF_KURANG": status AGF Kurang tidak diubah lagi.
 * timpa false: hanya mengisi yang belum punya upgrade.
 */
export async function simpanUpgradeTerpadu({ unitId, rekening, kategori, sumber = null, timpa = true }) {
  const daftar = [...new Set((rekening || []).map(normRek).filter(Boolean))];
  if (!unitId || !daftar.length) return null;
  const { data, error } = await supabase.rpc("upgrade_terpadu", {
    p_unit_id: unitId,
    p_rekening: daftar,
    p_kategori: kategori || null,
    p_sumber: sumber,
    p_timpa: timpa,
  });
  if (error) throw error;
  return data;
}
