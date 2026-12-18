import { supabase } from "@/lib/supabase";

/* Kategori Laporan Upgrade, dipakai di Laporan Upgrade dan RaportMU 2A. */

export const CATEGORY_GROUPS = [
  {
    label: "UPDATE KUALITAS",
    options: [
      { value: "UP_TO_1", label: "Up to 01" },
      { value: "RESTRU", label: "Restru" },
      { value: "DEBET_AGF", label: "Pendebetan AGF" },
      { value: "EASYCALL", label: "Easy Call 2A" },
      { value: "LUNAS", label: "Lunas" },
    ],
  },
  {
    label: "UPGRADE NPL - KUM",
    options: [
      { value: "NPL_DOWN_TO_03", label: "Down to 03" },
      { value: "NPL_UP_TO_2", label: "Up to 2" },
      { value: "NPL_LUNAS_SUBRO", label: "Lunas/Subro" },
      { value: "NPL_RESTRU", label: "Restru" },
    ],
  },
  {
    label: "UPGRADE NPL - KUR",
    options: [
      { value: "NPL_UP_TO_1", label: "Up to 01" },
      { value: "NPL_RESTRU", label: "Restru" },
      { value: "NPL_DEBET_AGF", label: "Pendebetan AGF" },
      { value: "NPL_EASYCALL", label: "Easy Call 2A" },
      { value: "NPL_LUNAS", label: "Lunas" },
    ],
  },
];

export const CATEGORY_LABEL = Object.fromEntries(
  CATEGORY_GROUPS.flatMap((group) => group.options.map((option) => [option.value, option.label])),
);

// Easy Call hanya untuk tunggakan sampai Rp200.000. Lebih dari itu tidak masuk Easy Call.
export const EASYCALL_MAX = 200000;
export const EASYCALL_KEYS = ["EASYCALL", "NPL_EASYCALL"];

/** Pesan bila ada debitur terpilih yang tidak boleh masuk kategori ini; kosong bila boleh. */
export function cekKategoriMassal(kategori, daftar) {
  if (!EASYCALL_KEYS.includes(kategori)) return "";
  const lebih = daftar.filter((d) => d.tunggakan > EASYCALL_MAX).map((d) => d.nama);
  return lebih.length
    ? `Easy Call hanya untuk tunggakan sampai Rp 200.000. Yang melebihi: ${lebih.join(", ")}.`
    : "";
}

/**
 * Simpan satu kategori untuk banyak baris sekaligus (semua berhasil atau semua gagal).
 * baris: [{ unit_id, tanggal_data, sumber_data, record_id, row_index }]
 * Catatan pemeriksaan yang sudah ada tidak ikut dikirim, jadi tidak berubah.
 */
export async function simpanKategoriMassal(baris, kategori) {
  const kini = new Date().toISOString();
  const { error } = await supabase.from("laporan_upgrade_pilihan").upsert(
    baris.map((b) => ({
      unit_id: b.unit_id,
      tanggal_data: b.tanggal_data,
      sumber_data: b.sumber_data,
      record_id: b.record_id,
      row_index: b.row_index,
      kategori,
      perlu_diperiksa: false,
      updated_at: kini,
    })),
    { onConflict: "record_id,row_index" },
  );
  if (error) throw error;
}
