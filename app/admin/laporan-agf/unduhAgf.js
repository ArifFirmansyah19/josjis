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

export async function unduhDokumenAgf({ rows, unit }) {
  const cari = petaBlokir(await ambilBlokir(unit.kode_unit));
  const urut = [...rows].sort(
    (a, b) =>
      (a.status === "BELUM_UPGRADE") - (b.status === "BELUM_UPGRADE") ||
      String(a.mks || "").localeCompare(String(b.mks || ""), "id") ||
      String(a.nama_debitur || "").localeCompare(String(b.nama_debitur || ""), "id"),
  );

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
