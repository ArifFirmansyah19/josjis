import { supabase } from "@/lib/supabase";

/*
 * Rencana Pipeline KUM/KUR (tabel rencana_pipeline).
 * Setiap tanggal 1 daftarnya mulai kosong; bulan sebelumnya tersimpan dan hanya bisa dilihat.
 * Bulan, unit, nama SGP, dan batas akses ditentukan database (RLS).
 */

export const AREA = "JAMBI";
export const CLUSTER = "BUNGO";
// sama dengan pilihan di template Excel
export const PRODUK = ["KUM", "KUR"];
export const SEGMEN = ["PERDAGANGAN", "TELCO", "WARUNG&JASA", "PASAR", "PERTANIAN&PERKEBUNAN", "PERIKANAN", "OIL&GAS", "LOGISTIK"];
export const PROGRESS = ["Collect Data", "OTS", "Scoring", "SPPK", "Booking", "Batal"];
export const KETERANGAN = ["NEW", "TOP UP"];

const KOLOM = "id, bulan, mks_id, nama_sgp, nama_cadeb, nik_cadeb, produk, limit_kredit, tanggal_rencana, segmen, progress, keterangan";

/** Tanggal 1 bulan berjalan menurut WIB, "2026-12-01". */
export const bulanKini = () => `${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()).slice(0, 7)}-01`;
export const namaBulan = (bulan) =>
  new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${bulan}T00:00:00Z`));
export const tanggalTeks = (iso) => String(iso || "").split("-").reverse().join("/");
export const titik = (n) => (Number(n) || 0).toLocaleString("id-ID");
export const juta = (n) => ((Number(n) || 0) / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 });

/** "14122026" menjadi "14/12/2026" sambil diketik. */
export const ketikTanggal = (teks) => {
  const a = String(teks).replace(/\D/g, "").slice(0, 8);
  return [a.slice(0, 2), a.slice(2, 4), a.slice(4)].filter(Boolean).join("/");
};
/** "14/12/2026" menjadi "2026-12-14"; kosong bila tanggalnya tidak ada. */
export const bacaTanggal = (teks) => {
  const c = /^(\d{2})\/(\d{2})\/(20\d{2})$/.exec(String(teks).trim());
  if (!c) return "";
  const iso = `${c[3]}-${c[2]}-${c[1]}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : "";
};

/** Jumlah per produk; yang Batal tidak dihitung. */
export function hitungPipeline(baris) {
  const jumlah = (d) => ({ noa: d.length, limit: d.reduce((t, b) => t + Number(b.limit_kredit), 0) });
  const jalan = baris.filter((b) => b.progress !== "Batal");
  return {
    KUM: jumlah(jalan.filter((b) => b.produk === "KUM")),
    KUR: jumlah(jalan.filter((b) => b.produk === "KUR")),
    total: jumlah(jalan),
    batal: baris.length - jalan.length,
  };
}

const pesanGalat = (error) => {
  if (error.code === "42501") return "Data ini tidak bisa diubah. Daftar bulan lalu sudah dikunci, atau datanya bukan milik unit Anda.";
  if (error.code === "22023") return error.message;
  if (error.code === "23514") return "Isian belum sesuai. Periksa NIK, limit, dan pilihannya.";
  return "Data gagal diproses. Periksa koneksi internet, lalu coba lagi.";
};
const periksa = ({ data, error }) => {
  if (error) {
    console.error("Pipeline:", error);
    throw new Error(pesanGalat(error));
  }
  return data;
};

export async function ambilPipeline(unitId, bulan) {
  return periksa(
    await supabase.from("rencana_pipeline").select(KOLOM).eq("unit_id", unitId).eq("bulan", bulan).order("nama_sgp").order("created_at"),
  );
}

/** Bulan-bulan lama yang ada isinya, terbaru di depan. */
export async function bulanLama(unitId) {
  const data = periksa(
    await supabase
      .from("rencana_pipeline")
      .select("bulan")
      .eq("unit_id", unitId)
      .lt("bulan", bulanKini())
      .order("bulan", { ascending: false })
      .limit(1000),
  );
  return [...new Set(data.map((b) => b.bulan))];
}

export async function simpanPipeline(id, isi) {
  const tabel = supabase.from("rencana_pipeline");
  const data = periksa(await (id ? tabel.update(isi).eq("id", id) : tabel.insert(isi)).select(KOLOM));
  if (!data.length) throw new Error("Data tidak ditemukan atau sudah dikunci. Muat ulang halaman.");
  return data[0];
}

export async function hapusPipeline(id) {
  const data = periksa(await supabase.from("rencana_pipeline").delete().eq("id", id).select("id"));
  if (!data.length) throw new Error("Data tidak ditemukan atau sudah dikunci. Muat ulang halaman.");
}
