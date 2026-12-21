/*
 * Pembaca file "Detail Rek Easy Call": sumber data Easy Call selain RaportMU.
 * Hasilnya disusun dengan urutan kolom yang sama dengan baris RaportMU, supaya tabel,
 * advis, buka blokir, dan kirim tagihan memakai kode yang sama.
 */
import { CABANG } from "./raportmu-lokal.js";
import { angkaRupiah } from "./advis-titipan.js";
import { unitDariTeks } from "./unit.js";

export const SHEET_DETAIL = "Rek Sudah DG to 2";
export const SHEET_POTENSI = "Potensi DG H+1";

// Asal baris ditulis di kolom easy_coll (28) saat disimpan, supaya kedua daftar bisa dipisah lagi
const ASAL = 28;
const tandai = (baris, asal) => baris.map((r) => Object.assign([...r], { [ASAL]: asal }));

/** Baris Easy Call tersimpan yang berasal dari Potensi DG H+1. */
export const barisPotensi = (r) => r?.[ASAL] === SHEET_POTENSI;

/** Kedua daftar untuk disimpan. Rekening yang sudah DG tidak diulang di potensi. */
export function gabungUntukDisimpan({ baris, potensi }) {
  const sudah = new Set(baris.map((r) => r[5]));
  return [...tandai(baris, SHEET_DETAIL), ...tandai((potensi || []).filter((r) => !sudah.has(r[5])), SHEET_POTENSI)];
}

// kolom di file -> urutan kolom di baris RaportMU
const KOLOM = { mbu: 3, acctno: 5, debitur: 6, sisa_tunggakan: 24, rek_agf: 25, offcr_name: 30 };
// dipakai Laporan Upgrade; cbal dalam rupiah, di baris RaportMU dalam juta
const TAMBAHAN = ["cbal", "carcd", "produk_2"];

const rapikan = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const kunci = (value) => rapikan(value).toLowerCase().replace(/[^a-z0-9]/g, "");

// nama unit (sesuai Master Data > Unit) dari kolom mbu
function unitDari(mbu) {
  return unitDariTeks(rapikan(mbu))?.name || "";
}

const rekening = (value) => {
  const teks = rapikan(value).replace(/^'/, "");
  return /[1-9]/.test(teks) ? teks : "";
};

/** isi: baris-baris sheet apa adanya. Hasilnya hanya debitur JKK 1 dan JKK 2, JKK 1 di atas. */
export function susunDetail(isi, sheet = SHEET_DETAIL) {
  const nama = Object.keys(KOLOM);
  let judul = -1;
  let letak = [];
  isi.slice(0, 50).forEach((baris, i) => {
    const sel = Array.from(baris || [], kunci);
    const posisi = nama.map((n) => sel.indexOf(kunci(n)));
    if (posisi.filter((p) => p >= 0).length > letak.filter((p) => p >= 0).length) {
      judul = i;
      letak = posisi;
    }
  });
  const kurang = nama.filter((_, i) => !(letak[i] >= 0));
  if (kurang.length) throw new Error(`Kolom ${kurang.join(", ")} tidak ditemukan di sheet "${sheet}".`);
  const kolomJudul = Array.from(isi[judul], kunci);
  const [cbal, carcd, produk] = TAMBAHAN.map((n) => kolomJudul.indexOf(kunci(n)));

  const hasil = [];
  isi.slice(judul + 1).forEach((baris) => {
    const ambil = (n) => baris?.[letak[nama.indexOf(n)]];
    const unit = unitDari(ambil("mbu"));
    const acctno = rekening(ambil("acctno"));
    if (!unit || !acctno) return;
    const tunggakan = angkaRupiah(ambil("sisa_tunggakan"));
    const r = Array(31).fill(null);
    r[KOLOM.mbu] = unit;
    r[KOLOM.acctno] = acctno;
    r[KOLOM.debitur] = rapikan(ambil("debitur"));
    r[KOLOM.sisa_tunggakan] = tunggakan === null ? null : Math.round(tunggakan * 100) / 100;
    r[KOLOM.rek_agf] = rekening(ambil("rek_agf"));
    r[KOLOM.offcr_name] = rapikan(ambil("offcr_name"));
    const bade = angkaRupiah(baris[cbal]);
    r[8] = bade === null ? null : bade / 1e6;
    r[11] = rapikan(baris[carcd]);
    r[14] = rapikan(baris[produk]).toUpperCase();
    hasil.push(r);
  });
  return CABANG.flatMap((unit) => hasil.filter((r) => r[KOLOM.mbu] === unit));
}

/** Baca file Excel Detail Rek Easy Call di browser; filenya tidak dikirim ke mana pun. */
export async function bacaDetailEasyCall(file) {
  if (!/\.(xlsx|xlsm|xlsb|xls)$/i.test(file?.name || "")) {
    throw new Error("Gunakan file Excel Detail Rek Easy Call (.xlsx, .xlsb, atau .xls).");
  }
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  let sheet = "";
  let potensi = "";
  let buku;
  try {
    const daftar = XLSX.read(buffer, { type: "array", bookSheets: true }).SheetNames;
    sheet = daftar.find((n) => kunci(n) === kunci(SHEET_DETAIL)) || "";
    potensi = daftar.find((n) => kunci(n) === kunci(SHEET_POTENSI)) || "";
    if (sheet) buku = XLSX.read(buffer, { type: "array", sheets: [sheet, potensi].filter(Boolean) });
  } catch (err) {
    console.error("Detail Rek Easy Call:", err);
    throw new Error("File tidak bisa dibuka. Pastikan unduhannya lengkap dan tidak diberi kata sandi.");
  }
  if (!sheet) throw new Error(`Sheet "${SHEET_DETAIL}" tidak ditemukan di file ini.`);
  const isi = (nama) => XLSX.utils.sheet_to_json(buku.Sheets[nama], { header: 1, raw: true, defval: null });
  return {
    name: file.name,
    waktu: new Date().toISOString(),
    baris: susunDetail(isi(sheet)),
    potensi: potensi ? susunDetail(isi(potensi), SHEET_POTENSI) : null, // null: sheetnya tidak ada
  };
}

/* ---------- diingat selama tab terbuka, supaya kembali dari Advis tidak mengunggah ulang ---------- */

const KUNCI_TAB = "josjis_easycall_detail_tab_2";

export function ingatDetail(isi) {
  try {
    window.sessionStorage.setItem(KUNCI_TAB, JSON.stringify(isi));
  } catch {
    // ruang tab penuh: data tetap bisa dipakai, hanya tidak diingat
  }
}

export function detailTersimpan() {
  try {
    const isi = JSON.parse(window.sessionStorage.getItem(KUNCI_TAB) || "null");
    return Array.isArray(isi?.file?.baris) || isi?.sumber ? isi : null;
  } catch {
    return null;
  }
}
