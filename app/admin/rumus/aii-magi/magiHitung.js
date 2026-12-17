// Perhitungan premi AII MAGI (Proteksi Kecelakaan Diri Plus), meniru sheet "Calculator" + "Calculation".
import { TARIF_MAGI } from "./magiRates";

export const MAX_NP = 1000000000;
export const MAX_TENOR = 180;

function parts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

const hariKe = (p) => Date.UTC(p.y, p.m - 1, p.d) / 86400000;

// =ROUNDDOWN((mulai - lahir)/365.25, 0)
export function hitungUsia(lahir, mulai) {
  const a = parts(lahir);
  const b = parts(mulai);
  if (!a || !b) return null;
  return Math.floor((hariKe(b) - hariKe(a)) / 365.25);
}

// =EDATE(mulai, bulan): tanggal dipotong ke akhir bulan bila tidak ada
export function edate(iso, bulan) {
  const p = parts(iso);
  if (!p || !Number.isFinite(bulan)) return "";
  const total = p.m - 1 + bulan;
  const y = p.y + Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  const akhir = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = Math.min(p.d, akhir);
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Calculation!B44
export function kelompokUsia(usia) {
  if (usia === null) return null;
  if (usia < 30.1) return "A";
  if (usia < 35.1) return "B";
  if (usia < 40.1) return "C";
  if (usia < 45.1) return "D";
  if (usia < 51.1) return "E";
  return null;
}

export const RENTANG_KELOMPOK = { A: "18-30", B: "31-35", C: "36-40", D: "41-45", E: "46-51" };

/**
 * input: { nilaiPertanggungan, tanggalLahir, jangkaWaktu (bulan), tanggalMulai, tarifManual (persen, opsional) }
 */
export function hitungMagi(input) {
  const np = Number(input.nilaiPertanggungan) || 0;
  const tenor = Math.floor(Number(input.jangkaWaktu) || 0);
  const usia = hitungUsia(input.tanggalLahir, input.tanggalMulai);
  const kelompok = kelompokUsia(usia);
  const akhir = input.tanggalMulai && tenor ? edate(input.tanggalMulai, tenor) : "";

  const peringatanUsia = usia !== null && (usia < 18 || usia > 51) ? "Usia minimum 18 tahun dan usia maksimum 51 tahun" : "";

  let pesan = "";
  if (usia === null) pesan = "Tanggal lahir / tanggal mulai belum diisi";
  else if (!kelompok) pesan = "Usia di luar tabel tarif (maksimum 51 tahun)";
  else if (tenor < 1 || tenor > MAX_TENOR) pesan = `Jangka waktu 1 - ${MAX_TENOR} bulan`;
  else if (np > MAX_NP) pesan = "Maksimum nilai pertanggungan Rp 1.000.000.000";

  const tarifDefault = pesan ? null : TARIF_MAGI[kelompok][tenor - 1]; // pecahan
  const premiDefault = tarifDefault === null ? null : Math.round(tarifDefault * np);

  const manual = input.tarifManual !== null && input.tarifManual !== undefined && String(input.tarifManual).trim() !== "";
  const tarif = manual ? Number(String(input.tarifManual).replace(",", ".")) / 100 : tarifDefault;
  const premi = tarif === null || !Number.isFinite(tarif) ? null : Math.round(tarif * np);

  return {
    np,
    tenor,
    usia,
    kelompok,
    akhir,
    peringatanUsia,
    pesan,
    valid: !pesan,
    tarifDefault,
    premiDefault,
    manual: manual && Number.isFinite(tarif),
    tarif,
    premi,
  };
}
