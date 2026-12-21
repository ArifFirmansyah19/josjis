import { supabase } from "@/lib/supabase";
import { gabungUntukDisimpan } from "@/lib/easycall-detail";
import { CABANG, KOL_LEBIH_1, prosesEasyCall, prosesKol } from "@/lib/raportmu-lokal";

const JENIS = {
  kol: { db: "DUA_A", nama: "Kol > 1", ambil: prosesKol },
  ec: { db: "EASYCALL", nama: "Easy Call", ambil: prosesEasyCall },
  // Rek Sudah DG to 2 dan Potensi DG H+1 dari file Detail Rek Easy Call; menggantikan Easy Call yang tersimpan
  ecDetail: { db: "EASYCALL", nama: "Easy Call", ambil: (file, cabang) => ({ data: gabungUntukDisimpan(file).filter((r) => r[3] === cabang) }) },
};

const rapikan = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

/** Selisih total bade Kol > 1 dengan sheet PortUnit; kosong bila cocok. */
export function selisihPortUnit(raport) {
  return CABANG.flatMap((cabang) => {
    const { bade, pembanding } = prosesKol(raport, cabang);
    if (pembanding !== null && Math.abs(pembanding - bade) < 0.01) return [];
    const angka = (n) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
    return [
      pembanding === null
        ? `${cabang}: angka pembanding di sheet PortUnit tidak ditemukan.`
        : `${cabang}: hasil ${angka(bade)} juta, di PortUnit ${angka(pembanding)} juta.`,
    ];
  });
}

/**
 * Simpan hasil proses JKK 1 dan JKK 2 per MKS ke raportmu_hasil, menggantikan hasil
 * sebelumnya. Semua nama MKS diperiksa dulu; bila ada yang tidak dikenal, tidak ada
 * yang disimpan.
 */
export async function simpanHasil(jenis, raport) {
  const { db, ambil } = JENIS[jenis];

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth?.user) throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");

  const { data: unit, error: unitError } = await supabase.from("unit").select("id, nama_unit").in("nama_unit", [...CABANG]);
  if (unitError) throw unitError;
  const idUnit = Object.fromEntries((unit || []).map((u) => [u.nama_unit, u.id]));
  const hilang = CABANG.filter((c) => !idUnit[c]);
  if (hilang.length) throw new Error(`Data unit ${hilang.join(", ")} tidak ditemukan di Master Data > Unit.`);

  const { data: mks, error: mksError } = await supabase
    .from("mks")
    .select("id, pegawai:pegawai_id!inner(nama, unit_id)")
    .in("pegawai.unit_id", Object.values(idUnit));
  if (mksError) throw mksError;
  const idMks = new Map((mks || []).map((m) => [`${m.pegawai.unit_id}|${rapikan(m.pegawai.nama)}`, m.id]));

  const kelompok = new Map();
  const asing = new Set();
  let jumlah = 0;
  CABANG.forEach((cabang) => {
    ambil(raport, cabang).data.forEach((baris) => {
      const nama = String(baris[30] ?? "").trim();
      const id = idMks.get(`${idUnit[cabang]}|${rapikan(nama)}`);
      if (!id) {
        asing.add(nama || "(nama MKS kosong)");
        return;
      }
      if (!kelompok.has(id)) kelompok.set(id, { unit_id: idUnit[cabang], mks_id: id, data: [] });
      kelompok.get(id).data.push(baris);
      jumlah += 1;
    });
  });
  if (asing.size) {
    throw new Error(`Belum disimpan. Nama MKS ini tidak ada di Pegawai Unit: ${[...asing].join(", ")}.`);
  }

  const isi = [...kelompok.values()].map((k) => ({
    ...k,
    jenis_data: db,
    tanggal_data: hariIni(),
    nama_file: raport.name,
    total_rows: k.data.length,
    saved_by: auth.user.id,
    updated_at: new Date().toISOString(),
  }));
  if (isi.length) {
    const { error } = await supabase.from("raportmu_hasil").upsert(isi, { onConflict: "mks_id,jenis_data" });
    if (error) throw error;
  }

  // hasil lama milik MKS yang tidak ada di file baru
  let hapus = supabase.from("raportmu_hasil").delete().eq("jenis_data", db).in("unit_id", Object.values(idUnit));
  if (isi.length) hapus = hapus.not("mks_id", "in", `(${isi.map((i) => i.mks_id).join(",")})`);
  const { error: hapusError } = await hapus;
  if (hapusError) throw new Error(`Data baru tersimpan, tetapi data lama belum terhapus. Coba sekali lagi. ${hapusError.message || ""}`);

  return { jumlah, mks: isi.length };
}

/** Nama file Easy Call yang tersimpan hari ini. */
export async function easyCallHariIni() {
  const { data, error } = await supabase
    .from("raportmu_hasil")
    .select("nama_file")
    .eq("jenis_data", "EASYCALL")
    .eq("tanggal_data", hariIni());
  if (error) throw error;
  return [...new Set((data || []).map((d) => d.nama_file))];
}

export const namaProses = (jenis) => JENIS[jenis].nama;
export { KOL_LEBIH_1 };
