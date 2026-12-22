// Dokumen Excel AGF Cukup Belum Posting: tanda sudah/belum update dan rincian buka blokir per debitur.
import { CATEGORY_LABEL } from "@/lib/upgrade-kategori";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const HIJAU = "FF174C40";
const HIJAU_MUDA = "FFDCFCE7";
const KUNING_MUDA = "FFFEF3C7";
const ABU = "FFF4F4F5";
const GARIS = { style: "thin", color: { argb: "FFD4D4D8" } };

const norek = (v) => String(v ?? "").replace(/\D/g, "");
const angka = (v) => Number(v) || 0;

const STATUS_TEKS = {
  PENDEBETAN_AGF: "Pendebetan AGF",
  EASYCALL: "Easy Call",
  UPGRADE_LAIN: "Sudah upgrade",
  BELUM_UPGRADE: "Belum upgrade",
};

const tglId = (v) => {
  if (!v) return "";
  const d = new Date(String(v).length === 10 ? `${v}T00:00:00+07:00` : v);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jakarta" });
};

/** Data buka blokir unit ini (dari List Pembukaan Blokir), terbaru dulu. */
async function ambilBlokir(kodeUnit) {
  const res = await fetch(`/api/request-buka-blokir?${new URLSearchParams({ bulan: "semua", unit_kode: kodeUnit })}`, {
    cache: "no-store",
    credentials: "same-origin",
  });
  const hasil = await res.json().catch(() => null);
  if (!res.ok) throw new Error(hasil?.error || "Data buka blokir gagal dimuat.");
  return hasil?.rows || [];
}

/** Cocokkan debitur AGF dengan pembukaan blokirnya: rekening pinjaman dulu, lalu rekening tabungan AGF. */
export function petaBlokir(blokir) {
  const pinjaman = new Map();
  const tabungan = new Map();
  for (const b of blokir) {
    const p = norek(b.nomor_rekening_pinjaman);
    const t = norek(b.nomor_rekening_tabungan);
    if (p && !pinjaman.has(p)) pinjaman.set(p, b);
    if (t && !tabungan.has(t)) tabungan.set(t, b);
  }
  return (r) => pinjaman.get(norek(r.rekening_pinjaman)) || tabungan.get(norek(r.rek_agf)) || null;
}

/** Rincian blokir satu debitur untuk dokumen. */
export function rincianBlokir(b) {
  if (!b) return { awal: null, dibuka: null, akhir: null, ket: "Tidak buka blokiran" };
  const awal = angka(b.blokiran_awal);
  if (b.status_dibuka !== "DONE") {
    return { awal, dibuka: 0, akhir: awal, ket: "Tidak buka blokiran (pengajuan MKS belum dibuka)" };
  }
  const dibuka = angka(b.blokiran_dibuka);
  const ket = [`Dibuka ${tglId(b.status_dibuka_at || b.tanggal)}`, b.tujuan_bb, b.status_pengembalian === "DONE" ? "blokir sudah ditutup kembali" : ""]
    .filter(Boolean)
    .join(" · ");
  return { awal, dibuka, akhir: Math.max(0, awal - dibuka), ket };
}

const teksStatus = (r) =>
  r.status === "UPGRADE_LAIN" && CATEGORY_LABEL[r.kategori_upgrade] ? CATEGORY_LABEL[r.kategori_upgrade] : STATUS_TEKS[r.status] || r.status || "-";

const stempelHari = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear()}`;
};

/** Unduh laporan: format "pdf" (A4 landscape) atau "excel". */
export async function unduhDokumenAgf({ rows, unit, format = "excel" }) {
  const cari = petaBlokir(await ambilBlokir(unit.kode_unit));
  const urut = [...rows].sort(
    (a, b) =>
      (a.status === "BELUM_UPGRADE") - (b.status === "BELUM_UPGRADE") ||
      String(a.mks || "").localeCompare(String(b.mks || ""), "id") ||
      String(a.nama_debitur || "").localeCompare(String(b.nama_debitur || ""), "id"),
  );
  if (format === "pdf") return unduhPdf({ urut, cari, unit });

  const mod = await import("exceljs/dist/exceljs.min.js");
  const ExcelJS = mod.default || mod;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("AGF Cukup", { views: [{ state: "frozen", ySplit: 4 }] });

  const kolom = [
    ["No", 5, "n"],
    ["Nama Debitur", 28, "t"],
    ["Rekening Pinjaman", 18, "t"],
    ["Rekening AGF", 18, "t"],
    ["MKS", 22, "t"],
    ["Jenis", 8, "t"],
    ["Kol", 6, "t"],
    ["Bade", 17, "rp2"],
    ["Tunggakan", 14, "rp"],
    ["Update", 14, "t"],
    ["Jenis Upgrade", 18, "t"],
    ["Blokiran Awal", 15, "rp"],
    ["Dibuka", 14, "rp"],
    ["Blokiran Akhir", 15, "rp"],
    ["Keterangan", 42, "t"],
  ];
  ws.columns = kolom.map(([, width, tipe]) => ({ width, style: { numFmt: tipe === "rp" ? "#,##0" : tipe === "rp2" ? "#,##0.00" : tipe === "n" ? "0" : "@" } }));

  const sudah = urut.filter((r) => r.status !== "BELUM_UPGRADE").length;
  ws.mergeCells(1, 1, 1, kolom.length);
  ws.getCell(1, 1).value = `LAPORAN AGF CUKUP BELUM POSTING — ${unit.kode_unit} ${unit.nama_unit || ""}`.trim();
  ws.getCell(1, 1).font = { bold: true, size: 13, color: { argb: HIJAU } };
  ws.mergeCells(2, 1, 2, kolom.length);
  ws.getCell(2, 1).value = `Dicetak ${tglId(new Date().toISOString())} · ${urut.length} debitur · ${sudah} sudah update · ${urut.length - sudah} belum update`;
  ws.getCell(2, 1).font = { size: 10, color: { argb: "FF52525B" } };

  const judul = ws.getRow(4);
  kolom.forEach(([nama], i) => {
    const c = judul.getCell(i + 1);
    c.value = nama;
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HIJAU } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    c.border = { top: GARIS, bottom: GARIS, left: GARIS, right: GARIS };
  });
  judul.height = 30;

  const total = { bade: 0, tunggakan: 0, awal: 0, dibuka: 0, akhir: 0 };
  urut.forEach((r, i) => {
    const bl = rincianBlokir(cari(r));
    const udah = r.status !== "BELUM_UPGRADE";
    total.bade += angka(r.bade);
    total.tunggakan += angka(r.tunggakan_bulat);
    total.awal += bl.awal || 0;
    total.dibuka += bl.dibuka || 0;
    total.akhir += bl.akhir || 0;
    const row = ws.addRow([
      i + 1,
      r.nama_debitur || "",
      r.rekening_pinjaman || "",
      r.rek_agf || "",
      r.mks || "",
      r.jenis_kredit || "",
      r.kol || "",
      angka(r.bade),
      angka(r.tunggakan_bulat),
      udah ? "✔ Sudah update" : "✘ Belum update",
      udah ? teksStatus(r) : "-",
      bl.awal ?? "-",
      bl.dibuka ?? "-",
      bl.akhir ?? "-",
      bl.ket,
    ]);
    row.eachCell({ includeEmpty: true }, (c, n) => {
      c.border = { top: GARIS, bottom: GARIS, left: GARIS, right: GARIS };
      c.alignment = { vertical: "middle", wrapText: n === 2 || n === 15, horizontal: [1, 6, 7, 10].includes(n) || c.value === "-" ? "center" : undefined };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: udah ? HIJAU_MUDA : KUNING_MUDA } };
    });
    row.getCell(10).font = { bold: true, color: { argb: udah ? "FF166534" : "FFB45309" } };
    if (!bl.dibuka) row.getCell(15).font = { italic: true, color: { argb: "FF71717A" } };
  });

  const jml = ws.addRow(["", "JUMLAH", "", "", "", "", "", total.bade, total.tunggakan, `${sudah} sudah`, `${urut.length - sudah} belum`, total.awal, total.dibuka, total.akhir, ""]);
  jml.eachCell({ includeEmpty: true }, (c) => {
    c.font = { bold: true };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ABU } };
    c.border = { top: GARIS, bottom: GARIS, left: GARIS, right: GARIS };
  });

  ws.addRow([]);
  ws.addRow(["", "Hijau = sudah update, kuning = belum update. Nominal blokir dari List Pembukaan Blokir."]).getCell(2).font = {
    italic: true,
    size: 9,
    color: { argb: "FF71717A" },
  };
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 };

  const d = new Date();
  const stempel = `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear()}`;
  const { saveAs } = await import("file-saver");
  saveAs(new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_TYPE }), `AGF Cukup Belum Posting ${unit.kode_unit} ${stempel}.xlsx`);
  return { total: urut.length, sudah };
}

/* ---------------- PDF A4 landscape ---------------- */

const rp = (n) => (n == null ? "-" : Math.round(Number(n) || 0).toLocaleString("id-ID"));
const rp2 = (n) => (Number(n) || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function buatPdfAgf({ urut, cari, unit }) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableMod.default || autoTableMod.autoTable;
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
  const kiri = 10;
  const sudah = urut.filter((r) => r.status !== "BELUM_UPGRADE").length;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(23, 76, 64);
  doc.text(`LAPORAN AGF CUKUP BELUM POSTING — ${unit.kode_unit} ${unit.nama_unit || ""}`.trim(), kiri, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(`Dicetak ${tglId(new Date().toISOString())} · ${urut.length} debitur · ${sudah} sudah update · ${urut.length - sudah} belum update`, kiri, 18);
  doc.setTextColor(0);

  const total = { bade: 0, tunggakan: 0, awal: 0, dibuka: 0, akhir: 0 };
  const warna = [];
  const body = urut.map((r, i) => {
    const bl = rincianBlokir(cari(r));
    const udah = r.status !== "BELUM_UPGRADE";
    warna.push(udah);
    total.bade += angka(r.bade);
    total.tunggakan += angka(r.tunggakan_bulat);
    total.awal += bl.awal || 0;
    total.dibuka += bl.dibuka || 0;
    total.akhir += bl.akhir || 0;
    return [
      i + 1,
      r.nama_debitur || "",
      `${r.rekening_pinjaman || ""}\n${r.rek_agf || ""}`,
      r.mks || "",
      [r.jenis_kredit, r.kol ? `Kol ${r.kol}` : ""].filter(Boolean).join(" · "),
      rp2(r.bade),
      rp(r.tunggakan_bulat),
      udah ? `Sudah update\n${teksStatus(r)}` : "Belum update",
      rp(bl.awal),
      rp(bl.dibuka),
      rp(bl.akhir),
      bl.ket,
    ];
  });

  const kanan = { halign: "right" };
  autoTable(doc, {
    startY: 22,
    margin: { left: kiri, right: kiri, top: 12, bottom: 12 },
    theme: "grid",
    styles: { font: "helvetica", fontSize: 7.2, cellPadding: 1.1, lineColor: [212, 212, 216], lineWidth: 0.15, textColor: 20, valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: [23, 76, 64], textColor: 255, fontStyle: "bold", halign: "center", fontSize: 7.2 },
    footStyles: { fillColor: [244, 244, 245], textColor: 20, fontStyle: "bold" },
    head: [["No", "Nama Debitur", "Rek. Pinjaman / Rek. AGF", "MKS", "Jenis", "Bade", "Tunggakan", "Update", "Blokiran Awal", "Dibuka", "Blokiran Akhir", "Keterangan"]],
    body,
    foot: [["", "JUMLAH", "", "", "", rp2(total.bade), rp(total.tunggakan), `${sudah} sudah / ${urut.length - sudah} belum`, rp(total.awal), rp(total.dibuka), rp(total.akhir), ""]],
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 34 },
      2: { cellWidth: 26 },
      3: { cellWidth: 28 },
      4: { cellWidth: 16, halign: "center" },
      5: { cellWidth: 22, ...kanan },
      6: { cellWidth: 17, ...kanan },
      7: { cellWidth: 24, halign: "center" },
      8: { cellWidth: 19, ...kanan },
      9: { cellWidth: 17, ...kanan },
      10: { cellWidth: 19, ...kanan },
      11: { cellWidth: "auto" },
    },
    showHead: "everyPage",
    showFoot: "lastPage",
    didParseCell: (d) => {
      if (d.section !== "body") return;
      const udah = warna[d.row.index];
      d.cell.styles.fillColor = udah ? [220, 252, 231] : [254, 243, 199];
      if (d.column.index === 7) {
        d.cell.styles.fontStyle = "bold";
        d.cell.styles.textColor = udah ? [22, 101, 52] : [180, 83, 9];
      }
      if ([8, 9, 10].includes(d.column.index) && d.cell.raw === "-") d.cell.styles.halign = "center";
      if (d.column.index === 11 && /^Tidak buka/.test(String(d.cell.raw))) {
        d.cell.styles.fontStyle = "italic";
        d.cell.styles.textColor = [113, 113, 122];
      }
    },
  });

  // keterangan & nomor halaman
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.setTextColor(113, 113, 122);
    doc.text("Hijau = sudah update, kuning = belum update. Nominal blokir dari List Pembukaan Blokir.", kiri, 203);
    doc.text(`Halaman ${i} dari ${n}`, 297 - kiri, 203, { align: "right" });
  }
  return { blob: doc.output("blob"), total: urut.length, sudah };
}

async function unduhPdf(data) {
  const h = await buatPdfAgf(data);
  const { saveAs } = await import("file-saver");
  saveAs(h.blob, `AGF Cukup Belum Posting ${data.unit.kode_unit} ${stempelHari()}.pdf`);
  return { total: h.total, sudah: h.sudah };
}
