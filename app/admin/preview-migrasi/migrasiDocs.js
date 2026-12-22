// Pembuat dokumen Preview Data Migrasi:
// 1. Lampiran BAST Dokumen Kredit (pdf, portrait)
// 2. Database Migrasi (xlsx: Cover, template database, Data Mentah)
// 3. Cover per debitur (pdf, landscape)
// 4. BAST migrasi ke CO Bungo (docx)
// 5. Data pembantu (xlsx) dari baris yang diceklis

const TEMPLATE = {
  lampiran: "/templates/migrasi/lampiran-bast.xlsx",
  database: "/templates/migrasi/database-migrasi.xlsx",
  bast: "/templates/migrasi/bast-migrasi.docx",
};

export const NOMOR_PREFIX = "NRF.R02.JBI.JKK";

export const POSISI_LABEL = {
  CABANG: "Di cabang",
  NOTARIS: "Notaris",
  CO: "CO",
  LAINNYA: "Lainnya",
};

export const STATUS_AGUNAN = {
  SIAP_MIGRASI: { label: "Siap migrasi", tone: "bg-emerald-100 text-emerald-800" },
  PERLU_ORDER: { label: "Perlu order", tone: "bg-red-100 text-red-700" },
  DALAM_PROSES_ORDER: { label: "Dalam proses order", tone: "bg-amber-100 text-amber-800" },
  PROSES_PENGIKATAN: { label: "Proses pengikatan", tone: "bg-amber-100 text-amber-800" },
  BELUM_DI_CABANG: { label: "Belum di cabang", tone: "bg-zinc-200 text-zinc-700" },
  SUDAH_DI_CO: { label: "Sudah di CO", tone: "bg-sky-100 text-sky-800" },
};

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/* ---------------- format ---------------- */

function partsOf(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

export function ddmmyyyy(iso) {
  const p = partsOf(iso);
  return p ? `${String(p.d).padStart(2, "0")}/${String(p.m).padStart(2, "0")}/${p.y}` : "-";
}

function excelDate(iso) {
  const p = partsOf(iso);
  return p ? new Date(Date.UTC(p.y, p.m - 1, p.d)) : "-";
}

export function hariTanggal(iso) {
  const p = partsOf(iso);
  if (!p) return "";
  const d = new Date(Date.UTC(p.y, p.m - 1, p.d));
  return `${HARI[d.getUTCDay()]}, tanggal ${p.d} ${BULAN[p.m - 1]} ${p.y}`;
}

const SATUAN = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
export function terbilang(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n < 12) return SATUAN[n] || "Nol";
  if (n < 20) return `${terbilang(n - 10)} Belas`;
  if (n < 100) return `${terbilang(Math.floor(n / 10))} Puluh${n % 10 ? ` ${terbilang(n % 10)}` : ""}`;
  if (n < 200) return `Seratus${n % 100 ? ` ${terbilang(n % 100)}` : ""}`;
  if (n < 1000) return `${terbilang(Math.floor(n / 100))} Ratus${n % 100 ? ` ${terbilang(n % 100)}` : ""}`;
  if (n < 2000) return `Seribu${n % 1000 ? ` ${terbilang(n % 1000)}` : ""}`;
  return `${terbilang(Math.floor(n / 1000))} Ribu${n % 1000 ? ` ${terbilang(n % 1000)}` : ""}`;
}

export function titleName(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/(^|[\s.'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .trim();
}

// "Jambi Kuamang Kuning 2" -> "Kuamang Kuning unit 2"
export function unitLabel(unit) {
  const nama = String(unit?.nama_unit || "").replace(/^jambi\s+/i, "").trim();
  const m = /^(.*?)\s*(\d+)$/.exec(nama);
  return m ? `${m[1]} unit ${m[2]}` : nama || unit?.kode_unit || "";
}

function angkaAtauTeks(v) {
  const s = String(v ?? "").trim();
  if (!s) return "-";
  return /^[1-9]\d{0,14}$/.test(s) ? Number(s) : s;
}

function fileSafe(text) {
  return String(text || "").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim();
}

/* ---------------- model dokumen ---------------- */

// buang awalan yang sudah ada agar tidak dobel ("APHT APHT", "CN NO CN NO")
function tanpaAwalan(text, kata) {
  return String(text || "")
    .trim()
    .replace(new RegExp(`^(${kata})\\b[\\s.:]*(no\\b[\\s.:]*)?`, "i"), "")
    .trim();
}

// Pengikatan:
// - APHT yang sudah selesai (nomor APHT ada) -> "APHT 0045/2026"
// - APHT belum selesai atau SKMHT -> "CN NO <covernote>", kosong bila covernote belum ada
// - tidak ada pengikatan -> "-"
// beberapa APHT -> "APHT 1041/2026, APHT 1045/2026"
export function daftarApht(text) {
  const potong = String(text || "")
    .split(/\s*(?:[,;&\n]|\s\/\s|\bdan\b)\s*|(?=\bAPHT\b)/i)
    .map((p) => tanpaAwalan(p, "apht"))
    .flatMap((p) => {
      const m = p.match(/\S+\/\d{4}\b/g);
      return m && m.length > 1 ? m : [p];
    })
    .map((p) => p.trim())
    .filter(Boolean);
  return [...new Set(potong)];
}

export function dokumenPengikatan(row) {
  const jenis = String(row.jenis_pengikatan || "").toUpperCase();
  if (!jenis) return "-";
  const apht = daftarApht(row.nomor_apht);
  if (jenis.includes("APHT") && apht.length) return apht.map((n) => `APHT ${n}`).join(", ");
  const cn = tanpaAwalan(row.nomor_covernote, "cn|covernote|cover note");
  return cn ? `CN NO ${cn}` : "";
}

// agunan hanya dibawa bila posisinya di cabang dan statusnya siap migrasi
function agunanSiap(row, peran) {
  return (Array.isArray(row.agunan_detail) ? row.agunan_detail : [])
    .filter((a) => a.peran === peran && a.status === "SIAP_MIGRASI" && (a.posisi || "CABANG") === "CABANG")
    .map((a) => String(a.teks || "").trim())
    .filter(Boolean);
}

export function nomorSurat(opts) {
  if (opts.nomorManual && String(opts.nomorManualText || "").trim()) {
    const full = String(opts.nomorManualText).trim().replace(/^no\.?\s*/i, "");
    return { lampiran: full, docPrefix: `No. ${full}`, docNomor: "", docTahun: "", tampil: full };
  }
  const urut = String(opts.nomorUrut || "").trim();
  const tahun = String(opts.tahun || "").trim();
  return {
    lampiran: `${NOMOR_PREFIX}/${urut || "            "}/${tahun}`,
    // nomor kosong: sisakan spasi untuk ditulis tangan; nomor ada: tanpa spasi sebelum garis miring
    docPrefix: urut ? `No. ${NOMOR_PREFIX}/` : `No. ${NOMOR_PREFIX} /`,
    docNomor: urut,
    docTahun: `/${tahun}`,
    tampil: `${NOMOR_PREFIX}/${urut || "...."}/${tahun}`,
  };
}

export function buildModel(rows, opts, unit) {
  const items = rows.map((r, i) => {
    const utama = agunanSiap(r, "UTAMA");
    const moral = agunanSiap(r, "MORAL");
    // Cover baris 5: dari kolom U dan X (hanya agunan di cabang dan siap migrasi), diberi keterangan
    const agunanCover =
      utama.length && moral.length
        ? [...utama.map((t) => `${t} (Utama)`), ...moral.map((t) => `${t} (Moral)`)].join(", ")
        : utama.length
          ? utama.join(", ")
          : moral.length
            ? moral.map((t) => `${t} (Moral)`).join(", ")
            : "-";
    const moralSemua =
      (Array.isArray(r.agunan_detail) ? r.agunan_detail : [])
        .filter((a) => a.peran === "MORAL")
        .map((a) => String(a.teks || "").trim())
        .filter(Boolean)
        .join(", ") || "-";
    return {
      no: i + 1,
      id: r.id,
      nama: String(r.nama_debitur || "").trim().toUpperCase(),
      rekening: String(r.rekening_kredit || "").trim(),
      cif: String(r.cif || "").trim(),
      nomorAplikasi: String(r.nomor_aplikasi || "").trim() || "-",
      tglAplikasi: r.tanggal_aplikasi,
      nomorPk: String(r.nomor_pk || "").trim() || "-",
      tglPk: r.tanggal_pk,
      utama: utama.join(", ") || "-",
      moral: moral.join(", ") || "-",
      // Lampiran BAST mengikuti aturan yang sama dengan Cover (kolom U dan X, hanya yang siap migrasi)
      agunanLampiran: agunanCover,
      agunanCover,
      moralSemua,
      pengikatan: dokumenPengikatan(r),
    };
  });
  return {
    items,
    unit,
    unitLabel: unitLabel(unit),
    kodeUnit: unit?.kode_unit || "",
    nomor: nomorSurat(opts),
    tanggal: opts.tanggal,
    hariTanggal: hariTanggal(opts.tanggal),
    pihak1: { nama: opts.p1Nama, nip: opts.p1Nip, jabatan: opts.p1Jabatan },
    pihak2: { nama: opts.p2Nama, nip: opts.p2Nip, jabatan: opts.p2Jabatan },
    co: { nama: opts.coNama, jabatan: opts.coJabatan },
  };
}

// baris "template database" (kolom A sampai AA)
export function databaseRow(it) {
  const adaMoral = it.moral !== "-";
  return [
    it.no, it.nama, angkaAtauTeks(it.rekening), angkaAtauTeks(it.cif), it.nomorAplikasi,
    "-", "Asli", "Ada", "NAK", "-", "Asli", "Ada", "SPPK",
    excelDate(it.tglAplikasi), "Asli", "Ada", it.nomorPk, excelDate(it.tglPk), "Asli", "Ada",
    it.utama, "Asli", "Ada", it.moral, adaMoral ? "Asli" : "-", adaMoral ? "Ada" : "-", it.pengikatan,
  ];
}

export function jabatanSingkat(jabatan) {
  return String(jabatan || "").split(/\s[–-]\s/)[0].trim() || jabatan || "";
}

/* ---------------- unduh ---------------- */

async function ambilTemplate(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Template ${url} tidak ditemukan.`);
  return res.arrayBuffer();
}

async function excelJs() {
  // Paket siap pakai untuk browser. Impor "exceljs" biasa menarik paket Node (rimraf)
  // dan membuat Turbopack gagal membuat junction di drive D:.
  const mod = await import("exceljs/dist/exceljs.min.js");
  return mod.default || mod;
}

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function lines(text, perLine) {
  return Math.max(1, Math.ceil(String(text || "").length / perLine));
}

/* ---------- 1. Lampiran BAST ---------- */

export async function buatLampiran(model) {
  const ExcelJS = await excelJs();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await ambilTemplate(TEMPLATE.lampiran));
  const ws = wb.worksheets[0];

  ws.getCell("A3").value = `Lampiran BAST Dokumen Kredit No. ${model.nomor.lampiran}`;

  // template: data baris 7-17, tanda tangan mulai baris 19
  ws.spliceRows(8, 10);
  const n = Math.max(1, model.items.length);
  if (n > 1) ws.duplicateRow(7, n - 1, true);

  model.items.forEach((it, i) => {
    const r = ws.getRow(7 + i);
    r.getCell(1).value = it.no;
    r.getCell(2).value = it.nama;
    r.getCell(3).value = angkaAtauTeks(it.rekening);
    r.getCell(4).value = it.agunanLampiran;
    r.getCell(5).value = it.pengikatan;
    r.getCell(6).value = null;
    r.getCell(7).value = 1;
    for (const c of [2, 4, 5]) {
      r.getCell(c).alignment = { ...(r.getCell(c).alignment || {}), wrapText: true, vertical: "middle", horizontal: "left" };
    }
    for (const c of [1, 3, 6, 7]) {
      r.getCell(c).alignment = { ...(r.getCell(c).alignment || {}), vertical: "middle" };
    }
    r.height = 15 * Math.max(lines(it.agunanLampiran, 42), lines(it.pengikatan, 40), lines(it.nama, 26));
  });
  if (!model.items.length) {
    const r = ws.getRow(7);
    for (let c = 1; c <= 7; c += 1) r.getCell(c).value = null;
  }

  let sig = 0;
  ws.eachRow((row, num) => {
    if (!sig && String(row.getCell(2).value || "").trim() === "Yang Menyerahkan") sig = num;
  });
  if (sig) {
    ws.getCell(`B${sig + 4}`).value = model.pihak1.nama;
    ws.getCell(`B${sig + 5}`).value = model.pihak1.jabatan;
    ws.getCell(`D${sig + 4}`).value = model.pihak2.nama;
    ws.getCell(`D${sig + 5}`).value = jabatanSingkat(model.pihak2.jabatan);
    ws.pageSetup.printArea = `A2:G${sig + 6}`;
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}

/** Lampiran BAST dalam PDF A4 tegak (portrait). */
export async function buatLampiranPdf(model) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableMod.default || autoTableMod.autoTable;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const kiri = 15;
  const lebar = 180;

  const judul = `Lampiran BAST Dokumen Kredit No. ${model.nomor.lampiran}`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(judul, kiri, 18);
  doc.setLineWidth(0.3);
  doc.line(kiri, 19.2, kiri + Math.max(doc.getTextWidth(judul) + 20, 120), 19.2);

  const kepala = { fillColor: [212, 212, 216], textColor: 0, fontStyle: "bold", halign: "center", valign: "middle", fontSize: 7.5, overflow: "visible" };
  autoTable(doc, {
    startY: 25,
    margin: { left: kiri, right: kiri, top: 15, bottom: 15 },
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, textColor: 0, lineColor: 0, lineWidth: 0.2, cellPadding: 1.2, valign: "middle", overflow: "linebreak" },
    headStyles: kepala,
    head: [
      [
        { content: "NO", rowSpan: 2 },
        { content: "NAMA DEBITUR", rowSpan: 2 },
        { content: "NO. REKENING", rowSpan: 2 },
        { content: "AGUNAN", colSpan: 2 },
        { content: "BACKLOG", rowSpan: 2 },
        { content: "CURRENT", rowSpan: 2 },
      ],
      ["UTAMA", "PENGIKATAN"],
    ],
    body: model.items.map((it) => [it.no, it.nama || "", String(it.rekening || ""), it.agunanLampiran || "", it.pengikatan || "", "", 1]),
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 30 },
      2: { cellWidth: 25, halign: "center" },
      3: { cellWidth: 48 },
      4: { cellWidth: 36 },
      5: { cellWidth: 16.5, halign: "center" },
      6: { cellWidth: 16.5, halign: "center" },
    },
    tableWidth: lebar,
    showHead: "everyPage",
  });

  // tanda tangan: pindah halaman bila tidak cukup
  let y = (doc.lastAutoTable?.finalY || 30) + 10;
  if (y + 40 > 297 - 15) {
    doc.addPage("a4", "portrait");
    y = 25;
  }
  const blok = (x, peran, pihak, nama, jabatan) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(peran, x, y);
    doc.text(pihak, x, y + 5);
    doc.setFont("helvetica", "bold");
    const n = nama || "";
    doc.text(n, x, y + 27);
    if (n) doc.line(x, y + 27.8, x + doc.getTextWidth(n), y + 27.8);
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(jabatan || "", 75), x, y + 32.5);
  };
  blok(kiri + 8, "Yang Menyerahkan", "Pihak I", model.pihak1.nama, model.pihak1.jabatan);
  blok(kiri + 112, "Yang Menerima", "Pihak II", model.pihak2.nama, jabatanSingkat(model.pihak2.jabatan));
  return doc.output("blob");
}

/* ---------- 2. Database Migrasi ---------- */

function setValueKeepFormula(cell) {
  const v = cell.value;
  if (v && typeof v === "object" && v.formula) cell.value = { formula: v.formula };
}

export async function buatDatabase(model) {
  const ExcelJS = await excelJs();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await ambilTemplate(TEMPLATE.database));
  const cover = wb.getWorksheet("Cover");
  const db = wb.getWorksheet("template database");
  const mentah = wb.getWorksheet("Data Mentah");

  // sheet 2: kosongkan contoh lalu isi mulai baris 2
  const gaya = [];
  for (let c = 1; c <= 38; c += 1) gaya[c] = { ...db.getRow(2).getCell(c).style };
  const last = Math.max(db.rowCount, 2);
  for (let r = 2; r <= last; r += 1) {
    const row = db.getRow(r);
    for (let c = 1; c <= 38; c += 1) row.getCell(c).value = null;
  }
  model.items.forEach((it, i) => {
    const row = db.getRow(2 + i);
    databaseRow(it).forEach((v, idx) => {
      const cell = row.getCell(idx + 1);
      cell.style = { ...gaya[idx + 1] };
      cell.value = v;
      if (v instanceof Date) cell.numFmt = "dd/mm/yyyy";
    });
  });

  // sheet 3: data pertama sebagai isi Cover
  const r1 = mentah.getRow(1);
  for (let c = 1; c <= 38; c += 1) r1.getCell(c).value = null;
  if (model.items[0]) {
    databaseRow(model.items[0]).forEach((v, idx) => {
      const cell = r1.getCell(idx + 1);
      cell.value = v;
      if (v instanceof Date) cell.numFmt = "dd/mm/yyyy";
    });
  }

  // sheet 1: Cover menyesuaikan unit aktif
  cover.getCell("B3").value = ` ${model.unitLabel}`;
  cover.getCell("A19").value = model.pihak1.jabatan;
  cover.getCell("A21").value = model.unitLabel;
  cover.getCell("E21").value = model.unitLabel;
  cover.getCell("A25").value = model.pihak1.nama;
  cover.getCell("E25").value = model.pihak1.nama;
  cover.getCell("A26").value = model.pihak1.jabatan;
  cover.getCell("E26").value = model.pihak1.jabatan;
  cover.getCell("D25").value = model.co.nama;
  cover.getCell("D26").value = model.co.jabatan;
  cover.getCell("E9").numFmt = "dd/mm/yyyy";
  // baris 5 menggabungkan kolom U (utama) dan X (moral) dari Data Mentah; baris 6 cukup "-"
  cover.getCell("C13").value = {
    formula:
      'IF(AND(\'Data Mentah\'!U1<>"-",\'Data Mentah\'!X1<>"-"),\'Data Mentah\'!U1&" (Utama), "&\'Data Mentah\'!X1&" (Moral)",IF(\'Data Mentah\'!X1<>"-",\'Data Mentah\'!X1&" (Moral)",\'Data Mentah\'!U1))',
  };
  cover.getCell("C14").value = "-";
  cover.eachRow((row) => row.eachCell((cell) => setValueKeepFormula(cell)));

  wb.calcProperties = { ...(wb.calcProperties || {}), fullCalcOnLoad: true };
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}

/* ---------- 3. Cover PDF ---------- */

// isi Cover persis seperti rumus di sheet Cover (diambil dari baris Data Mentah)
export function coverRows(it) {
  return [
    ["Aplikasi Nasabah", it.nama, ddmmyyyy(it.tglAplikasi)],
    ["Form Hasil Micro Business Scoring System (MBSS)", "-", "Asli"],
    ["Nota Analisa Kredit Micro & Keputusan Kredit", "-", "Ada"],
    ["Perjanjian Kredit (PK)", it.nomorPk, "Asli"],
    ["Bukti / Surat Kepemilikan Agunan seperti SHM, SHGB, BPKB", it.agunanCover, ""],
    // agunan moral sudah ikut di baris 5
    ["Obligo Jaminan", "-", ""],
    ["Surat Pengikatan Agunan (SKMHT, Fiducia, APHT)", it.pengikatan, ""],
    ["Polis Asuransi Jiwa", "-", ""],
    ["Polis Asuransi Kerugian", "-", ""],
    ["", "", ""],
  ];
}

// lebar kolom A..L di sheet Cover (satuan karakter Excel)
export const COVER_COLS = [19.57, 39.14, 5.43, 30.43, 31.43, 19, 9.14, 2.43, 6, 11, 13, 22.43];
// tinggi baris 3..28 (poin)
export const COVER_ROWS = {
  3: 25.5, 4: 33.75, 5: 14.25, 6: 4.5, 7: 24, 8: 33, 9: 37.5, 10: 30, 11: 36, 12: 29.25, 13: 66, 14: 66.75,
  15: 39.75, 16: 16.5, 17: 16.5, 18: 17.25, 19: 21, 20: 24, 21: 31.5, 22: 12, 23: 11.25, 24: 3.75, 25: 19.5, 26: 15,
  27: 11.25, 28: 2.25,
};

function drawCover(doc, it, model) {
  const PAGE_W = 297;
  const M = 10;
  const charPt = 5.25;
  const totalPt = COVER_COLS.reduce((a, b) => a + b, 0) * charPt;
  const k = (PAGE_W - 2 * M) / totalPt; // mm per poin
  const fs = (pt) => pt * k * 2.835; // ukuran huruf pdf (pt) sebanding skala
  const colX = [M];
  COVER_COLS.forEach((w) => colX.push(colX[colX.length - 1] + w * charPt * k));
  const rowY = {};
  let y = M;
  for (let r = 3; r <= 28; r += 1) {
    rowY[r] = y;
    y += COVER_ROWS[r] * k;
  }
  rowY[29] = y;
  const X = (c) => colX[c]; // c: 0=A ... 12=akhir L
  const box = (c1, r1, c2, r2) => [X(c1), rowY[r1], X(c2 + 1) - X(c1), rowY[r2 + 1] - rowY[r1]];

  const text = (str, c1, r1, c2, r2, o = {}) => {
    const [bx, by, bw, bh] = box(c1, r1, c2, r2);
    doc.setFont(o.font || "helvetica", o.bold ? "bold" : "normal");
    doc.setFontSize(fs(o.size || 12));
    const pad = 1.2;
    const parts = doc.splitTextToSize(String(str ?? ""), bw - 2 * pad);
    const lh = fs(o.size || 12) * 0.3528 * 1.15;
    const blockH = parts.length * lh;
    let ty;
    if (o.valign === "top") ty = by + pad + lh * 0.8;
    else ty = by + (bh - blockH) / 2 + lh * 0.8;
    const align = o.align || "left";
    const tx = align === "center" ? bx + bw / 2 : align === "right" ? bx + bw - pad : bx + pad;
    parts.forEach((p, i) => {
      doc.text(p, tx, ty + i * lh, { align });
      if (o.underline) {
        const w = doc.getTextWidth(p);
        const sx = align === "center" ? tx - w / 2 : align === "right" ? tx - w : tx;
        doc.setLineWidth(0.2);
        doc.line(sx, ty + i * lh + 0.6, sx + w, ty + i * lh + 0.6);
      }
    });
  };
  const rect = (c1, r1, c2, r2, lw = 0.2) => {
    const [bx, by, bw, bh] = box(c1, r1, c2, r2);
    doc.setLineWidth(lw);
    doc.rect(bx, by, bw, bh);
  };

  doc.setDrawColor(0);
  doc.setTextColor(0);

  // kepala
  text("Cabang", 0, 3, 0, 3, { bold: true });
  text(":", 0, 3, 0, 3, { bold: true, align: "right" });
  text(model.unitLabel, 1, 3, 1, 3, { bold: true, size: 14, font: "times", align: "center" });
  text("Nama Debitur :", 0, 4, 0, 4, { bold: true });
  rect(1, 4, 1, 4, 0.5);
  text(it.nama, 1, 4, 1, 4, { bold: true, font: "times" });
  rect(3, 4, 3, 4, 0.5);
  text(it.rekening || "-", 3, 4, 3, 4, { bold: true, font: "times" });
  text("Nomor Folder", 0, 5, 0, 5, { bold: true });

  // tabel dokumen
  const grid = [
    [0, 7, 0, 8], [1, 7, 4, 7], [5, 7, 5, 8], [6, 7, 8, 8], [9, 7, 10, 7], [11, 7, 11, 8],
    [1, 8, 1, 8], [2, 8, 3, 8], [4, 8, 4, 8], [9, 8, 9, 8], [10, 8, 10, 8],
  ];
  grid.forEach((g) => rect(...g));
  text("No", 0, 7, 0, 8, { bold: true, align: "center" });
  text("Dokumen", 1, 7, 4, 7, { bold: true, align: "center" });
  text("Asli = A Copy = C\nSalinan = S", 5, 7, 5, 8, { bold: true, align: "center", size: 10 });
  text("Status\n(Ada/dipinjam)", 6, 7, 8, 8, { bold: true, align: "center", size: 11 });
  text("Paraf", 9, 7, 10, 7, { bold: true, align: "center" });
  text("Paraf RCO", 11, 7, 11, 8, { bold: true, align: "center" });
  text("Jenis", 1, 8, 1, 8, { bold: true, align: "center" });
  text("Nomor atau Atas Nama", 2, 8, 3, 8, { bold: true, align: "center" });
  text("Tanggal", 4, 8, 4, 8, { bold: true, align: "center" });
  text("MKA", 9, 8, 9, 8, { bold: true, align: "center" });
  text("MMM/KCM", 10, 8, 10, 8, { bold: true, align: "center", size: 10 });

  coverRows(it).forEach(([jenis, nomor, tgl], i) => {
    const r = 9 + i;
    [[0, 0], [1, 1], [2, 3], [4, 4], [5, 5], [6, 8], [9, 9], [10, 10], [11, 11]].forEach(([a, b]) => rect(a, r, b, r));
    text(String(i + 1), 0, r, 0, r, { bold: true, align: "center" });
    text(jenis, 1, r, 1, r, { size: 11 });
    const tengah = i >= 7;
    text(nomor, 2, r, 3, r, { bold: !tengah, align: tengah ? "center" : "left", size: 11 });
    text(tgl, 4, r, 4, r, { align: "center" });
    if (i < 9) {
      text("A", 5, r, 5, r, { align: "center" });
      text("ADA", 6, r, 8, r, { align: "center" });
    }
  });

  // tanda tangan
  rect(0, 19, 11, 19);
  text(model.pihak1.jabatan, 0, 19, 3, 19, { bold: true });
  text("Tanggal Pengambilan I : (diisi pada saat peminjaman/pelunasan)", 4, 19, 11, 19, { bold: true });
  rect(0, 20, 2, 27);
  rect(3, 20, 3, 27);
  rect(4, 20, 7, 27);
  rect(8, 20, 11, 27);
  [[0, 2], [4, 7]].forEach(([a, b]) => {
    text("Bisnis Unit Pengelola Nasabah", a, 20, b, 20, { align: "center", valign: "top" });
    text(model.unitLabel, a, 21, b, 21, { align: "center", valign: "top" });
  });
  [[3, 3], [8, 11]].forEach(([a, b]) => {
    text("Credit Operation Floor", a, 20, b, 20, { align: "center", valign: "top" });
    text("Community Muara Bungo", a, 21, b, 21, { align: "center", valign: "top" });
  });
  text(model.pihak1.nama, 0, 25, 2, 25, { bold: true, underline: true, align: "center", valign: "top" });
  text(model.pihak1.jabatan, 0, 26, 2, 26, { bold: true, align: "center", valign: "top" });
  text(model.co.nama, 3, 25, 3, 25, { bold: true, underline: true, align: "center", valign: "top" });
  text(model.co.jabatan, 3, 26, 3, 26, { bold: true, align: "center", valign: "top" });
  text(model.pihak1.nama, 4, 25, 7, 25, { bold: true, underline: true, align: "center", valign: "top" });
  text(model.pihak1.jabatan, 4, 26, 7, 26, { align: "center", valign: "top" });
  const [lx, ly, lw] = box(0, 28, 11, 28);
  doc.setLineWidth(0.2);
  doc.line(lx, ly + 0.6, lx + lw, ly + 0.6);
}

export async function buatCoverPdf(model) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const list = model.items.length ? model.items : [];
  list.forEach((it, i) => {
    if (i > 0) doc.addPage("a4", "landscape");
    drawCover(doc, it, model);
  });
  return doc.output("blob");
}

/* ---------- 4. BAST Word ---------- */

function xmlEscape(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function bastFields(model) {
  const n = model.items.length;
  return {
    NOMOR_PREFIX: model.nomor.docPrefix,
    NOMOR: model.nomor.docNomor,
    TAHUN_SUFFIX: model.nomor.docTahun,
    HARI_TANGGAL: model.hariTanggal,
    P1_NAMA: model.pihak1.nama,
    P1_NIP: model.pihak1.nip,
    P1_JABATAN: `${model.pihak1.jabatan} – Branch ${model.unitLabel}`,
    P2_NAMA: model.pihak2.nama,
    P2_JABATAN: model.pihak2.jabatan,
    JUMLAH: `${n} (${terbilang(n)})`,
  };
}

export async function buatBastDocx(model) {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await ambilTemplate(TEMPLATE.bast));
  let xml = await zip.file("word/document.xml").async("string");
  const f = bastFields(model);
  xml = xml.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, key) => (key in f ? xmlEscape(f[key]) : m));
  zip.file("word/document.xml", xml);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/* ---------- 5. Data pembantu ---------- */

const PEMBANTU = [
  ["Sumber", (r) => (r.sumber === "MANUAL" ? "Manual" : "Database PK")],
  ["Nama MKS", (r) => r.nama_mks],
  ["Nama debitur", (r) => r.nama_debitur],
  ["No. rekening pinjaman", (r) => r.rekening_kredit],
  ["CIF", (r) => r.cif],
  ["Tgl aplikasi", (r) => ddmmyyyy(r.tanggal_aplikasi)],
  ["Tgl PK", (r) => ddmmyyyy(r.tanggal_pk)],
  ["Nomor PK", (r) => r.nomor_pk],
  ["Nomor aplikasi", (r) => r.nomor_aplikasi],
  ["Jenis kredit", (r) => r.jenis_kredit],
  ["Limit", (r) => (r.limit_kredit === null || r.limit_kredit === undefined ? null : Number(r.limit_kredit))],
  ["Tenor (bulan)", (r) => r.tenor],
  ["Jenis penggunaan", (r) => r.jenis_penggunaan],
  ["Asuradur penjaminan", (r) => (r.jenis_kredit === "KUR" ? r.asuradur_penjaminan : "-")],
  ["No. polis penjaminan", (r) => (r.jenis_kredit === "KUR" ? r.nomor_polis_penjaminan : "-")],
  ["Agunan utama", (r) => r.agunan_utama],
  ["Agunan moral", (r) => r.agunan_moral],
  ["Rincian agunan (tgl terbit · posisi · status)", (r) => agunanRingkas(r.agunan_detail)],
  ["Pengikatan", (r) => r.jenis_pengikatan],
  ["Notaris", (r) => r.notaris],
  ["No. CN / cover note", (r) => r.nomor_covernote],
  ["Nomor APHT", (r) => r.nomor_apht],
];

export function agunanRingkas(detail) {
  return (Array.isArray(detail) ? detail : [])
    .map((a) => {
      const posisi = a.posisi === "LAINNYA" ? a.posisi_keterangan || "Lainnya" : POSISI_LABEL[a.posisi] || a.posisi || "-";
      const status = STATUS_AGUNAN[a.status]?.label || a.status || "-";
      const apht = a.nomor_apht ? ` · APHT ${a.nomor_apht}` : "";
      return `${a.peran === "MORAL" ? "Moral" : "Utama"}: ${a.teks || "-"} (terbit ${ddmmyyyy(a.tanggal_terbit)} · ${posisi} · ${status}${apht})`;
    })
    .join("\n");
}

export async function buatPembantu(rows, model) {
  const ExcelJS = await excelJs();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Data Preview Migrasi");
  ws.addRow(["No", ...PEMBANTU.map((p) => p[0])]);
  rows.forEach((r, i) => ws.addRow([i + 1, ...PEMBANTU.map((p) => p[1](r) ?? "-")]));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
  ws.columns.forEach((col, i) => {
    col.width = i === 0 ? 5 : i === 18 ? 60 : 20;
    col.alignment = { vertical: "top", wrapText: true };
  });
  ws.getColumn(12).numFmt = "#,##0";
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: "A1", to: { row: 1, column: PEMBANTU.length + 1 } };
  const info = wb.addWorksheet("Info");
  info.addRows([
    ["Unit", model.unitLabel],
    ["Nomor BAST", model.nomor.tampil],
    ["Tanggal", model.hariTanggal],
    ["Jumlah debitur", rows.length],
  ]);
  info.getColumn(1).width = 18;
  info.getColumn(2).width = 40;
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: XLSX_TYPE });
}

/* ---------- nama file & zip ---------- */

export function namaFile(model) {
  const kode = model.kodeUnit || "Unit";
  const nomor = fileSafe(model.nomor.docNomor || "");
  const akhir = nomor ? ` ${nomor}` : "";
  return {
    lampiran: `Lampiran BAST Dokumen Kredit ${kode}${akhir}.pdf`,
    database: `Database Migrasi ${kode}${akhir}.xlsx`,
    cover: `Cover Dokumen Migrasi ${kode}${akhir}.pdf`,
    bast: `BAST Migrasi ke CO Bungo ${kode}${akhir}.docx`,
    pembantu: `Data Pembantu Preview Migrasi ${kode}${akhir}.xlsx`,
    zip: `Dokumen Migrasi ${kode}${akhir}.zip`,
  };
}

export async function simpanBlob(blob, nama) {
  const { saveAs } = await import("file-saver");
  saveAs(blob, nama);
}

export async function buatZip(files) {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  files.forEach(({ nama, blob }) => zip.file(nama, blob));
  return zip.generateAsync({ type: "blob" });
}
