import { supabase } from "@/lib/supabase";

/* ============================================================
 * Lapisan data halaman PK.
 * Semua akses Supabase ada di sini supaya page dan komponen
 * tetap sederhana. Cache modul membuat halaman terasa instan.
 * ========================================================== */

/* ---------- pilihan (dropdown) ---------- */

export const STATUS_PK = ["DRAFT", "AKTIF", "LUNAS", "BATAL"];
export const JENIS_KREDIT = ["KUR", "KUM", "KPP", "KSM"];
export const JENIS_KELAMIN = ["LAKI-LAKI", "PEREMPUAN"];
export const STATUS_PK_FORM = ["AKTIF", "DRAFT"];
export const STATUS_DEBITUR = ["Menikah", "Lajang", "Duda", "Janda", "Cerai Mati"];
export const JENIS_PINJAMAN = ["Baru", "Top Up KUM Ex KUR", "Top Up KUM To KUM"];
export const ADDENDUM = ["1", "2", "3", "4", "5"];
export const TIPE_AGUNAN = ["Tanah dan Bangunan", "Rumah", "Tanah dan Rumah", "Tanah Perkebunan"];
// agunan yang berbangunan: nilai bangunan dan premi kebakaran relevan
export const isBangunan = (tipe) => /rumah|bangunan|ruko/i.test(String(tipe || ""));

// Awalan nomor PK otomatis: R02.Um.JKN/<nomor surat keluar>/<KUM|KUR>/<tahun>
export const NOMOR_PK_PREFIX = "R02.Um.JKN";
export const TUJUAN_DEFAULT = "Untuk Usaha Perkebunan Kelapa Sawit";
export const BUNGA_KUR_DEFAULT = 6;
export const HUBUNGAN_PIHAK = ["Ayah Debitur", "Ayah Pasangan", "Ibu Debitur", "Ibu Pasangan", "Anak", "Saudara"];
export const HUBUNGAN_PEMILIK = ["Debitur", "Spouse", "Orang Tua", "Orang Tua Spouse", "Jual Beli"];
// hubungan yang alamatnya diuraikan (jalan, RT/RW, desa, kecamatan, kabupaten)
export const HUBUNGAN_ALAMAT_RINCI = [
  "Debitur", "Spouse", "Orang Tua", "Orang Tua Spouse",
  "Suami", "Istri", "Ayah Debitur", "Ayah Pasangan", "Ibu Debitur", "Ibu Pasangan",
];

// hubungan pihak ketiga / pasangan -> hubungan pemilik agunan dengan debitur
export function hubunganPemilik(hubungan) {
  const h = String(hubungan || "").trim().toLowerCase();
  if (!h) return "";
  if (h === "debitur") return "Debitur";
  if (h === "suami" || h === "istri" || h === "spouse") return "Spouse";
  if (/^(ayah|ibu|bapak)\s+(pasangan|spouse|suami|istri)/.test(h)) return "Orang Tua Spouse";
  if (/^(ayah|ibu|bapak|orang tua)/.test(h)) return h.includes("spouse") ? "Orang Tua Spouse" : "Orang Tua";
  return titleCaseSimple(hubungan);
}
function titleCaseSimple(t) {
  return String(t || "").toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());
}
export const PEKERJAAN = ["Petani", "Wiraswasta"];
export const JENIS_AGUNAN = [
  { value: "SHM", label: "SHM" },
  { value: "SHM_NIB", label: "SHM NIB" },
  { value: "BPKB", label: "BPKB" },
  { value: "LAINNYA", label: "Lainnya (isi sendiri)" },
];
export const jenisAgunanLabel = (j, lainnya) =>
  j === "SHM_NIB" ? "SHM NIB" : j === "LAINNYA" ? lainnya || "Lainnya" : j || "-";
export const PERAN_UTAMA = [{ value: "UTAMA", label: "Utama" }];
export const PERAN_AGUNAN = [
  { value: "UTAMA", label: "Utama" },
  { value: "MORAL_OBLIGATION", label: "Moral Obligasi" },
];
export const LOKASI_FISIK = [
  { value: "CABANG", label: "Di cabang" },
  { value: "NOTARIS", label: "Notaris" },
  { value: "CO", label: "CO" },
  { value: "LAINNYA", label: "Lainnya (isi sendiri)" },
];
export const STATUS_ORDER_FORM = [
  { value: "DALAM_PROSES", label: "Dalam pengorderan" },
  { value: "PERLU_ORDER", label: "Perlu diorder" },
  { value: "TIDAK_PERLU_ORDER", label: "Tidak perlu order" },
];
export const STATUS_DOKUMEN_AGUNAN = [
  { value: "BELUM_BISA_DIMIGRASI", label: "Belum bisa dimigrasi" },
  { value: "SIAP_MIGRASI", label: "Siap migrasi" },
  { value: "PROSES_PENGIKATAN_NOTARIS", label: "Proses pengikatan notaris" },
];
export const STATUS_ORDER = ["BELUM_ORDER", "PERLU_ORDER", "DALAM_PROSES", "SUDAH_ORDER", "SELESAI", "TIDAK_PERLU_ORDER"];
export const STATUS_MIGRASI = ["BELUM_MIGRASI", "PERLU_MIGRASI", "DALAM_PROSES", "SUDAH_MIGRASI", "TIDAK_PERLU_MIGRASI"];
export const BINDING_TYPE = ["TIDAK_ADA", "MORAL_OBLIGATION", "SKMHT", "APHT"];
export const STATUS_PENGIKATAN = ["BELUM_DIPROSES", "DALAM_PROSES", "SELESAI"];
export const STATUS_RIWAYAT = ["DIAJUKAN", "DIPROSES", "DIKIRIM", "DITERIMA", "SELESAI", "DIBATALKAN"];
export const STATUS_CHECKLIST = ["BELUM", "ADA", "DIVERIFIKASI", "DITOLAK", "EXPIRED"];
export const JENIS_ASURANSI = ["SIJITU", "MAGI", "AFMS", "MMS", "AXA"];
export const ORDER_STATUS_ASURANSI = ["BELUM_DIORDER", "BELUM_ADVIS", "BELUM", "DIORDER", "SUDAH_ADVIS", "SELESAI"];
export const PAYMENT_STATUS_ASURANSI = ["BELUM", "SUDAH"];
export const STATUS_BAYAR = [
  { value: "BELUM", label: "Belum" },
  { value: "SUDAH", label: "Sudah" },
];
export const JENIS_JIWA = ["MAGI", "AFMS"];
export const PENJAMINAN = ["JAMKRINDO", "ASKRINDO"];
export const TAMBAHAN = ["SIJITU", "MMS"];
export const METODE_BAYAR = [
  { value: "REKENING", label: "Rekening asuradur" },
  { value: "VA", label: "Virtual account" },
];

// MMS hanya bisa didaftarkan sampai usia 51 tahun (usia saat tanggal PK)
export const MMS_USIA_MAKS = 51;
export const mmsLewatUsia = (umur) => umur !== null && umur !== undefined && umur > MMS_USIA_MAKS;
export const pesanMmsLewatUsia = (umur) =>
  `Batas usia MMS terlewati: usia debitur ${umur} tahun, batasnya ${MMS_USIA_MAKS} tahun. MMS tidak bisa didaftarkan.`;

// usia debitur saat booking (tanggal PK); bila tanggal PK belum ada, usia hari ini
export const umurSaatPk = (pk) =>
  hitungUmur(pk?.tanggal_lahir, pk?.tanggal_pk ? new Date(`${pk.tanggal_pk}T12:00:00`) : new Date());

// asuransi tambahan: di bawah 50 tahun SIJITU, 50 sampai 51 tahun MMS, di atasnya tidak ada
export const tambahanDefault = (umur) => {
  if (mmsLewatUsia(umur)) return "NONE";
  return umur !== null && umur !== undefined && umur >= 50 ? "MMS" : "SIJITU";
};

// asuransi jiwa default: MAGI atau AFMS dari rekomendasi, AFMS bila tidak ada
export function jiwaDefault(rekomendasiNames) {
  return (rekomendasiNames || []).find((n) => JENIS_JIWA.includes(n)) || "MAGI";
}

// tanggal berakhir = tanggal mulai + jangka waktu (bulan); tanggalnya tetap sama
export const tanggalAkhirPolis = (mulai, tenorBulan) => {
  const t = Number(tenorBulan);
  return mulai && Number.isFinite(t) && t > 0 ? addMonths(mulai, t) : "";
};

/* ---------- status migrasi ---------- */

export const STATUS_MIGRASI_PK = {
  SIAP_MIGRASI: { label: "Siap migrasi", tone: "bg-emerald-100 text-emerald-800" },
  MIGRASI_SEBAGIAN: { label: "Migrasi sebagian", tone: "bg-amber-100 text-amber-800" },
  MIGRASI_LEGAL: { label: "Migrasi legal", tone: "bg-red-100 text-red-700" },
};

// agunan siap migrasi: ada di cabang dan tidak sedang diorder atau diikat notaris.
// SKMHT tidak menghalangi. APHT harus selesai di notaris dulu.
export function agunanSiapMigrasi(a) {
  if (((a.master && a.master.lokasi_fisik) ?? a.lokasi_fisik) !== "CABANG") return { siap: false, alasan: "Posisi agunan belum di cabang" };
  if (a.status_order === "DALAM_PROSES" || a.status_order === "PERLU_ORDER") return { siap: false, alasan: "Masih dalam proses order" };
  if (a.peran_agunan === "UTAMA" && a.status_pengikatan === "APHT") {
    if (!a.pengikatan || a.pengikatan.status !== "SELESAI") return { siap: false, alasan: "APHT belum selesai di notaris" };
  }
  return { siap: true, alasan: "" };
}

export function statusMigrasiPk(agunanRows) {
  const list = (agunanRows || []).map((a) => ({ a, ...agunanSiapMigrasi(a) }));
  if (!list.length) return { status: null, items: list };
  const siap = list.filter((x) => x.siap).length;
  const status = siap === list.length ? "SIAP_MIGRASI" : siap === 0 ? "MIGRASI_LEGAL" : "MIGRASI_SEBAGIAN";
  return { status, items: list };
}

/* ---------- aturan bisnis ---------- */

const hurufAwal = (m) =>
  /^(ii|iii|iv|vi|vii|viii|ix|xi|xii|rt|rw|ri)$/i.test(m) ? m.toUpperCase() : m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();

// "ampelu mudo" -> "Ampelu Mudo" (sama dengan fungsi title_case di database)
export function titleCase(text) {
  const t = String(text ?? "").trim();
  if (!t) return "";
  return t.replace(/[\p{L}\p{N}]+/gu, hurufAwal);
}

// versi untuk saat mengetik: tiap kata diawali huruf besar tanpa membuang spasi,
// panjang teks tetap sama sehingga posisi kursor tidak bergeser
export function titleCaseLive(text) {
  return String(text ?? "").replace(/[\p{L}\p{N}]+/gu, hurufAwal);
}

// Pengikatan untuk agunan. Sama dengan fungsi get_required_binding_type di database.
export function requiredBinding(jenisKredit, limit, jenisAgunan, peran) {
  if (peran === "MORAL_OBLIGATION") return "MORAL_OBLIGATION";
  if (peran !== "UTAMA") return "TIDAK_ADA";
  if (jenisAgunan !== "SHM" && jenisAgunan !== "SHM_NIB") return "TIDAK_ADA";
  const kredit = String(jenisKredit || "").toUpperCase();
  const batas = kredit === "KUM" ? 25_000_000 : kredit === "KUR" ? 100_000_000 : null;
  const l = Number(limit) || 0;
  if (batas === null || l <= batas) return "TIDAK_ADA";
  if (jenisAgunan === "SHM_NIB") return "APHT";
  return l > 200_000_000 ? "APHT" : "SKMHT";
}

// Moral Obligasi hanya untuk KUM di atas Rp25 juta atau KUR di atas Rp100 juta
export function moralBoleh(jenisKredit, limit) {
  const kredit = String(jenisKredit || "").toUpperCase();
  const l = Number(limit) || 0;
  return (kredit === "KUM" && l > 25_000_000) || (kredit === "KUR" && l > 100_000_000);
}

export const BIAYA_SKMHT_DEFAULT = 350_000;

// nilai pengikatan = 125% dari limit, dibulatkan ke rupiah terdekat
export const nilaiPengikatan = (limit) => {
  const l = Number(limit);
  return Number.isFinite(l) && l > 0 ? Math.round(l * 1.25) : null;
};

export function hitungUmur(tanggalLahir, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(tanggalLahir || ""));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const lahir = new Date(y, mo - 1, d);
  if (lahir.getFullYear() !== y || lahir.getMonth() !== mo - 1 || lahir.getDate() !== d || lahir > today) return null;
  let umur = today.getFullYear() - y;
  if (today.getMonth() < mo - 1 || (today.getMonth() === mo - 1 && today.getDate() < d)) umur -= 1;
  return umur;
}

// Rekomendasi asuransi jiwa (nama sesuai tabel pk_asuransi)
export function rekomendasiAsuransi(umur, limit) {
  const l = Number(limit) || 0;
  if (umur === null || umur === undefined || l <= 0) {
    return { names: [], text: "Isi tanggal lahir dan limit kredit untuk melihat rekomendasi asuransi." };
  }
  if (mmsLewatUsia(umur)) {
    return {
      names: ["AFMS"],
      text: `Usia ${umur} tahun: AJK AMFS untuk limit sampai Rp500 juta. MMS tidak bisa didaftarkan karena batas usia ${MMS_USIA_MAKS} tahun terlewati.`,
    };
  }
  if (umur > 50) return { names: ["AFMS", "MMS"], text: `Usia ${umur} tahun (di atas 50): AJK AMFS dan MMS untuk limit sampai Rp500 juta.` };
  if (l <= 300_000_000) return { names: ["MAGI", "SIJITU"], text: `Usia ${umur} tahun, limit sampai Rp300 juta: AII MAGI dan SIJITU.` };
  if (l <= 500_000_000) return { names: ["AFMS", "SIJITU"], text: `Usia ${umur} tahun, limit di atas Rp300 juta sampai 500 juta: AJK AMFS dan SIJITU.` };
  return { names: [], text: "Limit di atas Rp500 juta untuk usia 50 tahun atau kurang belum punya ketentuan asuransi." };
}

/* ---------- format ---------- */

export const label = (v) => String(v ?? "").replace(/_/g, " ");

export function rupiah(v) {
  if (v === null || v === undefined || v === "") return "-";
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(n);
}

export function angka(v) {
  if (v === null || v === undefined || v === "") return "-";
  const n = Number(v);
  return Number.isFinite(n) ? new Intl.NumberFormat("id-ID").format(n) : String(v);
}

export function tanggal(v) {
  if (!v) return "-";
  const d = new Date(`${String(v).slice(0, 10)}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

export function friendlyError(err, fallback = "Terjadi kesalahan.") {
  const code = err?.code;
  const message = String(err?.message || "");
  if (/Akses ditolak: PK terkunci/i.test(message))
    return "PK ini terkunci atau bukan milik Anda. Hanya Admin yang dapat mengubahnya.";
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    return "Anda tidak punya izin untuk aksi ini. PK yang terkunci hanya bisa diubah Admin.";
  if (code === "23505" && /pk_unik_debitur_rekening_nomor/.test(message))
    return "Data PK ini duplikat: nama debitur, rekening pinjaman, dan nomor PK yang sama sudah ada. Beda adendum tidak dianggap duplikat.";
  if (code === "23505") return "Data yang sama sudah ada.";
  if (code === "23503") return "Data ini masih dipakai data lain sehingga tidak bisa diubah atau dihapus.";
  if (code === "22P02" || code === "22007" || code === "22003")
    return "Ada isian yang formatnya belum sesuai (angka atau tanggal). Periksa kembali.";
  if (/pk_agunan_shm_required/.test(message)) return "Agunan SHM atau SHM NIB wajib memiliki nomor sertifikat.";
  if (/pk_agunan_bpkb_required/.test(message)) return "Agunan BPKB wajib memiliki nomor BPKB.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  if (/Could not find the function|schema cache/i.test(message))
    return "Fungsi database belum tersedia. Hubungi administrator.";
  return message || fallback;
}

/* ---------- konversi form <-> database ---------- */

// Angka dari pengguna: "150.000.000", "1.250,5", "12,5" atau "12.5".
// Format ribuan hanya dikenali untuk kolom rupiah (money) dan kolom bertanda thousands.
export function parseAngka(raw, thousands) {
  let s = String(raw ?? "").trim();
  if (s === "") return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (thousands && /^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  } else if (thousands && /^-?\d{1,3}(,\d{3})+$/.test(s)) {
    s = s.replace(/,/g, "");
  } else {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

// "250000000" -> "250.000.000", "5600230.75" -> "5.600.230,75"
export function moneyStr(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(x);
}

// Dipanggil setiap kali pengguna mengetik di kolom rupiah:
// titik ribuan ditambahkan otomatis, koma dipakai untuk desimal (maks. 2 digit).
export function formatMoneyInput(raw) {
  const s = String(raw ?? "");
  const i = s.indexOf(",");
  const digits = (i >= 0 ? s.slice(0, i) : s).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (i < 0) return grouped;
  const dec = s.slice(i + 1).replace(/\D/g, "").slice(0, 2);
  return `${grouped || "0"},${dec}`;
}

// angka biasa untuk kolom persen: 0.5 -> "0,5"
export function plainStr(n, maxDecimals = 4) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "";
  return String(Number(x.toFixed(maxDecimals))).replace(".", ",");
}

export function numOrZero(raw, thousands = false) {
  const n = parseAngka(raw, thousands);
  return Number.isFinite(n) ? n : 0;
}

const isBoolType = (f) => f.type === "bool" || f.type === "toggle" || f.type === "boolselect";
export const isMoneyLike = (f) => f.type === "money" || f.type === "grouped";

export function toForm(source, fields) {
  const out = {};
  for (const f of fields) {
    if (!f.key) continue;
    const v = source?.[f.key];
    if (isBoolType(f)) out[f.key] = Boolean(v);
    else if (v === null || v === undefined) out[f.key] = "";
    else if (isMoneyLike(f)) {
      const n = Number(v);
      out[f.key] = Number.isFinite(n) ? moneyStr(n) : String(v);
    } else if (f.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) out[f.key] = String(v);
      else if (f.thousands || Number.isInteger(n)) out[f.key] = String(n);
      else out[f.key] = String(n).replace(".", ",");
    } else out[f.key] = String(v);
  }
  return out;
}

export function fromForm(values, fields) {
  const out = {};
  for (const f of fields) {
    if (!f.key || f.readOnly) continue;
    const v = values[f.key];
    if (isBoolType(f)) out[f.key] = Boolean(v);
    else if (f.type === "number" || isMoneyLike(f)) {
      const n = parseAngka(v, isMoneyLike(f) || f.thousands);
      if (Number.isNaN(n)) throw new Error(`${f.label || f.key} harus berupa angka.`);
      out[f.key] = n;
    } else {
      let s = String(v ?? "").trim();
      if (f.upper) s = s.toUpperCase();
      if (f.title) s = titleCase(s);
      if (f.noSpace) s = s.replace(/\s+/g, "");
      out[f.key] = s === "" ? null : s;
    }
  }
  return out;
}

/* ---------- isian otomatis (default yang masih bisa diubah) ---------- */

export function isLocked(f, values) {
  return typeof f.locked === "function" ? Boolean(f.locked(values)) : Boolean(f.locked);
}

function sameValue(f, a, b) {
  const x = String(a ?? "").trim();
  const y = String(b ?? "").trim();
  if (x === y) return true;
  if (isMoneyLike(f) || f.type === "number") {
    const nx = parseAngka(x, isMoneyLike(f) || f.thousands);
    const ny = parseAngka(y, isMoneyLike(f) || f.thousands);
    return Number.isFinite(nx) && Number.isFinite(ny) && nx === ny;
  }
  return false;
}

/**
 * Hitung ulang kolom yang punya auto(values, ctx).
 * - kolom terkunci (locked): selalu dihitung ulang;
 * - kolom biasa: dihitung selama belum pernah diubah pengguna (touched).
 */
export function applyAuto(fields, values, touched, ctx) {
  const next = { ...values };
  for (const f of fields) {
    if (!f.key || typeof f.auto !== "function") continue;
    const locked = isLocked(f, next);
    if (f.autoOnlyLocked && !locked) continue;
    if (!locked && touched.has(f.key)) continue;
    const v = f.auto(next, ctx);
    if (v !== undefined && v !== null) next[f.key] = v;
  }
  return next;
}

// Nilai tersimpan yang berbeda dari default dianggap pilihan pengguna dan tidak ditimpa.
export function initTouched(fields, values, ctx) {
  const touched = new Set();
  for (const f of fields) {
    if (!f.key || typeof f.auto !== "function" || isLocked(f, values)) continue;
    const stored = values[f.key];
    if (String(stored ?? "").trim() === "") continue;
    const a = f.auto(values, ctx);
    if (a === undefined || a === null || !sameValue(f, stored, a)) touched.add(f.key);
  }
  return touched;
}

export function yearOf(iso) {
  const y = Number(String(iso || "").slice(0, 4));
  return Number.isInteger(y) && y >= 2000 && y <= 2200 ? y : null;
}

// 17 Oktober + 1 bulan = 17 November (hari dipotong ke akhir bulan bila perlu)
export function addMonths(iso, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "";
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1 + months;
  const ty = y + Math.floor(mo / 12);
  const tm = ((mo % 12) + 12) % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const d = Math.min(Number(m[3]), last);
  return `${ty}-${String(tm + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/* ---------- biaya standar (ketentuan pra pencairan) ---------- */

const STANDAR_BIAYA = {
  KUM: [
    { min: 1, max: 100000000, service: 0.005, provisi: 0.005 },
    { min: 100000001, max: 250000000, service: 0.0075, provisi: 0.005 },
    { min: 250000001, max: 500000000, service: 0.01, provisi: 0.005 },
  ],
  KUR: [
    { min: 1, max: 10000000, fixed: 1, provisi: 0 },
    { min: 10000001, max: 100000000, service: 0.02, provisi: 0 },
    { min: 100000001, max: 500000000, service: 0.019, provisi: 0 },
  ],
};

// -> { provisiPct, admin } atau null bila jenis/limit di luar ketentuan
export function standarBiaya(jenis, limit) {
  const rules = STANDAR_BIAYA[String(jenis || "").toUpperCase()];
  if (!rules || !(limit > 0)) return null;
  const rule = rules.find((r) => limit >= r.min && limit <= r.max);
  if (!rule) return null;
  return {
    provisiPct: Number((rule.provisi * 100).toFixed(4)),
    admin: rule.fixed !== undefined ? rule.fixed : Math.round(limit * rule.service),
  };
}

/** Nomor surat keluar ditulis 4 digit dengan nol di depan: 678 / 0678 -> 0678. */
export function nomorSurat4(nomor) {
  const t = String(nomor ?? "").replace(/\D/g, "");
  return t ? t.padStart(4, "0") : "";
}

export function buildNomorPk(nomor, jenis, tahun) {
  return `${NOMOR_PK_PREFIX}/${nomorSurat4(nomor)}/${String(jenis || "").toUpperCase()}/${tahun}`;
}

/* ---------- cache modul ---------- */

const TTL = 30_000;
const unitCache = new Map();
const listCache = new Map();
const lookupCache = { notaris: null, dokumen: null, asuradur: null, mks: new Map() };
let adminCache = null;

export function unitCandidates(unit) {
  return [unit?.value, unit?.code, unit?.kode]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
}

// unit hampir tidak pernah berubah, jadi diingat 7 hari di browser supaya tidak ditanyakan tiap buka halaman
const KUNCI_UNIT = "josjis_unit_id_1";
function bacaUnitTersimpan() {
  try {
    const isi = JSON.parse(window.localStorage.getItem(KUNCI_UNIT) || "[]");
    return Array.isArray(isi) ? isi.filter((u) => u?.id && u.kode_unit && Date.now() - u.at < 7 * 86400000) : [];
  } catch {
    return [];
  }
}

export async function resolveUnit(unit) {
  const candidates = unitCandidates(unit);
  for (const c of candidates) if (unitCache.has(c)) return unitCache.get(c);
  const ingat = bacaUnitTersimpan().find((u) => candidates.includes(u.kode_unit));
  if (ingat) {
    candidates.forEach((c) => unitCache.set(c, ingat));
    return ingat;
  }
  if (!candidates.length) return null;
  const { data, error } = await supabase
    .from("unit")
    .select("id, kode_unit, nama_unit")
    .in("kode_unit", candidates)
    .limit(1);
  if (error) throw error;
  const row = data?.[0] || null;
  if (row) {
    candidates.forEach((c) => unitCache.set(c, row));
    try {
      window.localStorage.setItem(KUNCI_UNIT, JSON.stringify([...bacaUnitTersimpan().filter((u) => u.id !== row.id), { ...row, at: Date.now() }]));
    } catch {
      // tanpa penyimpanan browser: ditanyakan lagi lain kali
    }
  }
  return row;
}

export async function checkIsAdmin() {
  if (adminCache !== null) return adminCache;
  const { data, error } = await supabase.rpc("is_active_admin");
  adminCache = !error && data === true;
  return adminCache;
}

export function peekIsAdmin() {
  return adminCache;
}

export function clearListCache() {
  listCache.clear();
  lupakanDetail();
}

/* ---------- daftar PK ---------- */

const LIST_COLUMNS =
  "id, unit_id, mks_id, nama_debitur, cif, nomor_aplikasi, nomor_pk, tanggal_pk, " +
  "jenis_pengajuan_kredit, limit_kredit, status_pk, rekening_kredit, nomor_ktp, dikunci, addendum_ke";

export const EMPTY_FILTER = {
  q: "",
  status: "",
  jenis: "",
  mks: "",
  tahun: "",
  bulan: "",
};

function listKey(unitId, f, page, size) {
  return [unitId, f.q, f.status, f.jenis, f.mks, f.tahun, f.bulan, page, size].join("|");
}

function applyListFilters(query, unitId, f) {
  let q = query.eq("unit_id", unitId);
  if (f.status) q = q.eq("status_pk", f.status);
  if (f.jenis) q = q.eq("jenis_pengajuan_kredit", f.jenis);
  if (f.mks) q = q.eq("mks_id", f.mks);
  if (f.tahun) {
    const y = Number(f.tahun);
    if (f.bulan) {
      const m = Number(f.bulan);
      const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
      q = q.gte("tanggal_pk", `${y}-${String(m).padStart(2, "0")}-01`).lt("tanggal_pk", next);
    } else {
      q = q.gte("tanggal_pk", `${y}-01-01`).lt("tanggal_pk", `${y + 1}-01-01`);
    }
  }
  const term = String(f.q || "").replace(/[,()%*\\]/g, " ").trim();
  if (term) {
    const p = `%${term}%`;
    q = q.or(
      [
        `nama_debitur.ilike.${p}`,
        `nomor_pk.ilike.${p}`,
        `nomor_aplikasi.ilike.${p}`,
        `rekening_kredit.ilike.${p}`,
        `cif.ilike.${p}`,
        `nomor_ktp.ilike.${p}`,
      ].join(","),
    );
  }
  return q;
}

export function peekPkList(unitId, filters, page, size) {
  const hit = listCache.get(listKey(unitId, filters, page, size));
  return hit ? hit.data : null;
}

// Urutan daftar: tanggal PK terlama di halaman 1, terbaru di baris terbawah halaman terakhir.
// PK yang belum bertanggal ditaruh paling awal supaya tidak menggeser yang terbaru.
// page = "last" -> diambil dari belakang, jadi jumlah data dan isinya cukup satu permintaan.
const listJalan = new Map(); // permintaan yang sama tidak dikirim dua kali

export function fetchPkList(unitId, filters, page, size, { force = false } = {}) {
  const key = listKey(unitId, filters, page, size);
  const hit = listCache.get(key);
  if (hit && !force && Date.now() - hit.at < TTL) return Promise.resolve(hit.data);
  if (!force && listJalan.has(key)) return listJalan.get(key);
  const janji = ambilDaftarPk(unitId, filters, page, size, key).finally(() => listJalan.get(key) === janji && listJalan.delete(key));
  listJalan.set(key, janji);
  return janji;
}

async function ambilDaftarPk(unitId, filters, page, size, key) {
  const akhir = page === "last";
  const from = akhir ? 0 : (page - 1) * size;
  const { data, error, count } = await applyListFilters(
    supabase.from("pk").select(LIST_COLUMNS, { count: "exact" }),
    unitId,
    filters,
  )
    .order("tanggal_pk", { ascending: !akhir, nullsFirst: !akhir })
    .order("created_at", { ascending: !akhir })
    .order("id", { ascending: !akhir })
    .range(from, from + size - 1);
  if (error) throw error;

  const total = count ?? 0;
  const realPage = akhir ? Math.max(1, Math.ceil(total / size)) : page;
  // halaman terakhir hanya berisi sisa pembagian, dibalik ke urutan daftar
  const rows = akhir ? (data || []).slice(0, total % size || size).reverse() : data || [];
  const result = { rows, total, page: realPage };
  const now = Date.now();
  listCache.set(key, { at: now, data: result });
  if (akhir) listCache.set(listKey(unitId, filters, realPage, size), { at: now, data: result });
  return result;
}

// kirim (atau perbarui) satu PK ke menu Preview Data Migrasi
export async function kirimPreviewMigrasi(pkId) {
  const { error } = await supabase.rpc("kirim_pk_ke_preview_migrasi", { p_pk_id: pkId });
  if (error) throw error;
}

// PK mana saja yang sudah ada di Preview Data Migrasi: { pkId: { dimigrasi_at, jenis_migrasi } }
export async function fetchStatusPreview(pkIds) {
  if (!pkIds.length) return {};
  const { data, error } = await supabase.from("preview_migrasi").select("pk_id, dimigrasi_at, jenis_migrasi").in("pk_id", pkIds);
  if (error) throw error;
  return Object.fromEntries(data.map((r) => [r.pk_id, r]));
}

/* ---------- referensi ---------- */

export async function fetchMksOptions(unitId) {
  if (lookupCache.mks.has(unitId)) return lookupCache.mks.get(unitId);
  const { data, error } = await supabase
    .from("mks")
    .select("id, pegawai:pegawai_id!inner(nama, unit_id)")
    .eq("pegawai.unit_id", unitId);
  if (error) return [];
  const list = (data || [])
    .map((m) => ({ value: m.id, label: m.pegawai?.nama || "-" }))
    .sort((a, b) => a.label.localeCompare(b.label, "id"));
  lookupCache.mks.set(unitId, list);
  return list;
}

const petaNotaris = (n) => ({
  value: n.id,
  label: n.kabupaten ? `${n.nama_notaris} - ${n.kabupaten}` : n.nama_notaris,
  nama: n.nama_notaris,
  rekening: n.nomor_rekening || "",
});
const petaAsuradur = (a) => ({
  value: a.id,
  label: a.nama_asuradur,
  rekening: a.nomor_rekening_giro || "",
  jenis: a.jenis_asuransi || "",
});

export async function fetchNotaris() {
  if (lookupCache.notaris) return lookupCache.notaris;
  const { data, error } = await supabase
    .from("notaris")
    .select("id, nama_notaris, kabupaten, nomor_rekening")
    .order("nama_notaris");
  if (error) return [];
  lookupCache.notaris = (data || []).map(petaNotaris);
  return lookupCache.notaris;
}

// asuradur: value, label, rekening giro, dan kategori (ASURANSI_JIWA, ASURANSI_KEBAKARAN, ...)
export async function fetchAsuradur() {
  if (lookupCache.asuradur) return lookupCache.asuradur;
  const { data, error } = await supabase
    .from("asuradur")
    .select("id, nama_asuradur, nomor_rekening_giro, jenis_asuransi")
    .order("nama_asuradur");
  if (error) return [];
  lookupCache.asuradur = (data || []).map(petaAsuradur);
  return lookupCache.asuradur;
}

// tebakan asuradur untuk MAGI atau AFMS dari nama (bisa diganti manual di form)
export function asuradurUntuk(list, jenis) {
  const jiwa = (list || []).filter((a) => /jiwa/i.test(a.jenis));
  const re = jenis === "AFMS" ? /afms|amfs|financial services/i : /magi|insurance indonesia/i;
  return jiwa.find((a) => re.test(a.label)) || null;
}

export async function fetchMasterDokumen() {
  if (lookupCache.dokumen) return lookupCache.dokumen;
  const { data, error } = await supabase
    .from("master_dokumen")
    .select("id, kode, nama, kategori")
    .eq("aktif", true)
    .order("kategori")
    .order("nama");
  if (error) return [];
  lookupCache.dokumen = data || [];
  return lookupCache.dokumen;
}

/* ---------- detail PK ---------- */

export const ALL_PARTS = ["pk", "related", "agunan", "asuransi", "dokumen"];

/*
 * Detail diambil dalam satu permintaan (fungsi pk_detail_lengkap) dan disiapkan lebih dulu
 * untuk PK yang tampil di daftar, supaya langsung terbuka walau jaringan lambat.
 */
const DETAIL_SEGAR = 60_000; // lebih lama dari ini ditampilkan dulu, lalu disegarkan sebelum bisa diubah
const detailCache = new Map(); // id -> { at, data }
const detailJalan = new Map(); // id -> janji yang sedang berjalan
let versiDetail = 0; // naik tiap ada perubahan, supaya jawaban lama tidak disimpan

export function lupakanDetail(pkId) {
  versiDetail += 1;
  detailJalan.clear();
  if (pkId) detailCache.delete(pkId);
  else detailCache.clear();
}

// Utama lebih dulu, lalu Moral Obligasi; yang diisi lebih dulu tetap di depan
const urutkanAgunan = (list) =>
  list
    .map((a, i) => ({ a, i }))
    .sort((x, y) => (x.a.peran_agunan === "UTAMA" ? 0 : 1) - (y.a.peran_agunan === "UTAMA" ? 0 : 1) || x.i - y.i)
    .map((x) => x.a);

async function ambilDetail(ids) {
  const versi = versiDetail;
  const perluRef = !lookupCache.notaris || !lookupCache.asuradur || !lookupCache.dokumen;
  const { data, error } = await supabase.rpc("pk_detail_lengkap", { p_ids: ids, p_ref: perluRef });
  if (error) throw error;
  if (data?.ref) {
    lookupCache.notaris = data.ref.notaris.map(petaNotaris);
    lookupCache.asuradur = data.ref.asuradur.map(petaAsuradur);
    lookupCache.dokumen = data.ref.dokumen;
  }
  const hasil = {};
  ids.forEach((id) => {
    const d = data?.pk?.[id];
    hasil[id] = d ? { ...d, agunan: urutkanAgunan(d.agunan) } : { pk: null, related: [], agunan: [], asuransi: [], dokumen: [] };
    if (d && versi === versiDetail) detailCache.set(id, { at: Date.now(), data: hasil[id] });
  });
  return hasil;
}

/** Ambil detail beberapa PK di latar belakang; yang masih segar atau sedang diambil dilewati. */
export function siapkanDetail(ids) {
  const perlu = ids.filter((id) => !detailJalan.has(id) && Date.now() - (detailCache.get(id)?.at || 0) > DETAIL_SEGAR);
  if (!perlu.length) return;
  const janji = ambilDetail(perlu);
  perlu.forEach((id) => {
    const milik = janji.then((hasil) => hasil[id]);
    milik.catch(() => {}); // gagal di latar: dicoba lagi saat dibuka
    detailJalan.set(id, milik);
    milik.then(() => {}, () => {}).then(() => detailJalan.get(id) === milik && detailJalan.delete(id));
  });
}

/** Detail yang sudah disiapkan: { data, segar }, atau null. */
export function intipDetail(pkId) {
  const ada = detailCache.get(pkId);
  return ada ? { data: ada.data, segar: Date.now() - ada.at <= DETAIL_SEGAR } : null;
}

/** Detail untuk panel yang baru dibuka: ikut permintaan latar yang sedang berjalan bila ada. */
export async function bukaDetail(pkId) {
  const jalan = detailJalan.get(pkId);
  if (jalan) {
    try {
      return await jalan;
    } catch {
      // permintaan latar gagal: ambil sendiri
    }
  }
  return (await ambilDetail([pkId]))[pkId];
}

/** Isi terbaru sebagian data satu PK, selalu dari server. */
export async function fetchPkDetail(pkId, parts = ALL_PARTS) {
  lupakanDetail(pkId);
  const semua = (await ambilDetail([pkId]))[pkId];
  return Object.fromEntries(parts.map((p) => [p, semua[p]]));
}

/* ---------- simpan ---------- */

async function must(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

export async function createPk(payload) {
  const row = { ...payload };
  if (String(row.jenis_pengajuan_kredit || "").toUpperCase() === "KUR" && row.bunga_per_tahun === undefined) {
    row.bunga_per_tahun = BUNGA_KUR_DEFAULT;
  }
  const s = standarBiaya(row.jenis_pengajuan_kredit, Number(row.limit_kredit));
  if (s) {
    const provisiRp = Math.round((Number(row.limit_kredit) * s.provisiPct) / 100);
    row.biaya_provisi = s.provisiPct;
    row.biaya_provisi_rupiah = provisiRp;
    row.biaya_admin = s.admin;
    row.biaya_admin_persen = Number(((s.admin / Number(row.limit_kredit)) * 100).toFixed(4));
    row.total_biaya = provisiRp + s.admin;
  }
  if (!row.tujuan_kredit) row.tujuan_kredit = TUJUAN_DEFAULT;
  return must(supabase.from("pk").insert(row).select(LIST_COLUMNS).single());
}

/* ---------- nomor PK (terhubung ke register surat keluar) ---------- */

export async function alokasiNomorPk(pkId, jenis, tanggalPk, nomor = null) {
  return must(
    supabase.rpc("alokasi_nomor_pk", {
      p_pk_id: pkId,
      p_jenis: jenis,
      p_tanggal: tanggalPk || null,
      p_nomor: Number.isInteger(nomor) && nomor > 0 ? nomor : null,
    }),
  );
}

// nomor surat keluar yang dipegang PK dilepas, mis. saat pindah ke nomor PK isi sendiri
export async function lepasNomorPk(pkId) {
  return must(supabase.rpc("lepas_nomor_pk", { p_pk_id: pkId }));
}

// nomor yang sudah dipegang PK ini (bila ada) dan nomor berikutnya untuk unit/tahun
export async function fetchNomorInfo(pkId, unitId, tahun) {
  const { data, error } = await supabase.rpc("info_nomor_pk", { p_pk_id: pkId, p_unit_id: unitId, p_tahun: tahun });
  if (error) throw error;
  return { own: data?.own ?? null, next: data?.next ?? 1 };
}

export async function updatePk(pkId, patch) {
  return must(
    supabase
      .from("pk")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", pkId)
      .select("*")
      .single(),
  );
}

export function barisRelated(values) {
  return {
    ...values,
    // kolom lama dijaga sama agar data lama tetap konsisten
    street: values.alamat_jalan ?? null,
    rt: values.alamat_rt ?? null,
    rw: values.alamat_rw ?? null,
    village: values.alamat_desa_kelurahan ?? null,
    district: values.alamat_kecamatan ?? null,
    regency: values.alamat_kabupaten ?? null,
    savings_account_number: values.has_account ? values.savings_account_number ?? null : null,
    cif: values.has_account ? values.cif ?? null : null,
    updated_at: new Date().toISOString(),
  };
}

export async function saveRelated(pkId, id, values) {
  const row = barisRelated(values);
  if (id) return must(supabase.from("pk_related_party").update(row).eq("id", id).select("*").single());
  return must(supabase.from("pk_related_party").insert({ ...row, pk_id: pkId }).select("*").single());
}

export async function deleteRelated(id) {
  return must(supabase.from("pk_related_party").delete().eq("id", id).select("id"));
}

export async function saveAgunan(pkId, pkAgunanId, agunan, pkAgunan) {
  return must(
    supabase.rpc("simpan_pk_agunan", {
      p_pk_id: pkId,
      p_pk_agunan_id: pkAgunanId || null,
      p_agunan: agunan,
      p_pk_agunan: pkAgunan,
    }),
  );
}

export async function deleteAgunan(pkAgunan) {
  const { error } = await supabase.rpc("hapus_pk_agunan", { p_pa_id: pkAgunan.id });
  if (error) throw error;
}

/* ---------- kunci, hapus, ekspor, impor ---------- */

export async function kunciPk(pkId, kunci) {
  const { error } = await supabase.rpc("kunci_pk", { p_pk_id: pkId, p_kunci: Boolean(kunci) });
  if (error) throw error;
}

// proses di menu lain yang memakai PK ini: { ikut, tetap, isi }
export async function cekHapusPk(pkId) {
  const { data, error } = await supabase.rpc("cek_hapus_pk", { p_pk_id: pkId });
  if (error) throw error;
  return data;
}

// hapus PK beserta semua proses yang terhubung; mengembalikan catatan tambahan untuk pesan (boleh kosong)
export async function hapusPk(pkId) {
  const res = await fetch("/api/admin/pk/hapus", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: pkId }),
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok || !hasil?.success) throw new Error(hasil?.error || "Server tidak merespons. Muat ulang daftar PK untuk memastikan.");
  return hasil.berkasGagal ? ` ${hasil.berkasGagal} foto atau dokumennya belum terhapus dari penyimpanan.` : "";
}

// ambil semua baris (per 1000) untuk ekspor
async function ambilSemua(buat) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await buat().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const POTONG = 100;

// semua baris satu tabel untuk banyak id, diurutkan supaya pembagian per 1000 tidak melompat
async function ambilUntuk(tabel, kolomId, ids, select = "*", urut = "created_at") {
  const out = [];
  for (let i = 0; i < ids.length; i += POTONG) {
    const bagian = ids.slice(i, i + POTONG);
    out.push(...(await ambilSemua(() => supabase.from(tabel).select(select).in(kolomId, bagian).order(urut).order("id"))));
  }
  return out;
}

export const fetchPkUnit = (unitId) =>
  ambilSemua(() =>
    supabase.from("pk").select("*").eq("unit_id", unitId).order("tanggal_pk", { ascending: false, nullsFirst: false }).order("id"),
  );

// pihak ketiga, agunan (dengan pengikatan dan riwayat migrasi), asuransi, dan dokumen milik banyak PK
export async function fetchAnakPk(ids) {
  const [related, agunan, asuransi, dokumen] = await Promise.all([
    ambilUntuk("pk_related_party", "pk_id", ids),
    ambilUntuk("pk_agunan", "pk_id", ids, "*, master:agunan_id(*)"),
    ambilUntuk("pk_asuransi", "pk_id", ids),
    ambilUntuk("pk_dokumen", "pk_id", ids, "id, pk_id, document_id, status, rejection_note, expired_at"),
  ]);
  const idAgunan = agunan.map((a) => a.id);
  const [ikat, migrasi] = await Promise.all([
    ambilUntuk("agunan_pengikatan", "pk_agunan_id", idAgunan),
    ambilUntuk("pk_agunan_migrasi", "agunan_id", idAgunan),
  ]);
  const petaIkat = new Map(ikat.map((x) => [x.pk_agunan_id, x]));
  const petaMigrasi = new Map();
  migrasi.forEach((m) => petaMigrasi.set(m.agunan_id, [...(petaMigrasi.get(m.agunan_id) || []), m]));
  return {
    related,
    agunan: agunan.map((a) => ({ ...a, pengikatan: petaIkat.get(a.id) || null, migrasi: petaMigrasi.get(a.id) || [] })),
    asuransi,
    dokumen,
  };
}

export async function fetchPkExport(unitId) {
  const pk = await fetchPkUnit(unitId);
  return { pk, ...(await fetchAnakPk(pk.map((r) => r.id))) };
}

// daftar dari database untuk dropdown dan pencocokan nama di Excel
export async function fetchRefsExcel(mksOptions = []) {
  const [notaris, asuradur, dokumen] = await Promise.all([fetchNotaris(), fetchAsuradur(), fetchMasterDokumen()]);
  return { mks: mksOptions, notaris, asuradur, dokumen };
}

// kunci duplikasi PK yang sudah ada
export async function fetchKunciDuplikat() {
  const rows = await ambilSemua(() =>
    supabase
      .from("pk")
      .select("nama_debitur, rekening_kredit, nomor_pk, addendum_ke, nomor_aplikasi, cif, nomor_ktp, tanggal_pk, limit_kredit")
      .order("id"),
  );
  return rows.map((r) => kunciDuplikat(r));
}

/**
 * PK dianggap duplikat bila nomor PK dan rekening pinjamannya sama (adendum berbeda bukan duplikat).
 * Bila salah satunya masih kosong, duplikat hanya bila seluruh identitasnya sama persis.
 */
export function kunciDuplikat(r) {
  const rapi = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  const utama = [rapi(r.rekening_kredit), rapi(r.nomor_pk), rapi(r.addendum_ke) || "0"];
  if (utama[0] && utama[1]) return utama.join("|");
  return [
    "belum lengkap", ...utama, rapi(r.nama_debitur), rapi(r.nomor_aplikasi), rapi(r.cif), rapi(r.nomor_ktp),
    rapi(r.tanggal_pk).slice(0, 10), Number(r.limit_kredit) || 0,
  ].join("|");
}

export async function updatePkAgunan(id, patch) {
  return must(
    supabase
      .from("pk_agunan")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single(),
  );
}

export async function savePengikatan(pkAgunanId, id, values) {
  const row = { ...values, updated_at: new Date().toISOString() };
  if (id) return must(supabase.from("agunan_pengikatan").update(row).eq("id", id).select("*").single());
  return must(
    supabase.from("agunan_pengikatan").insert({ ...row, pk_agunan_id: pkAgunanId }).select("*").single(),
  );
}

// nomor order notaris dari Register Surat Keluar
export async function alokasiNomorOrderNotaris(pengikatanId, tanggal, nomor = null) {
  return must(
    supabase.rpc("alokasi_nomor_order_notaris", {
      p_pengikatan_id: pengikatanId,
      p_tanggal: tanggal || null,
      p_nomor: Number.isInteger(nomor) && nomor > 0 ? nomor : null,
    }),
  );
}

export async function saveMigrasi(pkAgunanId, id, values) {
  const row = { ...values, updated_at: new Date().toISOString() };
  if (id) return must(supabase.from("pk_agunan_migrasi").update(row).eq("id", id).select("*").single());
  return must(
    supabase.from("pk_agunan_migrasi").insert({ ...row, agunan_id: pkAgunanId }).select("*").single(),
  );
}

export async function deleteMigrasi(id) {
  return must(supabase.from("pk_agunan_migrasi").delete().eq("id", id).select("id"));
}

export async function saveAsuransi(pkId, jenis, values) {
  return must(
    supabase
      .from("pk_asuransi")
      .upsert(
        { ...values, pk_id: pkId, jenis_asuransi: jenis, updated_at: new Date().toISOString() },
        { onConflict: "pk_id,jenis_asuransi" },
      )
      .select("*")
      .single(),
  );
}

// KUM: asuransi jiwa dan kebakaran dipotong sistem saat pencairan, jadi selalu sudah dibayar.
// KUR diisi manual. AXA dan asuransi tambahan (SIJITU/MMS) selalu manual.
const ASURANSI_BAYAR_SISTEM = [...JENIS_JIWA, "KEBAKARAN"];
const isKum = (jenisKredit) => String(jenisKredit || "").trim().toUpperCase() === "KUM";

export const bayarOlehSistem = (pk, jenisAsuransi) =>
  isKum(pk?.jenis_pengajuan_kredit) && ASURANSI_BAYAR_SISTEM.includes(jenisAsuransi);

/** Ubah status bayar asuransi jiwa dan kebakaran satu PK. Mengembalikan true bila ada yang berubah. */
export async function setBayarSistem(pkId, status) {
  const data = await must(
    supabase
      .from("pk_asuransi")
      .update({ payment_status: status, updated_at: new Date().toISOString() })
      .eq("pk_id", pkId)
      .in("jenis_asuransi", ASURANSI_BAYAR_SISTEM)
      .select("id"),
  );
  return Boolean(data?.length);
}

/** Status baru bila jenis kredit berpindah KUM <-> KUR, atau null bila tidak perlu diubah. */
export function statusBayarSetelahGantiJenis(lama, baru) {
  if (isKum(lama) === isKum(baru)) return null;
  return isKum(baru) ? "SUDAH" : "BELUM";
}

export async function deleteAsuransi(pkId, jenis) {
  return must(supabase.from("pk_asuransi").delete().eq("pk_id", pkId).eq("jenis_asuransi", jenis).select("id"));
}

export async function saveDokumen(pkId, documentId, values) {
  return must(
    supabase
      .from("pk_dokumen")
      .upsert(
        { ...values, pk_id: pkId, document_id: documentId, updated_at: new Date().toISOString() },
        { onConflict: "pk_id,document_id" },
      )
      .select("id, pk_id, document_id, status, rejection_note, expired_at")
      .single(),
  );
}
