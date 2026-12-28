import { supabase } from "@/lib/supabase";

const KOLOM = "id, nomor_urut, nama_debitur, nomor_rekening_pinjaman, jaminan_utama, moral_obligasi";

async function ambilSemua(unitCode, status) {
  const hasil = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await supabase
      .from("agunan_lunas_data")
      .select(KOLOM)
      .eq("unit_excel", unitCode)
      .eq("status_pinjaman", status)
      .order("nomor_urut", { ascending: false })
      .range(dari, dari + 999);
    if (error) throw error;
    hasil.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return hasil;
}

/** Data opname satu unit: agunan aktif (di cabang) dan agunan lunas. */
export async function ambilDataOpname(unitCode) {
  const [cabang, lunas] = await Promise.all([ambilSemua(unitCode, "OUTSTANDING"), ambilSemua(unitCode, "PAID_OFF")]);
  return { cabang, lunas };
}
