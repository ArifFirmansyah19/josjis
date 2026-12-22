/*
 * Tulisan agunan seperti "SHM NO 250 AN AHMADI": dibuat dari kolom, atau dipecah lagi ke kolom.
 * Formatnya sama dengan fungsi database preview_migrasi_agunan_teks.
 */

const rapi = (v) => String(v ?? "").trim().replace(/\s+/g, " ");

export function teksAgunan(a) {
  const jenis =
    a.jenis === "SHM_NIB" ? "SHM NIB" : a.jenis === "LAINNYA" ? rapi(a.jenis_lainnya) || "AGUNAN" : rapi(a.jenis).replace(/_/g, " ") || "AGUNAN";
  const nomor = rapi(a.nomor);
  const nama = rapi(a.atas_nama);
  return `${jenis}${nomor ? ` NO ${nomor}` : ""}${nama ? ` AN ${nama}` : ""}`.toUpperCase();
}

/** "SHM NO 250 AN AHMADI" -> { jenis, jenis_lainnya, nomor, atas_nama }. Yang tidak bisa dipecah dipakai utuh. */
export function pecahTeks(teks) {
  const t = rapi(teks).toUpperCase();
  if (!t) return {};
  const m = /^(.*?)(?:\s+NO\.?\s+(.+?))?(?:\s+AN\.?\s+(.+))?$/.exec(t);
  const jenisTeks = rapi(m?.[1]);
  const jenis = jenisTeks === "SHM NIB" ? "SHM_NIB" : ["SHM", "BPKB"].includes(jenisTeks) ? jenisTeks : "LAINNYA";
  const hasil = { jenis, jenis_lainnya: jenis === "LAINNYA" ? jenisTeks : "", nomor: rapi(m?.[2]), atas_nama: rapi(m?.[3]) };
  return teksAgunan(hasil) === t ? hasil : { jenis: "LAINNYA", jenis_lainnya: t, nomor: "", atas_nama: "" };
}

/** Teks jaminan berisi beberapa agunan ("SHM NO 29 AN A, SHM NO 30 AN B") -> daftar tulisan per agunan. */
export function pisahJaminan(teks) {
  return String(teks ?? "")
    .split(/[;\n]+|,\s*(?=(?:SHM|BPKB|AJB|SKT|SPORADIK|SURAT|SERTIFIKAT|AKTA|GIRIK|LETTER)\b)/i)
    .map(rapi)
    .filter((t) => t && t !== "-");
}

// halaman tujuan membaca data kiriman ini sekali, lalu menghapusnya
export const KIRIM_PREVIEW = "josjis_kirim_preview_migrasi";
export const KIRIM_LEGAL = "josjis_kirim_migrasi_legal";
// debitur AGF Cukup yang diceklis, dikirim ke template Underlying LMAP
export const KIRIM_LMAP = "josjis_kirim_underlying_lmap";

export function simpanKiriman(kunci, isi) {
  try {
    sessionStorage.setItem(kunci, JSON.stringify(isi));
    return true;
  } catch {
    return false;
  }
}

export function ambilKiriman(kunci) {
  try {
    const isi = sessionStorage.getItem(kunci);
    sessionStorage.removeItem(kunci);
    return isi ? JSON.parse(isi) : null;
  } catch {
    return null;
  }
}
