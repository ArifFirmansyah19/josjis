// Template, ekspor, dan pembaca Excel Agunan Lunas (format lengkap 3 sheet):
//   "Data Debitur"  : 1 baris per debitur (alamat debitur & pasangan, HT, dll)
//   "Agunan"        : 1 baris per agunan, dikaitkan lewat kolom No
//   "Pihak Lain"    : 1 baris per pihak lain, dikaitkan lewat kolom No
// Kolom pilihan (Unit, MKS, Jenis Pinjaman, Status, Jenis Agunan, dst) memakai dropdown.

import { PERINGKAT_HT, SUMBER, daftarRinci, normAgunan, normAlamat } from "./rincian";

export const SHEET_DEBITUR = "Data Debitur";
export const SHEET_AGUNAN = "Agunan";
export const SHEET_PIHAK = "Pihak Lain";
const SHEET_DAFTAR = "Daftar";
const BARIS_MAKS = 2001; // dropdown berlaku sampai baris ini
export const PENANDA_CONTOH = "CONTOH";

export const SUMBER_LABEL = {
  [SUMBER.SENDIRI]: "Isi Sendiri",
  [SUMBER.DEBITUR]: "Sama dengan Debitur",
  [SUMBER.PASANGAN]: "Sama dengan Pasangan",
  [SUMBER.PIHAK1]: "Sama dengan Pihak Lain 1",
};

export function sumberDariLabel(v) {
  const t = String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!t || t === "isisendiri") return SUMBER.SENDIRI;
  if (t.includes("debitur")) return SUMBER.DEBITUR;
  if (t.includes("pasangan")) return SUMBER.PASANGAN;
  if (t.includes("pihak")) return SUMBER.PIHAK1;
  return null;
}

export function yaTidak(v) {
  const t = String(v ?? "").trim().toLowerCase();
  if (!t) return null;
  if (["ya", "y", "ada", "true", "1"].includes(t)) return true;
  if (["tidak", "t", "tdk", "no", "false", "0", "tidak ada"].includes(t)) return false;
  return undefined;
}

// key: dipakai pembaca; list: nama daftar dropdown; teks: format teks agar 0 di depan tidak hilang
export const KOLOM_DEBITUR = [
  { key: "no", header: "No *", width: 7, teks: true },
  { key: "unit", header: "Unit", width: 10, list: "unit" },
  { key: "nama_debitur", header: "Nama Debitur *", width: 26 },
  { key: "nomor_rekening_pinjaman", header: "Nomor Rekening Pinjaman", width: 22, teks: true },
  { key: "status_pinjaman", header: "Status Pinjaman", width: 14, list: "status" },
  { key: "nama_mks", header: "Nama MKS", width: 24, list: "mks" },
  { key: "jenis_pinjaman", header: "Jenis Pinjaman", width: 14, list: "jenisPinjaman" },
  { key: "limit_pinjaman", header: "Limit Pinjaman (Juta)", width: 14 },
  { key: "bundel_agunan", header: "Bundel Agunan", width: 10, list: "bundel" },
  { key: "nomor_pk", header: "Nomor PK", width: 22, teks: true },
  { key: "nomor_bast", header: "Nomor BAST", width: 18, teks: true },
  { key: "nik_debitur", header: "NIK Debitur", width: 19, teks: true },
  { key: "deb_jalan", header: "Debitur - Jalan (tanpa kata Jalan)", width: 24 },
  { key: "deb_rt", header: "Debitur - RT", width: 8, teks: true },
  { key: "deb_rw", header: "Debitur - RW", width: 8, teks: true },
  { key: "deb_desa", header: "Debitur - Desa", width: 18 },
  { key: "deb_kecamatan", header: "Debitur - Kecamatan", width: 18 },
  { key: "deb_kabupaten", header: "Debitur - Kabupaten", width: 18 },
  { key: "nama_pasangan", header: "Nama Pasangan", width: 24 },
  { key: "nik_pasangan", header: "NIK Pasangan", width: 19, teks: true },
  { key: "pas_sumber", header: "Alamat Pasangan", width: 24, list: "sumberPasangan" },
  { key: "pas_jalan", header: "Pasangan - Jalan (tanpa kata Jalan)", width: 24 },
  { key: "pas_rt", header: "Pasangan - RT", width: 8, teks: true },
  { key: "pas_rw", header: "Pasangan - RW", width: 8, teks: true },
  { key: "pas_desa", header: "Pasangan - Desa", width: 18 },
  { key: "pas_kecamatan", header: "Pasangan - Kecamatan", width: 18 },
  { key: "pas_kabupaten", header: "Pasangan - Kabupaten", width: 18 },
  { key: "ada_ht", header: "Ada HT", width: 9, list: "yaTidak" },
  { key: "pengambil_agunan", header: "Pengambil Agunan (Nama|NIK; Nama|NIK)", width: 34 },
  { key: "keterangan_warning", header: "Keterangan / Warning", width: 28 },
  { key: "jaminan_utama", header: "Jaminan Utama (teks, bila tanpa rincian)", width: 34 },
  { key: "moral_obligasi", header: "Moral Obligasi (teks, bila tanpa rincian)", width: 34 },
];

export const KOLOM_AGUNAN = [
  { key: "no", header: "No Debitur *", width: 11, teks: true },
  { key: "nama", header: "Nama Debitur (otomatis)", width: 24, rumus: true },
  { key: "peran", header: "Peran", width: 14, list: "peran" },
  { key: "jenis", header: "Jenis Agunan", width: 16, list: "jenisAgunan" },
  { key: "nomor", header: "Nomor Sertifikat / BPKB *", width: 22, teks: true },
  { key: "atas_nama", header: "Atas Nama", width: 26 },
  { key: "luas", header: "Luas (M2)", width: 10 },
  { key: "tanggal_pembukuan", header: "Tanggal Pembukuan", width: 15, tanggal: true },
  { key: "desa", header: "Desa Sertifikat", width: 18 },
  { key: "kecamatan", header: "Kecamatan", width: 18 },
  { key: "kabupaten", header: "Kabupaten", width: 18 },
  { key: "ht", header: "Masuk HT", width: 10, list: "yaTidak" },
  { key: "peringkat", header: "Peringkat HT", width: 12, list: "peringkat" },
  { key: "nomor_ht", header: "Nomor HT", width: 16, teks: true },
  { key: "tanggal_apht", header: "Tanggal APHT", width: 14, tanggal: true },
  { key: "provinsi", header: "Provinsi", width: 14 },
];

export const KOLOM_PIHAK = [
  { key: "no", header: "No Debitur *", width: 11, teks: true },
  { key: "nama_debitur", header: "Nama Debitur (otomatis)", width: 24, rumus: true },
  { key: "nama", header: "Nama *", width: 26 },
  { key: "nik", header: "NIK", width: 19, teks: true },
  { key: "hubungan", header: "Hubungan", width: 18, list: "hubungan" },
  { key: "sumber", header: "Alamat", width: 24, list: "sumberPihak" },
  { key: "jalan", header: "Jalan (tanpa kata Jalan)", width: 24 },
  { key: "rt", header: "RT", width: 8, teks: true },
  { key: "rw", header: "RW", width: 8, teks: true },
  { key: "desa", header: "Desa", width: 18 },
  { key: "kecamatan", header: "Kecamatan", width: 18 },
  { key: "kabupaten", header: "Kabupaten", width: 18 },
];

const EKSTRA_EKSPOR = [
  { key: "nomor_urut", header: "Nomor Urut (info)", width: 10 },
  { key: "sumber_input", header: "Sumber Input (info)", width: 12 },
  { key: "dibuat", header: "Dibuat (info)", width: 17 },
  { key: "diperbarui", header: "Diperbarui (info)", width: 17 },
];

const PETUNJUK = [
  "PETUNJUK IMPOR EXCEL - AGUNAN LUNAS",
  "",
  `1. Isi sheet "${SHEET_DEBITUR}": 1 baris = 1 debitur. Kolom "No" wajib diisi dan tidak boleh kembar (1, 2, 3, ...).`,
  `2. Isi sheet "${SHEET_AGUNAN}": 1 baris = 1 agunan (SHM, SHM NIB, BPKB). Tulis "No Debitur" sesuai kolom No di sheet ${SHEET_DEBITUR}.`,
  `3. Isi sheet "${SHEET_PIHAK}": 1 baris = 1 pihak lain (misal pemilik agunan, ayah/ibu debitur), dikaitkan dengan "No Debitur".`,
  "4. Kolom berpanah (Unit, Nama MKS, Status, Jenis Pinjaman, Bundel, Ada HT, Peran, Jenis Agunan, Masuk HT, Peringkat, Alamat) dipilih dari daftar, tidak diketik.",
  "5. Kolom Jalan cukup ditulis nama jalannya saja, tanpa kata Jalan/Jl. (contoh: Danau Embat). Kata \"Jalan\" ditambahkan otomatis saat dicetak.",
  "6. Nama, jalan, desa, kecamatan, kabupaten otomatis dijadikan huruf besar di awal kata (contoh: Danau Ranau), termasuk Atas Nama di sertifikat (contoh: Lilik Haryanto).",
  '7. Alamat Pasangan / Pihak Lain bisa dipilih "Sama dengan Debitur", "Sama dengan Pasangan", atau "Sama dengan Pihak Lain 1". Pilih "Isi Sendiri" lalu isi kolom alamatnya bila berbeda.',
  '8. Ada HT = Ya bila agunan diikat Hak Tanggungan. Di sheet Agunan, tandai "Masuk HT = Ya" pada agunan yang diikat (biasanya agunan utama, moral juga bisa), lalu isi Peringkat, Nomor HT, Tanggal APHT.',
  "9. Tanggal ditulis dd/mm/yyyy (contoh 21/03/2019) atau pakai format tanggal Excel.",
  "10. Limit pinjaman dalam juta rupiah. Contoh: 200 berarti Rp200.000.000, 150,6 berarti Rp150.600.000.",
  "11. Jika rincian agunan diisi, kolom teks Jaminan Utama / Moral Obligasi dibuat otomatis dari rincian.",
  `12. Baris dengan No "${PENANDA_CONTOH}" hanyalah contoh dan tidak ikut diimpor. Boleh dihapus.`,
  "13. Debitur yang sudah ada (unit + nomor rekening, atau unit + nama bila rekening kosong) bisa diperbarui: kolom yang diisi menimpa data lama, kolom kosong tidak mengubah data lama.",
  "14. File hasil Ekspor Excel memakai format yang sama, jadi bisa diedit lalu diimpor kembali.",
  "15. Maksimal 2000 debitur dan ukuran file 5 MB per impor.",
];

let ExcelJS;
async function muatExcelJs() {
  if (!ExcelJS) {
    // paket siap pakai untuk browser; impor "exceljs" biasa menarik paket Node (rimraf) dan membuat build gagal
    const mod = await import("exceljs/dist/exceljs.min.js");
    ExcelJS = mod.default || mod;
  }
  return ExcelJS;
}

const kolHuruf = (n) => {
  let s = "";
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

function tglExcel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : "";
}

const HIJAU = "FF174C40";

function siapkanSheet(ws, kolom, { contoh = false } = {}) {
  ws.columns = kolom.map((k) => ({ header: k.header, key: k.key, width: k.width }));
  const head = ws.getRow(1);
  head.height = 30;
  head.eachCell((c) => {
    c.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HIJAU } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    c.border = { bottom: { style: "thin", color: { argb: "FF0F3A30" } } };
  });
  ws.views = [{ state: "frozen", ySplit: 1, xSplit: kolom === KOLOM_DEBITUR ? 3 : 2 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: kolom.length } };
  kolom.forEach((k, i) => {
    const col = ws.getColumn(i + 1);
    col.font = { name: "Arial", size: 10 };
    if (k.teks) col.numFmt = "@";
    if (k.tanggal) col.numFmt = "dd/mm/yyyy";
  });
  return contoh;
}

function pasangDropdown(ws, kolom, rentang) {
  kolom.forEach((k, i) => {
    if (!k.list || !rentang[k.list]) return;
    const h = kolHuruf(i + 1);
    ws.dataValidations.add(`${h}2:${h}${BARIS_MAKS}`, {
      type: "list",
      allowBlank: true,
      showErrorMessage: k.list !== "hubungan",
      errorStyle: "stop",
      errorTitle: "Pilih dari daftar",
      error: "Silakan pilih isi dari daftar (klik panah di sel).",
      formulae: [rentang[k.list]],
    });
  });
}

function pasangRumusNama(ws, kolom) {
  const iNo = kolom.findIndex((k) => k.key === "no") + 1;
  const iNama = kolom.findIndex((k) => k.rumus) + 1;
  const hNo = kolHuruf(iNo);
  const nDeb = KOLOM_DEBITUR.findIndex((k) => k.key === "nama_debitur") + 1;
  const hNamaDeb = kolHuruf(nDeb);
  const sumber = `'${SHEET_DEBITUR}'!$A:$${hNamaDeb}`;
  return (rowNumber) => {
    const cell = ws.getRow(rowNumber).getCell(iNama);
    cell.value = {
      formula: `IF(${hNo}${rowNumber}="","",IFERROR(VLOOKUP(${hNo}${rowNumber}&"",${sumber},${nDeb},FALSE),"(No tidak ditemukan)"))`,
    };
    cell.font = { name: "Arial", size: 10, color: { argb: "FF64748B" }, italic: true };
  };
}

function gayaContoh(row) {
  row.eachCell({ includeEmpty: false }, (c) => {
    c.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF64748B" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  });
}

function barisDebitur(item, no) {
  const deb = normAlamat(item.alamat_debitur);
  const pas = normAlamat(item.alamat_pasangan, item.nama_pasangan ? SUMBER.DEBITUR : "");
  return {
    no: String(no),
    unit: item.unit_excel || "",
    nama_debitur: item.nama_debitur || "",
    nomor_rekening_pinjaman: item.nomor_rekening_pinjaman || "",
    status_pinjaman: String(item.status_pinjaman || "").toUpperCase() === "OUTSTANDING" ? "Belum Lunas" : "Lunas",
    nama_mks: item.nama_mks || "",
    jenis_pinjaman: item.jenis_pinjaman || "",
    limit_pinjaman: item.limit_pinjaman == null || item.limit_pinjaman === "" ? "" : Number(item.limit_pinjaman),
    bundel_agunan: item.bundel_agunan ?? "",
    nomor_pk: item.nomor_pk || "",
    nomor_bast: item.nomor_bast || "",
    nik_debitur: item.nik_debitur || "",
    deb_jalan: deb.jalan,
    deb_rt: deb.rt,
    deb_rw: deb.rw,
    deb_desa: deb.desa,
    deb_kecamatan: deb.kecamatan,
    deb_kabupaten: deb.kabupaten,
    nama_pasangan: item.nama_pasangan || "",
    nik_pasangan: item.nik_pasangan || "",
    pas_sumber: item.nama_pasangan ? SUMBER_LABEL[pas.sumber] || "Isi Sendiri" : "",
    pas_jalan: pas.sumber ? "" : pas.jalan,
    pas_rt: pas.sumber ? "" : pas.rt,
    pas_rw: pas.sumber ? "" : pas.rw,
    pas_desa: pas.sumber ? "" : pas.desa,
    pas_kecamatan: pas.sumber ? "" : pas.kecamatan,
    pas_kabupaten: pas.sumber ? "" : pas.kabupaten,
    ada_ht: item.ada_ht ? "Ya" : "Tidak",
    pengambil_agunan: (item.pengambil_agunan || []).map((p) => (p.nik ? `${p.nama}|${p.nik}` : p.nama)).join("; "),
    keterangan_warning: item.keterangan_warning || "",
    jaminan_utama: daftarRinci(item.agunan_rinci).length ? "" : item.jaminan_utama || "",
    moral_obligasi: daftarRinci(item.agunan_rinci).length ? "" : item.moral_obligasi || "",
  };
}

function barisAgunan(a, no) {
  const x = normAgunan(a);
  return {
    no: String(no),
    peran: x.peran === "MORAL" ? "Moral" : "Utama",
    jenis: x.jenis,
    nomor: x.nomor,
    atas_nama: x.atas_nama,
    luas: x.luas ? Number(String(x.luas).replace(",", ".")) || x.luas : "",
    tanggal_pembukuan: tglExcel(x.tanggal_pembukuan),
    desa: x.desa,
    kecamatan: x.kecamatan,
    kabupaten: x.kabupaten,
    ht: x.ht ? "Ya" : "Tidak",
    peringkat: x.ht ? x.peringkat : "",
    nomor_ht: x.ht ? x.nomor_ht : "",
    tanggal_apht: x.ht ? tglExcel(x.tanggal_apht) : "",
    provinsi: x.provinsi,
  };
}

function barisPihak(p, no) {
  const a = normAlamat(p.alamat, SUMBER.DEBITUR);
  return {
    no: String(no),
    nama: p.nama || "",
    nik: p.nik || "",
    hubungan: p.hubungan || "",
    sumber: SUMBER_LABEL[a.sumber] || "Isi Sendiri",
    jalan: a.sumber ? "" : a.jalan,
    rt: a.sumber ? "" : a.rt,
    rw: a.sumber ? "" : a.rw,
    desa: a.sumber ? "" : a.desa,
    kecamatan: a.sumber ? "" : a.kecamatan,
    kabupaten: a.sumber ? "" : a.kabupaten,
  };
}

const CONTOH_DEBITUR = {
  no: PENANDA_CONTOH,
  nama_debitur: "Budi Santoso",
  nomor_rekening_pinjaman: "1100012345678",
  status_pinjaman: "Lunas",
  jenis_pinjaman: "KUR",
  limit_pinjaman: 150.6,
  bundel_agunan: 3,
  nomor_pk: "PK/2024/001",
  nik_debitur: "1508012345678901",
  deb_jalan: "Danau Embat",
  deb_rt: "002",
  deb_rw: "001",
  deb_desa: "Kuamang Jaya",
  deb_kecamatan: "Pelepat Ilir",
  deb_kabupaten: "Bungo",
  nama_pasangan: "Siti Aminah",
  nik_pasangan: "1508012345678902",
  pas_sumber: "Sama dengan Debitur",
  ada_ht: "Ya",
  pengambil_agunan: "Budi Santoso|1508012345678901; Siti Aminah|1508012345678902",
};
const CONTOH_AGUNAN = [
  {
    no: PENANDA_CONTOH,
    peran: "Utama",
    jenis: "SHM",
    nomor: "534",
    atas_nama: "Budi Santoso",
    luas: 20000,
    tanggal_pembukuan: tglExcel("2019-03-21"),
    desa: "Kuamang Jaya",
    kecamatan: "Pelepat Ilir",
    kabupaten: "Bungo",
    ht: "Ya",
    peringkat: "I",
    nomor_ht: "00755/2024",
    tanggal_apht: tglExcel("2024-05-02"),
    provinsi: "Jambi",
  },
  {
    no: PENANDA_CONTOH,
    peran: "Moral",
    jenis: "SHM NIB",
    nomor: "06.03.000003829.0",
    atas_nama: "Supardi",
    luas: 625,
    tanggal_pembukuan: tglExcel("2015-08-10"),
    desa: "Kuamang Jaya",
    kecamatan: "Pelepat Ilir",
    kabupaten: "Bungo",
    ht: "Tidak",
  },
];
const CONTOH_PIHAK = {
  no: PENANDA_CONTOH,
  nama: "Supardi",
  nik: "1508012345678903",
  hubungan: "Pemilik Agunan",
  sumber: "Isi Sendiri",
  jalan: "Poros Desa",
  rt: "004",
  rw: "002",
  desa: "Kuamang Jaya",
  kecamatan: "Pelepat Ilir",
  kabupaten: "Bungo",
};

/**
 * Buat workbook Excel (Blob). rows kosong = template; rows terisi = ekspor.
 * daftar: { unit: ["JKK1", ...], mks: ["NAMA", ...], hubungan: [...] }
 */
export async function buatExcelAgunanLunas({ rows = [], daftar, ekspor = false }) {
  const Excel = await muatExcelJs();
  const wb = new Excel.Workbook();
  wb.creator = "JOSJIS";
  wb.created = new Date();

  const wsDeb = wb.addWorksheet(SHEET_DEBITUR, { properties: { tabColor: { argb: HIJAU } } });
  const wsAg = wb.addWorksheet(SHEET_AGUNAN);
  const wsPi = wb.addWorksheet(SHEET_PIHAK);
  const wsPet = ekspor ? null : wb.addWorksheet("Petunjuk");
  const wsDaf = wb.addWorksheet(SHEET_DAFTAR, { state: "veryHidden" });

  // daftar pilihan di sheet tersembunyi
  const lists = {
    unit: daftar.unit || [],
    mks: daftar.mks?.length ? daftar.mks : [""],
    status: ["Lunas", "Belum Lunas"],
    jenisPinjaman: ["KUR", "KUM"],
    bundel: Array.from({ length: 10 }, (_, i) => i + 1),
    yaTidak: ["Ya", "Tidak"],
    peran: ["Utama", "Moral"],
    jenisAgunan: ["SHM", "SHM NIB", "BPKB", "SURAT KETERANGAN"],
    peringkat: PERINGKAT_HT,
    sumberPasangan: ["Sama dengan Debitur", "Sama dengan Pihak Lain 1", "Isi Sendiri"],
    sumberPihak: ["Sama dengan Debitur", "Sama dengan Pasangan", "Sama dengan Pihak Lain 1", "Isi Sendiri"],
    hubungan: daftar.hubungan || [],
  };
  const rentang = {};
  Object.entries(lists).forEach(([nama, isi], i) => {
    const h = kolHuruf(i + 1);
    wsDaf.getCell(`${h}1`).value = nama;
    isi.forEach((v, j) => {
      wsDaf.getCell(`${h}${j + 2}`).value = v;
    });
    rentang[nama] = `${SHEET_DAFTAR}!$${h}$2:$${h}$${Math.max(2, isi.length + 1)}`;
  });

  const kolDeb = ekspor ? [...KOLOM_DEBITUR, ...EKSTRA_EKSPOR] : KOLOM_DEBITUR;
  siapkanSheet(wsDeb, kolDeb);
  siapkanSheet(wsAg, KOLOM_AGUNAN);
  siapkanSheet(wsPi, KOLOM_PIHAK);
  pasangDropdown(wsDeb, kolDeb, rentang);
  pasangDropdown(wsAg, KOLOM_AGUNAN, rentang);
  pasangDropdown(wsPi, KOLOM_PIHAK, rentang);
  const rumusAg = pasangRumusNama(wsAg, KOLOM_AGUNAN);
  const rumusPi = pasangRumusNama(wsPi, KOLOM_PIHAK);

  if (!ekspor) {
    const c = { ...CONTOH_DEBITUR, unit: lists.unit[0] || "", nama_mks: daftar.mks?.[0] || "" };
    gayaContoh(wsDeb.addRow(c));
    CONTOH_AGUNAN.forEach((a) => {
      const r = wsAg.addRow(a);
      rumusAg(r.number);
      gayaContoh(r);
    });
    const rp = wsPi.addRow(CONTOH_PIHAK);
    rumusPi(rp.number);
    gayaContoh(rp);
  }

  rows.forEach((item, idx) => {
    const no = idx + 1;
    const r = barisDebitur(item, no);
    if (ekspor) {
      r.nomor_urut = item.nomor_urut == null ? "" : Number(item.nomor_urut);
      r.sumber_input = item.sumber_input || "";
      r.dibuat = item.created_at ? new Date(item.created_at) : "";
      r.diperbarui = item.updated_at ? new Date(item.updated_at) : "";
    }
    wsDeb.addRow(r);
    daftarRinci(item.agunan_rinci).forEach((a) => rumusAg(wsAg.addRow(barisAgunan(a, no)).number));
    (item.pihak_lain || []).forEach((p) => rumusPi(wsPi.addRow(barisPihak(p, no)).number));
  });
  // rumus "Nama Debitur (otomatis)" disiapkan juga untuk baris kosong berikutnya
  [
    [wsAg, rumusAg],
    [wsPi, rumusPi],
  ].forEach(([ws, rumus]) => {
    const akhir = Math.max(300, ws.rowCount + 200);
    for (let n = ws.rowCount + 1; n <= akhir; n += 1) rumus(n);
  });
  // kolom teks (NIK, rekening, nomor) diformat Teks per sel, supaya 1100020317035 tidak berubah jadi 1,1E+12
  [
    [wsDeb, kolDeb],
    [wsAg, KOLOM_AGUNAN],
    [wsPi, KOLOM_PIHAK],
  ].forEach(([ws, kolom]) => {
    kolom.forEach((k, i) => {
      if (!k.teks) return;
      for (let n = 2; n <= BARIS_MAKS; n += 1) {
        const cell = ws.getRow(n).getCell(i + 1);
        cell.numFmt = "@";
        if (typeof cell.value === "number") cell.value = String(cell.value);
      }
    });
  });
  if (ekspor) {
    ["dibuat", "diperbarui"].forEach((k) => {
      wsDeb.getColumn(k).numFmt = "dd/mm/yyyy hh:mm";
    });
  }

  if (wsPet) {
    wsPet.getColumn(1).width = 140;
    PETUNJUK.forEach((t, i) => {
      const c = wsPet.getCell(`A${i + 1}`);
      c.value = t;
      c.font = { name: "Arial", size: i === 0 ? 13 : 10, bold: i === 0 };
      c.alignment = { wrapText: true, vertical: "top" };
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/* ---------------- Pembaca format lengkap ---------------- */

const normHead = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function petaKolom(headerRow, kolom) {
  const peta = {};
  const heads = (headerRow || []).map(normHead);
  kolom.forEach((k) => {
    const target = normHead(k.header);
    let idx = heads.findIndex((h) => h === target);
    if (idx < 0) {
      // toleran: judul tanpa tanda * atau keterangan dalam kurung
      const pendek = normHead(k.header.replace(/\(.*?\)|\*/g, ""));
      idx = heads.findIndex((h) => h === pendek || h.startsWith(pendek));
    }
    if (idx >= 0) peta[k.key] = idx;
  });
  return peta;
}

/** Nilai sel -> teks; tanggal (serial Excel / dd/mm/yyyy / yyyy-mm-dd) -> ISO. */
function teksSel(v) {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
  return String(v).trim();
}

function tanggalSah(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function tanggalSel(v, XLSX) {
  if (v == null || v === "") return { iso: "" };
  if (typeof v === "number") {
    const d = XLSX?.SSF?.parse_date_code?.(v);
    if (!d) return { error: true };
    return { iso: `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` };
  }
  if (v instanceof Date) return { iso: v.toISOString().slice(0, 10) };
  const t = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) {
    const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    return tanggalSah(iso) ? { iso } : { error: true };
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(t);
  if (m) {
    const y = m[3].length === 2 ? `${Number(m[3]) > 50 ? 19 : 20}${m[3]}` : m[3];
    const iso = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (tanggalSah(iso)) return { iso };
  }
  return { error: true };
}

function bacaSheet(XLSX, sheet, kolom) {
  if (!sheet || !sheet["!ref"]) return { rows: [], offset: 0, peta: {} };
  const offset = XLSX.utils.decode_range(sheet["!ref"]).s.r;
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true, blankrows: true });
  const peta = petaKolom(aoa[0], kolom);
  const rows = [];
  for (let i = 1; i < aoa.length; i += 1) {
    const r = aoa[i] || [];
    if (r.every((c) => String(c ?? "").trim() === "")) continue;
    const obj = { __baris: offset + i + 1 };
    kolom.forEach((k) => {
      const v = peta[k.key] === undefined ? "" : r[peta[k.key]];
      obj[k.key] = k.tanggal ? v : teksSel(v);
    });
    rows.push(obj);
  }
  return { rows, offset, peta };
}

export function adaFormatLengkap(workbook) {
  return workbook.SheetNames.some((n) => normHead(n) === normHead(SHEET_DEBITUR));
}

/**
 * Baca workbook format lengkap -> { records, errors }.
 * record: { rowNo, data: {kolom debitur...}, agunan: [...], pihak: [...], punyaAgunan, punyaPihak }
 */
export function bacaFormatLengkap(XLSX, workbook) {
  const cari = (nama) => workbook.SheetNames.find((n) => normHead(n) === normHead(nama));
  const deb = bacaSheet(XLSX, workbook.Sheets[cari(SHEET_DEBITUR)], KOLOM_DEBITUR);
  const ag = bacaSheet(XLSX, workbook.Sheets[cari(SHEET_AGUNAN)], KOLOM_AGUNAN);
  const pi = bacaSheet(XLSX, workbook.Sheets[cari(SHEET_PIHAK)], KOLOM_PIHAK);
  const errors = [];
  if (deb.peta.nama_debitur === undefined)
    throw new Error(`Kolom "Nama Debitur" tidak ditemukan di sheet "${SHEET_DEBITUR}". Gunakan Template Import terbaru.`);

  const records = [];
  const byNo = new Map();
  const byNama = new Map();
  const kunciNama = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // cari debitur: lewat No Debitur, atau lewat nama bila No kosong/salah
  const cariRec = (no, nama) => byNo.get(no) || (kunciNama(nama) && byNama.get(kunciNama(nama))) || null;
  for (const r of deb.rows) {
    const no = String(r.no || "").trim();
    if (no.toUpperCase() === PENANDA_CONTOH) continue;
    const rec = { rowNo: r.__baris, sheet: SHEET_DEBITUR, data: r, agunan: [], pihak: [] };
    if (!no) {
      if (String(r.nama_debitur || "").trim())
        errors.push({ baris: `${SHEET_DEBITUR} ${r.__baris}`, pesan: 'Kolom "No" kosong, agunan / pihak lain dicocokkan lewat nama debitur.', info: true });
      const kn = kunciNama(r.nama_debitur);
      if (kn) byNama.set(kn, byNama.has(kn) ? null : rec);
      records.push(rec);
      continue;
    }
    if (byNo.has(no)) {
      errors.push({ baris: `${SHEET_DEBITUR} ${r.__baris}`, pesan: `No ${no} dipakai lebih dari sekali.` });
      continue;
    }
    byNo.set(no, rec);
    const kn = kunciNama(r.nama_debitur);
    if (kn) byNama.set(kn, byNama.has(kn) ? null : rec); // nama kembar tidak dipakai untuk mencocokkan
    records.push(rec);
  }

  for (const r of ag.rows) {
    const no = String(r.no || "").trim();
    if (no.toUpperCase() === PENANDA_CONTOH) continue;
    const label = `${SHEET_AGUNAN} ${r.__baris}`;
    if (!no && !String(r.nomor || "").trim() && !String(r.atas_nama || "").trim()) continue;
    const rec = cariRec(no, r.nama);
    if (!rec) {
      errors.push({
        baris: label,
        pesan: `Agunan No. ${r.nomor || "-"} tidak terhubung ke debitur: No Debitur "${no || "kosong"}" tidak ada di sheet ${SHEET_DEBITUR}.`,
        blokir: true,
      });
      continue;
    }
    const jenis = String(r.jenis || "SHM").trim().toUpperCase().replace(/\s+/g, " ");
    if (!["SHM", "SHM NIB", "BPKB", "SURAT KETERANGAN"].includes(jenis)) {
      errors.push({ baris: label, pesan: `Jenis agunan "${r.jenis}" tidak dikenali.` });
      rec.gagal = true;
      continue;
    }
    if (!String(r.nomor || "").trim()) {
      errors.push({ baris: label, pesan: "Nomor sertifikat / BPKB kosong." });
      rec.gagal = true;
      continue;
    }
    const tgl = tanggalSel(r.tanggal_pembukuan, XLSX);
    const apht = tanggalSel(r.tanggal_apht, XLSX);
    if (tgl.error || apht.error) {
      errors.push({ baris: label, pesan: "Tanggal tidak terbaca. Tulis dd/mm/yyyy, contoh 21/03/2019." });
      rec.gagal = true;
      continue;
    }
    const ht = yaTidak(r.ht);
    const peringkat = String(r.peringkat || "").trim().toUpperCase();
    if (ht && peringkat && !PERINGKAT_HT.includes(peringkat)) {
      errors.push({ baris: label, pesan: `Peringkat HT "${r.peringkat}" tidak dikenali (I sampai VI).` });
      rec.gagal = true;
      continue;
    }
    rec.agunan.push({
      peran: /moral/i.test(r.peran) ? "MORAL" : "UTAMA",
      jenis,
      nomor: String(r.nomor).trim(),
      atas_nama: r.atas_nama,
      luas: String(r.luas || "").replace(/\./g, ""),
      tanggal_pembukuan: tgl.iso,
      desa: r.desa,
      kecamatan: r.kecamatan,
      kabupaten: r.kabupaten,
      provinsi: r.provinsi,
      ht: Boolean(ht),
      peringkat: peringkat || "I",
      nomor_ht: r.nomor_ht,
      tanggal_apht: apht.iso,
    });
  }

  for (const r of pi.rows) {
    const no = String(r.no || "").trim();
    if (no.toUpperCase() === PENANDA_CONTOH) continue;
    const label = `${SHEET_PIHAK} ${r.__baris}`;
    if (!no && !String(r.nama || "").trim()) continue;
    const rec = cariRec(no, r.nama_debitur);
    if (!rec) {
      errors.push({
        baris: label,
        pesan: `Pihak lain ${r.nama || "-"} tidak terhubung ke debitur: No Debitur "${no || "kosong"}" tidak ada di sheet ${SHEET_DEBITUR}.`,
        blokir: true,
      });
      continue;
    }
    if (!String(r.nama || "").trim()) {
      errors.push({ baris: label, pesan: "Nama pihak lain kosong." });
      rec.gagal = true;
      continue;
    }
    const sumber = sumberDariLabel(r.sumber);
    if (sumber === null) {
      errors.push({ baris: label, pesan: `Pilihan alamat "${r.sumber}" tidak dikenali.` });
      rec.gagal = true;
      continue;
    }
    if (sumber === SUMBER.PIHAK1 && rec.pihak.length === 0) {
      errors.push({ baris: label, pesan: 'Pihak lain pertama tidak bisa memakai "Sama dengan Pihak Lain 1".' });
      rec.gagal = true;
      continue;
    }
    rec.pihak.push({
      nama: r.nama,
      nik: String(r.nik || "").replace(/\D/g, ""),
      hubungan: r.hubungan,
      alamat: { sumber, jalan: r.jalan, rt: r.rt, rw: r.rw, desa: r.desa, kecamatan: r.kecamatan, kabupaten: r.kabupaten },
    });
  }

  return { records, errors, punyaSheetAgunan: Boolean(cari(SHEET_AGUNAN)), punyaSheetPihak: Boolean(cari(SHEET_PIHAK)) };
}

/** Bentuk form (seperti FormModal) dari record format lengkap. */
export function formDariRecord(rec) {
  const d = rec.data;
  const sumberPas = sumberDariLabel(d.pas_sumber);
  const adaHt = yaTidak(d.ada_ht);
  return {
    nama_debitur: d.nama_debitur,
    nomor_rekening_pinjaman: d.nomor_rekening_pinjaman,
    jaminan_utama: d.jaminan_utama,
    moral_obligasi: d.moral_obligasi,
    nama_mks: d.nama_mks,
    bundel_agunan: d.bundel_agunan,
    nomor_pk: d.nomor_pk,
    nik_debitur: d.nik_debitur,
    nama_pasangan: d.nama_pasangan,
    nik_pasangan: d.nik_pasangan,
    nomor_bast: d.nomor_bast,
    jenis_pinjaman: d.jenis_pinjaman,
    limit_pinjaman: d.limit_pinjaman,
    keterangan_warning: d.keterangan_warning,
    alamat_debitur: {
      jalan: d.deb_jalan,
      rt: d.deb_rt,
      rw: d.deb_rw,
      desa: d.deb_desa,
      kecamatan: d.deb_kecamatan,
      kabupaten: d.deb_kabupaten,
    },
    alamat_pasangan: {
      sumber:
        sumberPas === null
          ? SUMBER.SENDIRI
          : sumberPas === SUMBER.SENDIRI && !d.pas_jalan && !d.pas_desa && !String(d.pas_sumber || "").trim()
            ? SUMBER.DEBITUR
            : sumberPas,
      jalan: d.pas_jalan,
      rt: d.pas_rt,
      rw: d.pas_rw,
      desa: d.pas_desa,
      kecamatan: d.pas_kecamatan,
      kabupaten: d.pas_kabupaten,
    },
    sumberPasanganSalah: sumberPas === null ? d.pas_sumber : null,
    agunan_rinci: rec.agunan,
    ada_ht: adaHt === undefined ? false : adaHt ?? rec.agunan.some((a) => a.ht),
    adaHtSalah: adaHt === undefined ? d.ada_ht : null,
    adaHtKosong: adaHt === null,
  };
}
