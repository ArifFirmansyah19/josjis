/* Pembaca nilai sel Excel untuk import PK: teks, tanggal, angka, nomor panjang, dan pilihan. */

import { parseAngka, titleCase } from "./pkData";

/* ---------- pembaca nilai sel ---------- */

export const teks = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (v instanceof Date) return "";
  return String(v).trim();
};
export const kunciKolom = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const rapat = (s) => String(s || "").replace(/\s+/g, " ").trim();

function isoDari(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 1900 || y > 2200) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// tanggal: serial Excel, dd/mm/yyyy, dd-mm-yyyy, atau yyyy-mm-dd
export function bacaTanggal(v) {
  if (v === null || v === undefined || v === "") return { value: "" };
  if (v instanceof Date) {
    const iso = isoDari(v.getFullYear(), v.getMonth() + 1, v.getDate());
    return iso ? { value: iso } : { error: "Tanggal tidak valid." };
  }
  if (typeof v === "number") {
    if (v < 1 || v > 80000) return { error: "Tanggal tidak valid." };
    const d = new Date(Math.round((v - 25569) * 86400000));
    const iso = isoDari(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    return iso ? { value: iso } : { error: "Tanggal tidak valid." };
  }
  const s = String(v).trim();
  let m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (m) {
    const iso = isoDari(Number(m[3]), Number(m[2]), Number(m[1]));
    return iso ? { value: iso } : { error: `Tanggal "${s}" tidak valid.` };
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) {
    const iso = isoDari(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { value: iso } : { error: `Tanggal "${s}" tidak valid.` };
  }
  return { error: `Tanggal "${s}" tidak dikenali. Pakai format dd/mm/yyyy.` };
}

export function bacaAngka(v, { min = 0, ribuan = true } = {}) {
  if (v === null || v === undefined || v === "") return { value: null };
  const n = typeof v === "number" ? v : parseAngka(String(v), ribuan);
  if (n === null) return { value: null };
  if (!Number.isFinite(n)) return { error: `Angka "${v}" tidak valid.` };
  if (n < min) return { error: `Angka tidak boleh kurang dari ${min}.` };
  return { value: n };
}

// nomor panjang (NIK, rekening) harus tersimpan sebagai teks supaya tidak terpotong Excel
export function bacaNomor(v, { panjangMin, label }) {
  if (v === null || v === undefined || v === "") return { value: "" };
  if (typeof v === "number") {
    if (v >= 1e15) return { error: `${label} terpotong oleh Excel. Ubah kolom menjadi format Teks lalu isi ulang.` };
    return { value: String(Math.round(v)) };
  }
  const s = String(v).replace(/[\s'`]/g, "");
  if (panjangMin && s.length < panjangMin) return { error: `${label} kurang dari ${panjangMin} digit.` };
  return { value: s };
}

export const cocok = (v, daftar) => {
  const t = kunciKolom(v);
  return daftar.find((d) => kunciKolom(d) === t) || null;
};

/* ---------- pembuat kolom: tiap fungsi menghasilkan parse(nilaiMentah) -> { value } | { error } ---------- */

const kosong = (v) => teks(v) === "";

export const bacaTeks = (v) => ({ value: rapat(teks(v)) || null });
export const bacaJudul = (v) => ({ value: titleCase(rapat(teks(v))) || null });
export const bacaTgl = (v) => {
  const t = bacaTanggal(v);
  return t.error ? t : { value: t.value || null };
};
// persen: "0.125" berarti nol koma, bukan ribuan
export const bacaPersen = (v) => bacaAngka(v, { ribuan: false });

export const bacaBulat = (label, min = 0, maks = Infinity) => (v) => {
  const a = bacaAngka(v);
  if (a.error || a.value === null) return a;
  return Number.isInteger(a.value) && a.value >= min && a.value <= maks
    ? a
    : { error: `${label} harus bilangan bulat${maks === Infinity ? "" : ` ${min} sampai ${maks}`}.` };
};

export const nomor = (label, { digit } = {}) => (v) => {
  const n = bacaNomor(v, { label });
  if (n.error) return n;
  if (!n.value) return { value: null };
  if (digit && !new RegExp(`^\\d{${digit}}$`).test(n.value)) return { error: `${label} harus ${digit} digit angka.` };
  return n;
};
export const nomorAngka = (label) => (v) => {
  const n = nomor(label)(v);
  return n.error || n.value === null || /^\d+$/.test(n.value) ? n : { error: `${label} hanya boleh angka.` };
};

/** Pilihan { value, label }: boleh ditulis label maupun kodenya. awal dipakai bila sel kosong. */
export const pilih = (label, daftar, awal = null) => (v) => {
  if (kosong(v)) return { value: awal };
  const t = kunciKolom(v);
  const ada = daftar.find((d) => [d.label, d.value, ...(d.alias || [])].some((x) => kunciKolom(x) === t));
  return ada ? { value: ada.value } : { error: `${label} harus salah satu dari ${daftar.map((d) => d.label).join(", ")}.` };
};

export const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
// ejaan lain yang umum dipakai
const SEBUTAN_BULAN = { pebruari: 2, peb: 2, ags: 8, agt: 8, sept: 9, nopember: 11, nop: 11 };

/** Nama bulan (November, Nov) atau angkanya (11) -> 1 sampai 12. */
export function bacaBulan(v) {
  const t = teks(v).toLowerCase().replace(/\.$/, "");
  if (!t) return { value: null };
  const n = /^\d{1,2}$/.test(t)
    ? Number(t)
    : SEBUTAN_BULAN[t] || BULAN.findIndex((b) => b.toLowerCase() === t || b.slice(0, 3).toLowerCase() === t) + 1;
  return n >= 1 && n <= 12 ? { value: n } : { error: `"${teks(v)}" bukan nama bulan. Contoh: November.` };
}

/** Gabungkan tanggal, bulan, dan tahun menjadi yyyy-mm-dd; ditolak bila tanggalnya tidak ada (31 November). */
export function gabungTanggal(hari, bulan, tahun) {
  const iso = isoDari(tahun, bulan, hari);
  return iso ? { value: iso } : { error: `Tanggal ${hari} ${BULAN[bulan - 1]} ${tahun} tidak ada di kalender.` };
}

/** Dua pilihan: sel berisi `ya` menjadi true, `tidak` menjadi false. */
export const duaPilihan = (label, ya, tidak, awal = false) => (v) => {
  if (kosong(v)) return { value: awal };
  const t = kunciKolom(v);
  if (t === kunciKolom(ya)) return { value: true };
  if (t === kunciKolom(tidak)) return { value: false };
  return { error: `${label} harus ${ya} atau ${tidak}.` };
};
