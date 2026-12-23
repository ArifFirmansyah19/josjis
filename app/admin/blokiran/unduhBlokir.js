// Unduh List Pembukaan Blokir: PDF (A4 mendatar) atau Excel, sesuai data yang sedang tampil.

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const sudahDitutup = (r) => r.status_pengembalian === "DONE";
// pengajuan dari MKS yang blokirannya belum dibuka Admin
export const belumDibuka = (r) => r.status_dibuka !== "DONE";
export const blokiranSekarang = (r) =>
  sudahDitutup(r) || belumDibuka(r) ? Number(r.blokiran_awal) : Number(r.blokiran_awal) - Number(r.blokiran_dibuka);
export const teksStatus = (r) => (sudahDitutup(r) ? "Sudah ditutup" : belumDibuka(r) ? "Pengajuan MKS" : "Belum ditutup");

const angka = (v) => Number(v) || 0;
const rp = (n) => Math.round(angka(n)).toLocaleString("id-ID");
const tgl = (v) =>
  v
    ? new Date(String(v).length === 10 ? `${v}T00:00:00+07:00` : v).toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      })
    : "";
const jam = (v) =>
  v
    ? new Date(v).toLocaleString("id-ID", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).replace(",", "")
    : "";

const stempel = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear()}`;
};

function ringkas(rows) {
  const buka = rows.filter((r) => !sudahDitutup(r) && !belumDibuka(r));
  return {
    total: rows.length,
    belum: buka.length,
    sudah: rows.filter(sudahDitutup).length,
    pengajuan: rows.filter((r) => belumDibuka(r) && !sudahDitutup(r)).length,
    nilaiBuka: buka.reduce((s, r) => s + angka(r.blokiran_dibuka), 0),
    awal: rows.reduce((s, r) => s + angka(r.blokiran_awal), 0),
    dibuka: rows.reduce((s, r) => s + (belumDibuka(r) ? 0 : angka(r.blokiran_dibuka)), 0),
    sekarang: rows.reduce((s, r) => s + blokiranSekarang(r), 0),
  };
}

const keteranganFilter = (filter) => [filter?.status, filter?.mks, filter?.cari ? `cari "${filter.cari}"` : ""].filter(Boolean).join(" · ");

/* ---------------- PDF ---------------- */

export async function buatPdfBlokir(rows, unitNama, filter) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableMod.default || autoTableMod.autoTable;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const kiri = 10;
  const s = ringkas(rows);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(23, 76, 64);
  doc.text(`LIST PEMBUKAAN BLOKIR — ${unitNama || ""}`.trim(), kiri, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  const sub = [
    `Dicetak ${tgl(new Date().toISOString())}`,
    `${s.total} data`,
    `${s.belum} belum ditutup senilai Rp ${rp(s.nilaiBuka)}`,
    `${s.sudah} sudah ditutup`,
    s.pengajuan ? `${s.pengajuan} pengajuan MKS` : "",
    keteranganFilter(filter) ? `Saring: ${keteranganFilter(filter)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  doc.text(sub, kiri, 18);
  doc.setTextColor(0);

  const body = rows.map((r, i) => [
    i + 1,
    tgl(r.tanggal),
    r.nama_debitur || "",
    `${r.nomor_rekening_pinjaman || "-"}\n${r.nomor_rekening_tabungan || "-"}`,
    r.nama_mks || "",
    rp(r.blokiran_awal),
    belumDibuka(r) ? "-" : rp(r.blokiran_dibuka),
    rp(blokiranSekarang(r)),
    teksStatus(r),
    [jam(r.status_dibuka_at) && `Buka ${jam(r.status_dibuka_at)}`, jam(r.status_pengembalian_at) && sudahDitutup(r) && `Tutup ${jam(r.status_pengembalian_at)}`]
      .filter(Boolean)
      .join("\n") || "-",
    r.tujuan_bb || "",
  ]);

  const kanan = { halign: "right" };
  autoTable(doc, {
    startY: 22,
    margin: { left: kiri, right: kiri, top: 12, bottom: 12 },
    theme: "grid",
    styles: { font: "helvetica", fontSize: 7.4, cellPadding: 1.2, lineColor: [212, 212, 216], lineWidth: 0.15, textColor: 20, valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: [23, 76, 64], textColor: 255, fontStyle: "bold", halign: "center" },
    footStyles: { fillColor: [244, 244, 245], textColor: 20, fontStyle: "bold" },
    head: [["No", "Tanggal", "Nama Debitur", "Rek. Pinjaman / Tabungan", "MKS", "Blokiran Awal", "Dibuka", "Sekarang", "Status", "Waktu", "Keterangan"]],
    body,
    foot: [["", "", "JUMLAH", `${s.total} data`, "", rp(s.awal), rp(s.dibuka), rp(s.sekarang), "", "", ""]],
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 17, halign: "center" },
      2: { cellWidth: 36 },
      3: { cellWidth: 27 },
      4: { cellWidth: 30 },
      5: { cellWidth: 21, ...kanan },
      6: { cellWidth: 19, ...kanan },
      7: { cellWidth: 21, ...kanan },
      8: { cellWidth: 21, halign: "center" },
      9: { cellWidth: 25 },
      10: { cellWidth: "auto" },
    },
    showHead: "everyPage",
    showFoot: "lastPage",
    didParseCell: (d) => {
      if (d.section !== "body") return;
      const r = rows[d.row.index];
      if (d.column.index === 8) {
        d.cell.styles.fontStyle = "bold";
        d.cell.styles.textColor = sudahDitutup(r) ? [22, 101, 52] : belumDibuka(r) ? [82, 82, 91] : [180, 83, 9];
        d.cell.styles.fillColor = sudahDitutup(r) ? [220, 252, 231] : belumDibuka(r) ? [244, 244, 245] : [254, 243, 199];
      }
      if (d.column.index === 7) d.cell.styles.fontStyle = "bold";
    },
  });

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text("Sekarang = blokiran awal dikurangi yang dibuka; kembali ke nilai awal bila sudah ditutup.", kiri, 203);
    doc.text(`Halaman ${i} dari ${n}`, 297 - kiri, 203, { align: "right" });
  }
  return doc.output("blob");
}

/* ---------------- Excel ---------------- */

export async function buatExcelBlokir(rows, unitNama, filter) {
  const mod = await import("exceljs/dist/exceljs.min.js");
  const ExcelJS = mod.default || mod;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Pembukaan Blokir", { views: [{ state: "frozen", ySplit: 4 }] });
  const s = ringkas(rows);
  const GARIS = { style: "thin", color: { argb: "FFD4D4D8" } };
  const kolom = [
    ["No", 5, "0"],
    ["Tanggal", 12, "@"],
    ["Nama Debitur", 28, "@"],
    ["Rek. Pinjaman", 17, "@"],
    ["Rek. Tabungan", 17, "@"],
    ["MKS", 24, "@"],
    ["Blokiran Awal", 15, "#,##0"],
    ["Dibuka", 14, "#,##0"],
    ["Sekarang", 15, "#,##0"],
    ["Status", 15, "@"],
    ["Dibuka pada", 16, "@"],
    ["Ditutup pada", 16, "@"],
    ["Keterangan", 40, "@"],
    ["Dicatat oleh", 22, "@"],
  ];
  ws.columns = kolom.map(([, width, numFmt]) => ({ width, style: { numFmt } }));
  ws.mergeCells(1, 1, 1, kolom.length);
  ws.getCell(1, 1).value = `LIST PEMBUKAAN BLOKIR — ${unitNama || ""}`.trim();
  ws.getCell(1, 1).font = { bold: true, size: 13, color: { argb: "FF174C40" } };
  ws.mergeCells(2, 1, 2, kolom.length);
  ws.getCell(2, 1).value = [`Dicetak ${tgl(new Date().toISOString())}`, `${s.total} data`, `${s.belum} belum ditutup senilai Rp ${rp(s.nilaiBuka)}`, keteranganFilter(filter) && `Saring: ${keteranganFilter(filter)}`]
    .filter(Boolean)
    .join(" · ");
  ws.getCell(2, 1).font = { size: 10, color: { argb: "FF52525B" } };

  const judul = ws.getRow(4);
  kolom.forEach(([nama], i) => {
    const c = judul.getCell(i + 1);
    c.value = nama;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF174C40" } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = { top: GARIS, bottom: GARIS, left: GARIS, right: GARIS };
  });
  judul.height = 26;

  rows.forEach((r, i) => {
    const row = ws.addRow([
      i + 1,
      tgl(r.tanggal),
      r.nama_debitur || "",
      String(r.nomor_rekening_pinjaman || ""),
      String(r.nomor_rekening_tabungan || ""),
      r.nama_mks || "",
      angka(r.blokiran_awal),
      belumDibuka(r) ? 0 : angka(r.blokiran_dibuka),
      blokiranSekarang(r),
      teksStatus(r),
      jam(r.status_dibuka_at),
      sudahDitutup(r) ? jam(r.status_pengembalian_at) : "",
      r.tujuan_bb || "",
      r.pemohon_nama || "",
    ]);
    const warna = sudahDitutup(r) ? "FFDCFCE7" : belumDibuka(r) ? "FFF4F4F5" : "FFFEF3C7";
    row.eachCell({ includeEmpty: true }, (c, n) => {
      c.border = { top: GARIS, bottom: GARIS, left: GARIS, right: GARIS };
      c.alignment = { vertical: "middle", wrapText: n === 3 || n === 13, horizontal: [1, 2, 10].includes(n) ? "center" : undefined };
    });
    row.getCell(10).fill = { type: "pattern", pattern: "solid", fgColor: { argb: warna } };
    row.getCell(10).font = { bold: true };
    row.getCell(9).font = { bold: true };
  });

  const jml = ws.addRow(["", "", "JUMLAH", `${s.total} data`, "", "", s.awal, s.dibuka, s.sekarang, "", "", "", "", ""]);
  jml.eachCell({ includeEmpty: true }, (c) => {
    c.font = { bold: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
    c.border = { top: GARIS, bottom: GARIS, left: GARIS, right: GARIS };
  });
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };
  return new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_TYPE });
}

export async function unduhBlokir(format, rows, unitNama, filter) {
  const blob = format === "pdf" ? await buatPdfBlokir(rows, unitNama, filter) : await buatExcelBlokir(rows, unitNama, filter);
  const { saveAs } = await import("file-saver");
  saveAs(blob, `List Pembukaan Blokir ${String(unitNama || "").trim()} ${stempel()}.${format === "pdf" ? "pdf" : "xlsx"}`.replace(/\s+/g, " "));
}
