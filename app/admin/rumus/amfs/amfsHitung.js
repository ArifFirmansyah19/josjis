// Perhitungan premi AMFS CLP Micro Plus (Plan 1), meniru rumus sheet "Input" dan "Discount".
import { TABEL_KSM_22, TABEL_KSM_30, TABEL_KUMKUR_20 } from "./amfsRates";

export const JENIS_KREDIT = [
  "Plan 1 - KUM 20%",
  "Plan 1 - KUM 22%",
  "Plan 1 - KUM 30%",
  "Plan 1 - KUR 20%",
  "Plan 1 - KUR 22%",
  "Plan 1 - KUR 30%",
];

// segmen -> tabel (sesuai Premium Table AM15:AN24 untuk Plan 1)
const SEGMEN = {
  "KUM/KUR 20%": TABEL_KUMKUR_20,
  "KUM/KUR 22%": TABEL_KSM_22,
  "KUM/KUR 30%": TABEL_KSM_30,
  "KSM 22%": TABEL_KSM_22,
  "KSM 30%": TABEL_KSM_30,
};

// batas tenor untuk usia 61-65 (Premium Table AP3:AQ7)
const MAX_TENOR = { 61: 14, 62: 13, 63: 12, 64: 11, 65: 10 };

// ROUND seperti Excel (setengah menjauhi nol)
export function bulat(x, d = 0) {
  const f = 10 ** d;
  const v = Math.abs(x) * f;
  const r = Math.round(v + 1e-9) / f;
  return x < 0 ? -r : r;
}

function parts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

export const segmenDari = (jenis) => (/KSM/.test(jenis) ? jenis.replace(/^Plan 1 - /, "") : `KUM/KUR ${String(jenis).split(" ").pop()}`);

// usia masuk = ulang tahun terakhir pada tanggal mulai kredit
export function hitungUsia(lahir, mulai) {
  const a = parts(lahir);
  const b = parts(mulai);
  if (!a || !b) return null;
  const sudah = b.m > a.m || (b.m === a.m && b.d >= a.d);
  return b.y - a.y - (sudah ? 0 : 1);
}

function tambahTanggal(iso, tahun, bulan) {
  const p = parts(iso);
  if (!p) return "";
  // Excel DATE menggeser bulan/hari yang melebihi batas
  const d = new Date(Date.UTC(p.y + tahun, p.m - 1 + bulan, p.d));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/**
 * input: { tanggalLahir, tanggalMulai, masaKredit (bulan), uangPertanggungan, jenisKredit }
 */
export function hitungAmfs(input) {
  const tenor = Math.floor(Number(input.masaKredit) || 0);
  const sa = Number(input.uangPertanggungan) || 0;
  const segmen = segmenDari(input.jenisKredit || JENIS_KREDIT[0]);
  const ksm = segmen.startsWith("KSM");
  const usia = hitungUsia(input.tanggalLahir, input.tanggalMulai);
  const termYear = Math.floor(tenor / 12);
  const termMonth = tenor % 12;

  // validasi (Input!D7, D9, D11)
  let cekTenor = "OK";
  if (!ksm) {
    if (termYear < 1 || termYear > 5 || (termYear === 5 && termMonth > 0)) cekTenor = "Range Tenor adalah 1 - 5 tahun";
  } else if (termYear < 1 || termYear > 15 || (termYear === 15 && termMonth > 0)) {
    cekTenor = "Range Tenor adalah 1 - 15 tahun";
  } else if (usia >= 61 && usia <= 65 && termYear + termMonth / 12 > MAX_TENOR[usia]) {
    cekTenor = `Maksimum tenor untuk usia ${usia} tahun adalah ${MAX_TENOR[usia]} tahun`;
  }
  const cekUsia = usia === null ? "Tanggal lahir / mulai kredit belum diisi" : usia < 18 || usia > 65 ? "Range Usia Masuk adalah 18 - 65 tahun" : "OK";
  const maxSa = ksm ? 1e9 : 500000000;
  const cekSa = sa > maxSa ? `Max SA = ${ksm ? "1,000,000,000" : "500,000,000"}` : sa < 5000000 ? "Min SA = 5,000,000" : "OK";
  const valid = cekTenor === "OK" && cekUsia === "OK" && cekSa === "OK";
  const pesan = valid ? "" : cekTenor !== "OK" ? cekTenor : cekUsia !== "OK" ? cekUsia : cekSa;

  // masa asuransi (Input BMRI!C41, E41, C43) — mengikuti rumus asli
  const masaTahun = (tenor % 12) + 1 === 12 ? Math.floor(tenor / 12) + 1 : Math.floor(tenor / 12);
  const masaBulan = (tenor % 12) + 1 === 12 ? 0 : (tenor % 12) + 1;
  const akhirAsuransi = input.tanggalMulai ? tambahTanggal(input.tanggalMulai, masaTahun, masaBulan) : "";

  let rateB = null;
  let rateC = null;
  let rate = null;
  let premiTepat = null;
  let premi = null;
  if (valid) {
    const tabel = SEGMEN[segmen];
    const baris = tabel[usia];
    rateB = baris[termYear - 1];
    rateC = termYear === (ksm ? 15 : 5) ? 0 : baris[termYear];
    rate = bulat(rateB + (rateC - rateB) * (termMonth / 12), 2);
    premiTepat = (rate * sa) / 1000; // Input!I21 (tanpa pembulatan, kelas S tanpa extra premi)
    premi = bulat(premiTepat, 0); // Input!C21
  }

  return {
    segmen,
    usia,
    tenor,
    termYear,
    termMonth,
    masaTahun,
    masaBulan,
    akhirAsuransi,
    valid,
    pesan,
    cekUsia,
    rateB,
    rateC,
    rate,
    premi,
    premiTepat,
  };
}

// sheet Discount: diskon 18% untuk usia di atas 40 tahun (bisa diubah manual)
export const diskonDefault = (usia) => (usia !== null && usia > 40 ? 18 : 0);

export function hitungDiskon(hasil, diskonPersen) {
  if (!hasil.valid) return { diskon: null, premiFinal: null };
  const d = Number(diskonPersen) || 0;
  return { diskon: d, premiFinal: bulat(hasil.premiTepat * (1 - d / 100), 0) };
}
