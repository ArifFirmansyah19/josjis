/* ============================================================
 * Berkas Excel halaman PK: template import, export, dan pembacaan file.
 * Susunan kolomnya di pkExcelKolom.js, pemeriksaannya di pkExcelPeriksa.js.
 * Pustaka Excel dimuat hanya saat tombolnya ditekan.
 * ========================================================== */

import { flattenAgunan, withFallback } from "./agunanPemilik";
import { MAKS_BARIS_ANAK, MAKS_BARIS_IMPOR } from "./pkExcelPeriksa";
import { susunanSheet } from "./pkExcelKolom";
import { kunciKolom } from "./pkExcelNilai";
import { JENIS_JIWA } from "./pkData";

/* ---------- contoh isian ---------- */

// baris contoh per sheet: judul kolom -> isi. Kolom yang tidak ditulis dibiarkan kosong.
const A = { "Nama Debitur": "ARIF CHANDRA", "Rekening Pinjaman": "1100012345678", "Nomor PK": "R02.Um.JKN/492/KUM/2026" };
const B = { "Nama Debitur": "BUDI SANTOSO", "Rekening Pinjaman": "1100012345999", "Nomor PK": "R02.Um.JKN/493/KUR/2026" };
const SHM_A = "05.07.01.12.1.00123";

export const CONTOH = {
  pk: [
    null, // baris pertama memakai contoh dari tiap kolom
    {
      ...B, "Nomor Aplikasi": "KUR11081A16102002", CIF: "87654321", "Jenis Kredit": "KUR", "Jenis Pinjaman": "Baru",
      "Status PK": "AKTIF", "Tanggal PK": "18", "Bulan PK": "Desember", "Tahun PK": "2026", "Limit Kredit": "100000000", "Jangka Waktu (Bulan)": "36",
      Angsuran: "3042500", "Jenis Kelamin": "LAKI-LAKI", "Status Debitur": "Lajang", NIK: "1501011234560003",
      "Tempat Lahir": "Bungo", "Tanggal Lahir": "21/08/1995", Pekerjaan: "Wiraswasta", RT: "03", RW: "01",
      "Desa / Kelurahan": "Kuamang Kuning", Kecamatan: "Pelepat", Kabupaten: "Bungo", "Nomor HP": "082198765432",
    },
  ],
  pihak: [null, { ...A, "Nama Pihak Ketiga": "Aminah", NIK: "1501014101650002", Hubungan: "Ibu Debitur", "Sumber Alamat": "Sama dengan pihak ketiga pertama" }],
  agunan: [
    null,
    { ...A, Peran: "Moral Obligasi", "Jenis Agunan": "SHM", "Nomor Sertifikat / BPKB": "05.07.01.12.1.00456", "Pemilik Diambil Dari": "Pihak ketiga", "Nama Pemilik": "Sulaiman", "Posisi Agunan": "CO" },
    { ...B, "Jenis Agunan": "BPKB", "Nomor Sertifikat / BPKB": "N01234567", "Nilai Agunan": "60000000", "Nomor Polisi": "BH 1234 KK", Merek: "Toyota", "Tipe Kendaraan": "Hilux", "Tahun Kendaraan": "2018", "Pemilik Diambil Dari": "Debitur" },
  ],
  pengikatan: [null],
  asuransi: [
    null,
    { ...A, "Jenis Asuransi": "SIJITU", "Status Order": "Sudah" },
    { ...B, "Jenis Asuransi": "Penjaminan", "Penjamin KUR": "ASKRINDO", "Nomor Polis": "ASK-26-001" },
  ],
  dokumen: [null],
  migrasi: [null],
};

const barisContoh = (sheet) =>
  CONTOH[sheet.id].map((c) => {
    if (c) return sheet.kolom.filter((k) => !k.info).map((k) => c[k.head] ?? "");
    return sheet.kolom.filter((k) => !k.info).map((k) => k.contoh ?? "");
  });

/* ---------- penulis berkas ---------- */

const HIJAU = "FF174C40";
const HIJAU_MUDA = "FFDCEBE5";
const ABU = "FFE4E4E7";
const FORMAT = { n: "General", thn: "0", rp: "#,##0", rp2: "#,##0.00", tgl: "dd/mm/yyyy" };
const formatKolom = (k) => FORMAT[k.tipe] || "@"; // teks: NIK dan rekening tidak terpotong

async function excelJs() {
  // paket siap pakai untuk browser, sama seperti dokumen migrasi
  const mod = await import("exceljs/dist/exceljs.min.js");
  return mod.default || mod;
}

const hurufKolom = (n) => {
  let s = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};

const GARIS = { style: "thin", color: { argb: "FFD4D4D8" } };

function gayaJudul(sel, k) {
  const warna = k.wajib ? HIJAU : k.info ? ABU : HIJAU_MUDA;
  sel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: warna } };
  sel.font = { name: "Calibri", bold: true, size: 10, color: { argb: k.wajib ? "FFFFFFFF" : k.info ? "FF71717A" : "FF174C40" } };
  sel.alignment = { vertical: "middle", wrapText: true };
  sel.border = { bottom: GARIS, right: GARIS };
}

/** Sheet Pilihan berisi semua daftar dropdown. Hasil: fungsi(kolom) -> rumus daftar. */
function buatPilihan(wb, sheets, refs) {
  const daftar = new Map();
  sheets.forEach((s) =>
    s.kolom.forEach((k) => {
      if (!k.pilihan || k.info) return;
      const isi = typeof k.pilihan === "string" ? refs[k.pilihan].map((o) => o.label) : k.pilihan;
      if (isi.length) daftar.set(k, { kunci: isi.join("|"), isi, head: k.dokumenId ? "Status Dokumen PK" : k.head });
    }),
  );
  const letak = new Map();
  const ws = wb.addWorksheet("Pilihan", { views: [{ state: "frozen", ySplit: 1 }] });
  daftar.forEach(({ kunci, isi, head }) => {
    if (letak.has(kunci)) return;
    const c = letak.size + 1;
    const huruf = hurufKolom(c);
    letak.set(kunci, `Pilihan!$${huruf}$2:$${huruf}$${isi.length + 1}`);
    ws.getColumn(c).width = Math.min(Math.max(head.length, ...isi.map((x) => String(x).length)) + 3, 45);
    ws.getColumn(c).numFmt = "@";
    const j = ws.getCell(1, c);
    j.value = head;
    gayaJudul(j, {});
    isi.forEach((x, i) => (ws.getCell(i + 2, c).value = String(x)));
  });
  return (k) => (daftar.has(k) ? letak.get(daftar.get(k).kunci) : null);
}

function isiSheet(ws, kolom, baris, { rumus, maks }) {
  kolom.forEach((k, i) => {
    const c = i + 1;
    const col = ws.getColumn(c);
    col.width = Math.max(k.lebar || 16, 9);
    col.numFmt = formatKolom(k);
    const sel = ws.getCell(1, c);
    sel.value = k.head;
    sel.numFmt = "@";
    gayaJudul(sel, k);
    sel.note = k.info ? "Terisi otomatis oleh aplikasi. Tidak dibaca saat import." : k.aturan;
    const daftar = rumus?.(k);
    if (daftar) {
      const huruf = hurufKolom(c);
      ws.dataValidations.add(`${huruf}2:${huruf}${Math.max(maks, baris.length) + 1}`, {
        type: "list",
        allowBlank: true,
        formulae: [daftar],
        showErrorMessage: !k.bebas,
        errorTitle: k.head,
        error: "Pilih salah satu dari daftar.",
      });
    }
  });
  ws.getRow(1).height = 34;
  baris.forEach((b, r) => {
    b.forEach((v, c) => {
      if (v === null || v === undefined || v === "") return;
      const sel = ws.getCell(r + 2, c + 1);
      sel.value = v;
      sel.numFmt = formatKolom(kolom[c]);
    });
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(baris.length, 1) + 1, column: kolom.length } };
}

const PANDUAN = [
  "Isi data mulai baris ke-2. Baris judul jangan diubah, dipindah, atau dihapus. Kolom hijau tua adalah data penting, sebaiknya diisi.",
  "Mulai dari sheet Data PK. Sheet lain boleh dikosongkan bila datanya belum ada.",
  "Sheet lain terhubung ke PK lewat Rekening Pinjaman. Bila rekeningnya kosong, dipakai Nomor PK, lalu Nama Debitur. Isi juga Nomor PK bila rekeningnya dipakai lebih dari satu PK, dan Adendum Ke bila datanya milik PK adendum.",
  "PK yang sudah ada di aplikasi tidak perlu ditulis lagi di Data PK. Cukup isi sheet lain dengan rekening pinjamannya untuk menambah datanya.",
  "Pengikatan dan Riwayat Migrasi terhubung ke agunan lewat Nomor Sertifikat / BPKB.",
  "Data yang belum lengkap tetap diterima dan bisa dilengkapi nanti di aplikasi. Isian yang tidak terbaca, misalnya NIK 15 digit, dikosongkan dan dilaporkan.",
  "PK ditolak bila nomor PK dan rekening pinjamannya sudah ada. Adendum berbeda tidak dianggap duplikat. Baris kosong dilewati.",
  "Import hanya menambah. Data yang sudah ada di aplikasi dilewati dan tidak diubah atau ditimpa.",
  `Maksimal ${MAKS_BARIS_IMPOR} PK dan ${MAKS_BARIS_ANAK} baris untuk tiap sheet lain dalam sekali import.`,
  "Tanggal PK diisi di tiga kolom: tanggal (17), bulan (Desember), dan tahun (2026). Tanggal lainnya ditulis dd/mm/yyyy, misalnya 17/12/2026.",
  "Premi asuransi jiwa, premi kebakaran, dan biaya notaris cukup diisi di Data PK. Bila sheet Asuransi atau Pengikatan juga diisi untuk PK yang sama, sheet itu yang dipakai.",
  "NIK, rekening, nomor HP, RT, dan RW sudah berformat Teks. Saat menempel dari file lain, pilih Tempel Nilai (Paste Values) supaya formatnya tidak berubah.",
  "Nomor PK dan nomor order notaris ditulis apa adanya dan tidak dicatat di Register Surat Keluar.",
  "Agunan Utama yang diikat APHT otomatis masuk ke Pending Notaris, sama seperti saat diisi lewat formulir.",
  "Sebelum disimpan, aplikasi menampilkan jumlah data yang siap dan daftar baris yang dilewati beserta alasannya.",
];

function tulisPetunjuk(ws, sheets, { judul, pembuka }) {
  ws.getColumn(1).width = 30;
  ws.getColumn(2).width = 32;
  ws.getColumn(3).width = 9;
  ws.getColumn(4).width = 90;
  ws.getColumn(5).width = 30;
  let r = 1;
  const tulis = (c, v, gaya = {}) => {
    const sel = ws.getCell(r, c);
    sel.value = v;
    sel.alignment = { vertical: "top", wrapText: true };
    Object.assign(sel, gaya);
  };
  const lebar = (v, tinggi = 1) => {
    ws.mergeCells(r, 1, r, 4);
    tulis(1, v);
    ws.getRow(r).height = 15 * tinggi;
    r += 1;
  };
  const kepala = (isi) => {
    isi.forEach((v, i) => {
      ws.getCell(r, i + 1).value = v;
      gayaJudul(ws.getCell(r, i + 1), { wajib: true });
    });
    r += 1;
  };
  const bab = (v) => {
    r += 1;
    tulis(1, v, { font: { name: "Calibri", bold: true, size: 12, color: { argb: HIJAU } }, alignment: { wrapText: false } });
    r += 1;
  };

  tulis(1, judul, { font: { name: "Calibri", bold: true, size: 14, color: { argb: HIJAU } }, alignment: { wrapText: false } });
  r += 1;
  if (pembuka) lebar(pembuka);
  bab("Cara mengisi");
  PANDUAN.forEach((t, i) => lebar(`${i + 1}. ${t}`, t.length > 150 ? 2 : 1));
  bab("Isi tiap sheet");
  kepala(["Sheet", "Data penting", "", "Isi"]);
  sheets.forEach((s) => {
    tulis(1, s.nama, { font: { name: "Calibri", size: 11, bold: true } });
    tulis(2, s.kolom.filter((k) => k.wajib).map((k) => k.head).join(", "));
    tulis(4, s.isi);
    r += 1;
  });
  sheets.forEach((s) => {
    bab(`Ketentuan kolom: ${s.nama}`);
    kepala(["Kolom", "Contoh", "Penting", "Aturan pengisian"]);
    const kolom = s.kolom.filter((k) => !k.info && !k.dokumenId);
    const dok = s.kolom.filter((k) => k.dokumenId);
    [...kolom, ...(dok.length ? [{ ...dok[0], head: `${dok.length} kolom nama dokumen` }] : [])].forEach((k) => {
      tulis(1, k.head);
      tulis(2, k.contoh || "");
      tulis(3, k.wajib ? "Ya" : "");
      tulis(4, k.aturan);
      r += 1;
    });
  });
}

function tulisContoh(ws, sheets) {
  let r = 1;
  ws.getCell(r, 1).value = "Contoh isian. Sheet ini tidak ikut diimpor.";
  ws.getCell(r, 1).font = { name: "Calibri", bold: true, size: 12, color: { argb: HIJAU } };
  r += 2;
  let maks = 0;
  sheets.forEach((s) => {
    const kolom = s.kolom.filter((k) => !k.info);
    maks = Math.max(maks, kolom.length);
    ws.getCell(r, 1).value = `Sheet ${s.nama}`;
    ws.getCell(r, 1).font = { name: "Calibri", size: 11, bold: true };
    r += 1;
    kolom.forEach((k, i) => {
      ws.getCell(r, i + 1).value = k.head;
      gayaJudul(ws.getCell(r, i + 1), k);
    });
    ws.getRow(r).height = 34;
    r += 1;
    barisContoh(s).forEach((b) => {
      b.forEach((v, i) => {
        if (v === "") return;
        ws.getCell(r, i + 1).value = v;
        ws.getCell(r, i + 1).numFmt = "@";
      });
      r += 1;
    });
    r += 1;
  });
  for (let c = 1; c <= maks; c++) ws.getColumn(c).width = 24;
}

const BEKU = { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] };

/** Template kosong. refs: { mks, notaris, asuradur, dokumen }. */
export async function susunTemplate(refs) {
  const ExcelJS = await excelJs();
  const wb = new ExcelJS.Workbook();
  const sheets = susunanSheet(refs);
  tulisPetunjuk(wb.addWorksheet("Petunjuk"), sheets, { judul: "Template import data PK" });
  const lembar = sheets.map((s) => wb.addWorksheet(s.nama, BEKU));
  tulisContoh(wb.addWorksheet("Contoh Isian"), sheets);
  const rumus = buatPilihan(wb, sheets, refs);
  sheets.forEach((s, i) =>
    isiSheet(lembar[i], s.kolom.filter((k) => !k.info), [], { rumus, maks: s.id === "pk" ? MAKS_BARIS_IMPOR : MAKS_BARIS_ANAK }),
  );
  return wb;
}

/* ---------- export ---------- */

const serial = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
};

function nilaiSel(k, r, ctx) {
  const v = k.nilai ? k.nilai(r, ctx) : r[k.key];
  if (v === null || v === undefined || v === "") return "";
  if (k.tipe === "tgl") return serial(v) || String(v);
  if (k.tipe) return Number.isFinite(Number(v)) ? Number(v) : String(v);
  return String(v);
}

/** Baris data tiap sheet. data: { pk, related, agunan, asuransi, dokumen } dari database. */
export function susunBarisExport({ pk, related, agunan, asuransi, dokumen }) {
  const peta = new Map(pk.map((p, i) => [p.id, { p, i }]));
  // urutan mengikuti daftar PK
  const milik = (rows) =>
    rows
      .filter((r) => peta.has(r.pk_id))
      .map((r) => ({ ...r, _pk: peta.get(r.pk_id).p }))
      .sort((a, b) => peta.get(a.pk_id).i - peta.get(b.pk_id).i);
  const daftarAgunan = milik(agunan).map((a) => {
    const f = { ...flattenAgunan(a), _pk: a._pk, status_pengikatan: a.status_pengikatan, status_migrasi: a.status_migrasi };
    const nomor = f.jenis_agunan === "BPKB" ? f.nomor_bpkb : f.jenis_agunan === "LAINNYA" ? f.nomor_identitas : f.nomor_sertifikat;
    return { a, f, anak: { _pk: a._pk, _nomor: nomor } };
  });
  const dokPk = new Map();
  dokumen.forEach((d) => dokPk.set(d.pk_id, { ...dokPk.get(d.pk_id), [d.document_id]: d }));
  // premi dan biaya notaris ikut ditampilkan di Data PK
  const cariAsuransi = (id, uji) => asuransi.find((a) => a.pk_id === id && uji(a.jenis_asuransi));
  const biayaNotaris = (id) => {
    const isi = agunan.filter((a) => a.pk_id === id).map((a) => a.pengikatan?.biaya).filter((b) => b !== null && b !== undefined);
    return isi.length ? isi.reduce((n, b) => n + Number(b), 0) : null;
  };
  return {
    pk: pk.map((p) => ({
      ...p,
      _jiwa: cariAsuransi(p.id, (j) => JENIS_JIWA.includes(j)),
      _kebakaran: cariAsuransi(p.id, (j) => j === "KEBAKARAN"),
      _biayaNotaris: biayaNotaris(p.id),
    })),
    pihak: milik(related).map(withFallback),
    agunan: daftarAgunan.map((x) => x.f),
    pengikatan: daftarAgunan.filter((x) => x.a.pengikatan).map((x) => ({ ...x.a.pengikatan, ...x.anak })),
    asuransi: milik(asuransi),
    dokumen: pk.filter((p) => dokPk.has(p.id)).map((p) => ({ _pk: p, _dokumen: dokPk.get(p.id) })),
    migrasi: daftarAgunan.flatMap((x) => (x.a.migrasi || []).map((m) => ({ ...m, ...x.anak }))),
  };
}

export async function susunExport({ data, refs, unitNama }) {
  const ExcelJS = await excelJs();
  const wb = new ExcelJS.Workbook();
  const sheets = susunanSheet(refs);
  const baris = susunBarisExport(data);
  const lembar = sheets.map((s) => wb.addWorksheet(s.nama, BEKU));
  tulisPetunjuk(wb.addWorksheet("Petunjuk"), sheets, {
    judul: `Data PK ${unitNama || ""}`.trim(),
    pembuka: "File ini memakai susunan yang sama dengan template import. Kolom abu-abu terisi otomatis oleh aplikasi dan tidak dibaca saat import.",
  });
  const rumus = buatPilihan(wb, sheets, refs);
  sheets.forEach((s, i) => {
    const isi = baris[s.id].map((r) => s.kolom.map((k) => nilaiSel(k, r, { refs })));
    isiSheet(lembar[i], s.kolom, isi, { rumus, maks: isi.length + 200 });
  });
  return wb;
}

/* ---------- unduh dan baca ---------- */

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const stempel = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear()}`;
};

async function unduh(wb, nama) {
  const { saveAs } = await import("file-saver");
  saveAs(new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_TYPE }), nama);
}

export async function unduhTemplatePk(refs) {
  await unduh(await susunTemplate(refs), "Template-Import-PK.xlsx");
}

export async function eksporPkExcel({ data, refs, unitNama }) {
  const nama = String(unitNama || "PK").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, "-");
  await unduh(await susunExport({ data, refs, unitNama }), `Data-PK-${nama}-${stempel()}.xlsx`);
}

/** Isi file per sheet: { pk: [[...]], pihak: [[...]], ... }. Angka tetap angka, tanggal berupa serial. */
export async function bacaBuku(isiFile, refs) {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(isiFile, { type: "array" });
  const buku = {};
  susunanSheet(refs).forEach((s) => {
    const nama = wb.SheetNames.find((n) => kunciKolom(n) === kunciKolom(s.nama));
    if (nama) buku[s.id] = nama;
  });
  // file lama dengan satu sheet bernama lain
  if (!Object.keys(buku).length) buku.pk = wb.SheetNames[0];
  Object.entries(buku).forEach(([id, nama]) => {
    const ws = wb.Sheets[nama];
    // selalu mulai dari A1 supaya nomor baris di pesan sama dengan di Excel
    const akhir = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).e : { r: 0, c: 0 };
    buku[id] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", range: { s: { r: 0, c: 0 }, e: akhir }, blankrows: true });
  });
  return buku;
}
