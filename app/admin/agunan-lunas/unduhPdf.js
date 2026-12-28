/*
 * PDF Agunan Lunas yang langsung terunduh (tanpa jendela cetak).
 * Dipakai untuk "Unduh PDF" per bundel dan laporan Stock Opname.
 */

async function siapkanPdf() {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableMod.default || autoTableMod.autoTable;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  doc.setFont("helvetica", "normal");
  return { doc, autoTable };
}

const teks = (v) => {
  const t = String(v ?? "").trim();
  return t || "-";
};

const GAYA_TABEL = {
  theme: "grid",
  styles: {
    font: "helvetica",
    fontSize: 8.5,
    cellPadding: 1.6,
    lineColor: [51, 51, 51],
    lineWidth: 0.2,
    textColor: [17, 17, 17],
    valign: "top",
    overflow: "linebreak",
  },
  headStyles: { fillColor: [241, 245, 249], textColor: [17, 17, 17], fontStyle: "bold", halign: "center" },
  showHead: "everyPage",
  rowPageBreak: "avoid",
};

/** Daftar agunan satu bundel (lunas atau aktif). */
export async function unduhPdfBundel({ rows, bundel, unitLabel, unitCode, tanggalCetak, jaminanTeks, namaFile, judul = "DAFTAR AGUNAN LUNAS" }) {
  const { doc, autoTable } = await siapkanPdf();
  const kiri = 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`${judul} — BUNDEL ${bundel}`, kiri, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`Unit: ${unitLabel} (${unitCode})`, kiri, 24);
  doc.text(`Tanggal Cetak: ${tanggalCetak}`, kiri, 29);
  doc.setLineWidth(0.5);
  doc.line(kiri, 32, 210 - kiri, 32);

  autoTable(doc, {
    ...GAYA_TABEL,
    startY: 35,
    margin: { left: kiri, right: kiri, top: 14, bottom: 14 },
    head: [["NO", "NAMA", "NO. REKENING PINJAMAN", "JAMINAN UTAMA / MORAL OBLIGASI", "NAMA MKS"]],
    body: rows.map((item, i) => [
      i + 1,
      teks(item.nama_debitur),
      teks(item.nomor_rekening_pinjaman),
      teks(jaminanTeks(item)),
      teks(item.nama_mks),
    ]),
    columnStyles: {
      0: { cellWidth: 11, halign: "center" },
      1: { cellWidth: 40 },
      2: { cellWidth: 33, halign: "center" },
      3: { cellWidth: "auto" },
      4: { cellWidth: 30 },
    },
  });
  doc.setFontSize(8.5);
  doc.setTextColor(68, 68, 68);
  doc.text(`Total data Bundel ${bundel}: ${rows.length}`, kiri, doc.lastAutoTable.finalY + 6);
  doc.save(namaFile);
}

const isiDokumen = (item) =>
  teks(
    [item.jaminan_utama, item.moral_obligasi]
      .map((v) => String(v || "").trim())
      .filter(Boolean)
      .join(" / "),
  );

/**
 * Laporan Stock Opname Agunan Kredit Mikro: satu laporan untuk dua bagian,
 * Agunan di Cabang (agunan aktif) dan Agunan Lunas.
 */
export async function unduhPdfOpname({ cabang = [], lunas = [], unitLabel, tanggalTeks, pemeriksa, jabatan, judulPetugas, petugas, jabatanPetugas, namaFile }) {
  const { doc, autoTable } = await siapkanPdf();
  const kiri = 12;
  const tengah = 105;
  const baris = [
    ["LAPORAN STOCK OPNAME AGUNAN KREDIT MIKRO", 14, "bold"],
    ["UNIT MIKRO", 11, "bold"],
    [unitLabel, 10, "normal"],
    ["AREA JAMBI", 10, "normal"],
    [tanggalTeks, 10, "normal"],
  ];
  let y = 18;
  baris.forEach(([t, ukuran, gaya], i) => {
    doc.setFont("helvetica", gaya);
    doc.setFontSize(ukuran);
    doc.text(t, tengah, y, { align: "center" });
    y += i === 0 ? 6 : 5;
  });
  y += 5;

  const bagian = (judul, rows) => {
    if (y + 20 > 297 - 13) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(judul, kiri, y);
    if (!rows.length) {
      doc.setFont("helvetica", "normal");
      doc.text("-", kiri, y + 5);
      y += 12;
      return;
    }
    autoTable(doc, {
      ...GAYA_TABEL,
      startY: y + 3,
      margin: { left: kiri, right: kiri, top: 13, bottom: 13 },
      head: [["NO", "NAMA DEBITUR", "NO REKENING", "DOKUMEN"]],
      body: rows.map((item, i) => [i + 1, teks(item.nama_debitur), teks(item.nomor_rekening_pinjaman), isiDokumen(item)]),
      columnStyles: {
        0: { cellWidth: 11, halign: "center" },
        1: { cellWidth: 46 },
        2: { cellWidth: 40, halign: "center" },
        3: { cellWidth: "auto" },
      },
    });
    y = doc.lastAutoTable.finalY + 8;
  };

  bagian("AGUNAN DI CABANG", cabang);
  bagian("AGUNAN LUNAS", lunas);

  // tanda tangan tidak terpotong ke halaman berikutnya
  let ty = y + 4;
  if (ty + 50 > 297 - 13) {
    doc.addPage();
    ty = 20;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("DIPERIKSA OLEH:", kiri, ty);
  const kolom = [
    [57, "PETUGAS PEMERIKSA", pemeriksa, jabatan],
    [153, judulPetugas, petugas, jabatanPetugas],
  ];
  kolom.forEach(([x, peran, nama, posisi]) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(teks(peran), x, ty + 8, { align: "center" });
    doc.text(teks(nama), x, ty + 34, { align: "center" });
    const lebar = doc.getTextWidth(teks(nama));
    doc.setLineWidth(0.3);
    doc.line(x - lebar / 2, ty + 35, x + lebar / 2, ty + 35);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(teks(posisi), x, ty + 40, { align: "center" });
  });
  doc.save(namaFile);
}
