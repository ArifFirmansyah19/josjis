import { supabase } from "@/lib/supabase";
import { fetchMasterDokumen } from "../../pk/components/pkData";

/* Ceklis kelengkapan memakai data yang sama dengan tab Dokumen di detail PK
   (master_dokumen dan pk_dokumen), jadi centang di satu tempat tampil di keduanya. */

export const SELESAI = ["ADA", "DIVERIFIKASI"];
const HALAMAN = 1000;

const KATEGORI = [
  ["PK", "Dokumen PK"],
  ["PASANGAN", "Pasangan"],
  ["IDEB", "IDEB"],
  ["AGUNAN", "Agunan"],
  ["PENGIKATAN", "Pengikatan"],
  ["ASURANSI", "Asuransi"],
  ["MIGRASI", "Migrasi"],
  ["BAST", "BAST"],
  ["LAINNYA", "Lainnya"],
];

// Supabase membatasi 1.000 baris sekali ambil
async function ambilSemua(buat) {
  const hasil = [];
  for (let dari = 0; ; dari += HALAMAN) {
    const { data, error } = await buat().range(dari, dari + HALAMAN - 1);
    if (error) throw error;
    hasil.push(...data);
    if (data.length < HALAMAN) return hasil;
  }
}

/** [{ judul, dokumen: [{ id, nama }] }] berurutan sesuai kategori. */
export async function ambilDaftarDokumen() {
  const master = await fetchMasterDokumen();
  return KATEGORI.map(([id, judul]) => ({
    judul,
    dokumen: master.filter((d) => (d.kategori || "LAINNYA") === id),
  })).filter((g) => g.dokumen.length);
}

export function ambilPk(unitId) {
  return ambilSemua(() =>
    supabase
      .from("pk")
      .select("id, mks_id, nama_debitur, nomor_pk, nomor_aplikasi, nomor_ktp, tanggal_pk, limit_kredit, jenis_pengajuan_kredit")
      .eq("unit_id", unitId)
      .order("tanggal_pk", { ascending: false, nullsFirst: true })
      .order("id"),
  );
}

/** Dokumen yang sudah ada di semua PK unit: { pkId: Set(documentId) } */
export async function ambilProgres(unitId) {
  const baris = await ambilSemua(() =>
    supabase
      .from("pk_dokumen")
      .select("id, pk_id, document_id, pk!inner(unit_id)")
      .eq("pk.unit_id", unitId)
      .in("status", SELESAI)
      .order("id"),
  );
  const peta = {};
  baris.forEach((b) => (peta[b.pk_id] ??= new Set()).add(b.document_id));
  return peta;
}

/** Ceklis satu PK: { documentId: { status, metadata } } */
export async function ambilCeklis(pkId) {
  const { data, error } = await supabase.from("pk_dokumen").select("document_id, status, metadata").eq("pk_id", pkId);
  if (error) throw error;
  return Object.fromEntries(data.map((d) => [d.document_id, { status: d.status, metadata: d.metadata || {} }]));
}

export async function simpanCeklis(pkId, baris) {
  const waktu = new Date().toISOString();
  const { data, error } = await supabase
    .from("pk_dokumen")
    .upsert(
      baris.map((b) => ({ pk_id: pkId, updated_at: waktu, ...b })),
      { onConflict: "pk_id,document_id" },
    )
    .select("id");
  if (error) throw error;
  if (data.length !== baris.length) throw new Error("Ceklis tidak tersimpan.");
}
