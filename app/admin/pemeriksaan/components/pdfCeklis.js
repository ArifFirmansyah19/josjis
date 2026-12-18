import { rupiah } from "../../pk/components/pkData";

/** Baris identitas di kepala lembar, dipakai preview dan PDF. */
export function identitas(pk, namaMks, unit) {
  return [
    ["Nama Debitur", pk.nama_debitur || "-", "NIK", pk.nomor_ktp || "-"],
    ["Nomor PK", pk.nomor_pk || "-", "No. Aplikasi", pk.nomor_aplikasi || "-"],
    [
      "Jenis / Limit",
      [pk.jenis_pengajuan_kredit, pk.limit_kredit ? rupiah(pk.limit_kredit) : ""].filter(Boolean).join(" / ") || "-",
      "MKS",
      namaMks || "-",
    ],
    ["Tanggal PK", pk.tanggal_pk ? pk.tanggal_pk.split("-").reverse().join("/") : "-", "Unit", unit?.nama_unit || "-"],
  ];
}

export async function unduhPdf({ pk, namaMks, unit, grup, ada, keterangan }) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const garis = { lineColor: 0, lineWidth: 0.2, textColor: 0, font: "helvetica" };
  const margin = { left: 14, right: 14 };

  doc.setFont("helvetica", "bold").setFontSize(12);
  doc.text("CEKLIS KELENGKAPAN DOKUMEN PERJANJIAN KREDIT (PK)", 105, 14, { align: "center" });

  autoTable(doc, {
    startY: 18,
    margin,
    theme: "grid",
    styles: { ...garis, fontSize: 8.5, cellPadding: 1 },
    body: identitas(pk, namaMks, unit),
    columnStyles: { 0: { cellWidth: 25, fontStyle: "bold" }, 2: { cellWidth: 23, fontStyle: "bold" }, 3: { cellWidth: 55 } },
  });

  let no = 0;
  const body = grup.flatMap((g) => [
    [{ content: g.judul, colSpan: 4, styles: { halign: "left", fontStyle: "bold", fillColor: [238, 238, 238] } }],
    ...g.dokumen.map((d) => [String(++no), d.nama, { content: "", ada: ada(d.id) }, keterangan(d.id)]),
  ]);
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 3,
    margin,
    theme: "grid",
    styles: { ...garis, fontSize: 8.5, cellPadding: { vertical: 0.75, horizontal: 1.2 } },
    headStyles: { fillColor: [222, 222, 222], textColor: 0, fontStyle: "bold" },
    head: [["No", "Dokumen", "Ada", "Keterangan"]],
    body,
    columnStyles: { 0: { cellWidth: 9, halign: "center" }, 2: { cellWidth: 12 }, 3: { cellWidth: 60 } },
    didDrawCell: ({ section, column, cell }) => {
      if (section !== "body" || column.index !== 2 || !cell.raw?.ada) return;
      const x = cell.x + cell.width / 2;
      const y = cell.y + cell.height / 2;
      doc.setLineWidth(0.5).line(x - 1.6, y, x - 0.5, y + 1.2).line(x - 0.5, y + 1.2, x + 1.8, y - 1.4);
      doc.setLineWidth(0.2);
    },
  });

  const jumlah = grup.flatMap((g) => g.dokumen).filter((d) => ada(d.id)).length;
  let y = doc.lastAutoTable.finalY + 5;
  // keterangan yang panjang bisa mendorong tanda tangan ke halaman berikutnya
  if (y + 32 > 290) {
    doc.addPage();
    y = 18;
  }
  doc.setFont("helvetica", "bold").setFontSize(9).text(`Kelengkapan dokumen: ${jumlah} dari ${no}`, 14, y);
  doc.setFont("helvetica", "normal");
  [
    ["Petugas Pemeriksa", 58],
    ["Mengetahui / Menyetujui", 152],
  ].forEach(([teks, x]) => {
    doc.text(teks, x, y + 7, { align: "center" });
    doc.text("(........................................)", x, y + 28, { align: "center" });
  });

  const nama = String(pk.nama_debitur || "debitur").replace(/[\\/:*?"<>|]/g, " ").trim();
  doc.save(`Ceklis PK ${nama}.pdf`);
}
