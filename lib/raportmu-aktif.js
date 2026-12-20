import { supabase } from "@/lib/supabase";
import { daftarPinjaman } from "@/lib/raportmu-lokal";

/*
 * Pinjaman aktif dari RaportMU terbaru yang tersimpan di database (raportmu_aktif).
 * Diganti otomatis saat Admin mengunggah file yang tanggal datanya sama atau lebih baru.
 * Batas lihat ditegakkan RLS: Admin semua, MKS hanya debitur miliknya sendiri.
 */

export async function infoAktif() {
  const { data, error } = await supabase
    .from("raportmu_aktif_info")
    .select("posisi, mks_asing, diperbarui_at")
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function semuaBaris() {
  const hasil = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await supabase.from("raportmu_aktif").select("id, data").order("id").range(dari, dari + 999);
    if (error) throw error;
    hasil.push(...data.map((b) => b.data));
    if (data.length < 1000) return hasil;
  }
}

/** { info, baris, pinjaman }; info null bila belum ada RaportMU yang tersimpan. */
export async function muatPinjamanAktif() {
  let info = await infoAktif();
  for (let ulang = 0; info; ulang++) {
    const baris = await semuaBaris();
    // datanya bisa diganti di tengah pengambilan; ambil lagi supaya tidak tercampur
    const kini = await infoAktif();
    if (kini?.diperbarui_at === info.diperbarui_at || ulang >= 2) return { info: kini, baris, pinjaman: daftarPinjaman({ baris }) };
    info = kini;
  }
  return { info: null, baris: [], pinjaman: [] };
}

export const tanggalPanjang = (iso) =>
  iso ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(`${iso}T00:00:00+07:00`)) : "-";
