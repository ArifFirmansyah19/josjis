// Teks, format dan pembuat PDF Kalkulator AMFS (sheet "Input BMRI" dan "Discount").
import { hitungAmfs, hitungDiskon } from "./amfsHitung";

export const NAVY = [0, 51, 102];
export const VERSI = "V2.4/ADS/24/05/2024";
export const JUDUL = "KALKULATOR PREMI ASURANSI JIWA KREDIT PLUS AXA MANDIRI";
export const KET_MEDIS = "Non Medical, melampirkan Surat Permintaan dan Pernyataan Kesehatan (SPPK)";
export const CATATAN = "Catatan : Kepastian tanggal mulai asuransi akan dikonfirmasikan lebih lanjut setelah pengikatan dilakukan";
export const MANDATORY = "Field yang bertanda *) merupakan Mandatory Field dalam mengisi data pada Kalkulator Premi";
export const LOGO_URL = "/templates/amfs/axa-mandiri.png";

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export const tanggalPanjang = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "";
};

export const tanggalStrip = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};

// 1,298,500.00 seperti format Excel
export const angka = (n, d = 2) =>
  n === null || n === undefined || n === "" || Number.isNaN(Number(n))
    ? ""
    : Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const waktuDibuat = (d = new Date()) =>
  `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export const DATA_KOSONG = {
  pkId: null,
  nama: "",
  jenisKelamin: "",
  rekening: "",
  alamat1: "",
  alamat2: "",
  telepon: "",
  tanggalLahir: "",
  tanggalMulai: "",
  masaKredit: "",
  uangPertanggungan: "",
  jenisKredit: "Plan 1 - KUM 20%",
  kanwil: "II/Sumatera 2",
  cabang: "KCP Kuamang Kuning",
  keterangan: "NM",
  diskon: null, // null = ikut aturan (18% bila usia > 40)
};

const jk = (v) => {
  const s = String(v || "").toUpperCase();
  if (s.startsWith("L")) return "L";
  if (s.startsWith("P") || s.startsWith("W")) return "P";
  return "";
};

// isi form dari baris Database PK
export function dataDariPk(p, lama = DATA_KOSONG) {
  const jalan = [p.alamat_jalan, p.rt ? `RT ${p.rt}` : "", p.rw ? `RW ${p.rw}` : ""].filter(Boolean).join(" ");
  const wilayah = [p.alamat_desa_kelurahan, p.alamat_kecamatan, p.alamat_kabupaten].filter(Boolean).join(", ");
  const jenisPk = String(p.jenis_pengajuan_kredit || "").toUpperCase();
  const persen = String(lama.jenisKredit || "").split(" ").pop() || "20%";
  const jenisKredit = jenisPk === "KUM" || jenisPk === "KUR" ? `Plan 1 - ${jenisPk} ${persen}` : lama.jenisKredit;
  return {
    ...lama,
    pkId: p.id,
    nama: String(p.nama_debitur || "").toUpperCase(),
    jenisKelamin: jk(p.jenis_kelamin),
    rekening: p.rekening_kredit || p.rekening_tabungan || "",
    alamat1: jalan,
    alamat2: wilayah,
    telepon: p.nomor_handphone || "",
    tanggalLahir: p.tanggal_lahir || "",
    tanggalMulai: p.tanggal_pk || "",
    masaKredit: p.jangka_waktu ? String(p.jangka_waktu) : "",
    uangPertanggungan: p.limit_kredit ? String(Math.round(Number(p.limit_kredit))) : "",
    jenisKredit,
    diskon: null,
  };
}

// semua nilai turunan untuk pratinjau dan PDF
export function modelAmfs(d) {
  const h = hitungAmfs(d);
  const diskon = d.diskon === null || d.diskon === "" ? (h.usia !== null && h.usia > 40 ? 18 : 0) : Number(d.diskon);
  const disk = hitungDiskon(h, diskon);
  const usiaTeks = h.usia === null ? "" : h.usia > 65 ? "Usia masuk maksimal 65 tahun" : h.usia < 18 ? "Usia masuk minimal 18 tahun" : String(h.usia);
  return {
    ...h,
    usiaTeks,
    rateTeks: h.valid ? angka(h.rate) : h.pesan,
    premiTeks: h.valid ? angka(h.premi) : "N/A",
    diskonPersen: diskon,
    diskonTeks: h.valid ? `${diskon}%` : "N/A",
    premiFinal: disk.premiFinal,
    premiFinalTeks: h.valid ? angka(disk.premiFinal) : "N/A",
  };
}

export const namaFile = (d, jenis) => {
  const nama = String(d.nama || "DEBITUR").replace(/[^A-Za-z0-9 ._-]/g, "").trim() || "DEBITUR";
  return `${jenis === "diskon" ? "Discount AMFS" : jenis === "semua" ? "Kalkulator dan Discount AMFS" : "Kalkulator AMFS"} - ${nama}.pdf`;
};

async function muatLogo() {
  try {
    const res = await fetch(LOGO_URL);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = () => ok(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/* ---------------- PDF ---------------- */

function halamanKalkulator(doc, d, m, logo, dibuat) {
  const L = 18;
  const R = 192;
  const merah = [192, 0, 0];

  doc.setDrawColor(0);
  doc.setLineWidth(0.3);
  doc.rect(12, 12, 186, 268);

  // judul + logo
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(0);
  doc.text(JUDUL, L, 21);
  if (logo) doc.addImage(logo, "PNG", R - 40, 15, 40, 10, undefined, "FAST");

  let y = 34;
  // data debitur (diambil dari Database PK)
  doc.setFillColor(...NAVY);
  doc.rect(L, y - 4.5, R - L, 6.5, "F");
  doc.setTextColor(255);
  doc.setFontSize(9.5);
  doc.text("DATA DEBITUR", L + 2, y);
  doc.setTextColor(0);
  y += 7;
  const baris = [
    ["Nama Debitur *)", d.nama || "-", "Jenis Kelamin", d.jenisKelamin === "L" ? "L (Laki-laki)" : d.jenisKelamin === "P" ? "P (Perempuan)" : "-"],
    ["No. Rekening", d.rekening || "-", "No. Telpon / HP", d.telepon || "-"],
    ["Kanwil", d.kanwil || "-", "Cabang/CLBO", d.cabang || "-"],
  ];
  doc.setFontSize(9);
  baris.forEach(([k1, v1, k2, v2]) => {
    doc.setFont("helvetica", "normal");
    doc.text(k1, L + 2, y);
    doc.text(":", L + 34, y);
    doc.setFont("helvetica", "bold");
    doc.text(doc.splitTextToSize(String(v1), 52)[0], L + 37, y);
    doc.setFont("helvetica", "normal");
    doc.text(k2, 108, y);
    doc.text(":", 136, y);
    doc.setFont("helvetica", "bold");
    doc.text(doc.splitTextToSize(String(v2), 52)[0], 139, y);
    y += 6;
  });
  doc.setFont("helvetica", "normal");
  doc.text("Alamat", L + 2, y);
  doc.text(":", L + 34, y);
  const alamat = doc.splitTextToSize([d.alamat1, d.alamat2].filter(Boolean).join(", ") || "-", R - L - 40);
  doc.setFont("helvetica", "bold");
  doc.text(alamat.slice(0, 2), L + 37, y);
  y += 6 * Math.min(2, alamat.length) + 4;

  // kolom isian
  const labelX = L + 2;
  const nilaiX = 70;
  const kotak = (x, yy, w, teks, opsi = {}) => {
    if (opsi.navy) {
      doc.setFillColor(...NAVY);
      doc.rect(x, yy - 4.6, w, 6.4, "F");
      doc.setTextColor(255);
    } else {
      doc.setDrawColor(0);
      doc.rect(x, yy - 4.6, w, 6.4);
      doc.setTextColor(0);
    }
    doc.setFont("helvetica", opsi.bold ? "bold" : "normal");
    doc.setFontSize(opsi.size || 10);
    const t = String(teks ?? "");
    if (opsi.align === "right") doc.text(t, x + w - 1.5, yy, { align: "right" });
    else if (opsi.align === "center") doc.text(t, x + w / 2, yy, { align: "center" });
    else doc.text(t, x + 1.5, yy);
    doc.setTextColor(0);
  };
  const label = (teks, yy) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text(teks, labelX, yy);
    doc.setTextColor(0);
  };
  const catatan = (teks, yy) => {
    doc.setFont("times", "bolditalic");
    doc.setFontSize(8.5);
    doc.setTextColor(...merah);
    doc.text(teks, nilaiX, yy);
    doc.setTextColor(0);
  };
  const panelKanan = (judul, isi, yy) => {
    doc.setFillColor(...NAVY);
    doc.rect(138, yy - 4.6, 54, 6.4, "F");
    doc.setTextColor(255);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(judul, 140, yy);
    const t = doc.splitTextToSize(String(isi || ""), 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(t.length > 1 || String(isi).length > 14 ? 7 : 10);
    doc.text(t.slice(0, 2), 161, t.length > 1 ? yy - 1.4 : yy);
    doc.setTextColor(0);
  };

  label("Tanggal Lahir *)", y);
  kotak(nilaiX, y, 46, tanggalPanjang(d.tanggalLahir));
  catatan("di-isi dengan Tanggal Lahir Nasabah", y + 5);
  y += 13;
  panelKanan("Usia", m.usiaTeks, y);
  y += 7;

  label("Tanggal Mulai Kredit *)", y);
  kotak(nilaiX, y, 46, tanggalPanjang(d.tanggalMulai));
  catatan("di-isi dengan Tanggal Pencairan Kredit Nasabah", y + 5);
  y += 14;

  label("Masa Kredit *)", y);
  kotak(nilaiX, y, 14, d.masaKredit, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text("Bulan", nilaiX + 16, y);
  doc.setTextColor(0);
  panelKanan("Rate (‰)", m.rateTeks, y);
  catatan("di-isi dengan Jumlah Masa Kredit Nasabah", y + 5);
  y += 14;

  label("Masa Asuransi", y);
  kotak(nilaiX, y, 14, d.masaKredit ? m.masaTahun : "", { navy: true, align: "center" });
  doc.setTextColor(...NAVY);
  doc.setFontSize(9.5);
  doc.text("Tahun", nilaiX + 16, y);
  kotak(nilaiX + 30, y, 14, d.masaKredit ? m.masaBulan : "", { navy: true, align: "center" });
  doc.setTextColor(...NAVY);
  doc.setFontSize(9.5);
  doc.text("Bulan", nilaiX + 46, y);
  doc.setTextColor(0);
  y += 11;

  label("Masa Akhir Asuransi", y);
  kotak(nilaiX, y, 30, tanggalStrip(m.akhirAsuransi), { navy: true });
  y += 13;

  label("Uang Pertanggungan *)", y);
  kotak(nilaiX, y, 10, "Rp.", { navy: true, size: 9 });
  kotak(nilaiX + 10, y, 50, angka(d.uangPertanggungan), { align: "right" });
  catatan("di-isi dengan Jumlah Plafon Kredit Nasabah", y + 5);
  y += 14;

  label("Jenis Kredit *)", y);
  kotak(nilaiX, y, 46, d.jenisKredit);
  catatan("di-isi dengan Jenis Kredit Nasabah", y + 5);
  y += 14;

  label("Premi Sekaligus", y);
  kotak(nilaiX, y, 10, "Rp.", { navy: true, size: 9 });
  kotak(nilaiX + 10, y, 50, m.premiTeks, { navy: true, align: "center", bold: true });
  kotak(138, y, 22, "Keterangan", { navy: true, size: 8.5 });
  kotak(161, y, 31, d.keterangan || "NM", { navy: true, align: "center", bold: true });
  y += 10;

  doc.setFillColor(197, 217, 241);
  doc.rect(L, y - 4, R - L, 5.8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text(MANDATORY, (L + R) / 2, y, { align: "center" });
  y += 10;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("Keterangan Medis :", labelX, y);
  y += 4;
  doc.setFillColor(...NAVY);
  doc.rect(12, y, 186, 13, "F");
  doc.setTextColor(255);
  doc.setFontSize(12.5);
  doc.text(KET_MEDIS, 105, y + 8.3, { align: "center" });
  doc.setTextColor(0);
  y += 21;

  doc.setFontSize(8);
  doc.text(doc.splitTextToSize(CATATAN, R - L), L, y);
  y += 10;
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text("Tanggal Dibuat", L, y);
  doc.setTextColor(0);
  doc.text(dibuat, L + 30, y);
  doc.line(L + 29, y + 1.2, L + 85, y + 1.2);

  doc.setFontSize(7.5);
  doc.setTextColor(110);
  doc.text(`Versi Aplikasi ${VERSI}`, R, 276, { align: "right" });
  doc.setTextColor(0);
}

function halamanDiskon(doc, d, m, logo, dibuat) {
  const L = 22;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("DISCOUNT PREMI ASURANSI JIWA KREDIT (AMFS)", L, 24);
  if (logo) doc.addImage(logo, "PNG", 148, 16, 40, 10, undefined, "FAST");
  doc.setLineWidth(0.4);
  doc.line(L, 29, 188, 29);

  const isi = [
    ["Nama Debitur", d.nama || "-"],
    ["Usia", m.usiaTeks || "-"],
    ["Nomor Rekening", d.rekening || "-"],
    ["Jenis Kredit", d.jenisKredit || "-"],
    null,
    ["Premi Dasar", m.premiTeks],
    ["Discount Premi", m.diskonTeks],
    null,
  ];
  let y = 40;
  doc.setFontSize(10.5);
  isi.forEach((r) => {
    if (!r) {
      y += 4;
      return;
    }
    doc.setFont("helvetica", "normal");
    doc.text(r[0], L, y);
    doc.text(":", L + 42, y);
    doc.text(String(r[1]), r[0].startsWith("Premi") || r[0].startsWith("Discount") ? 120 : L + 46, y, {
      align: r[0].startsWith("Premi") || r[0].startsWith("Discount") ? "right" : "left",
    });
    y += 7.5;
  });
  doc.setFillColor(221, 235, 247);
  doc.setDrawColor(0);
  doc.setLineWidth(0.6);
  doc.rect(L - 2, y - 5.5, 102, 8.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.text("Premi Final", L, y);
  doc.text(":", L + 42, y);
  doc.text(m.premiFinalTeks, 120, y, { align: "right" });

  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90);
  const aturan = d.diskon === null || d.diskon === "" ? "Discount 18% berlaku otomatis untuk usia masuk di atas 40 tahun." : "Discount diisi manual.";
  doc.text(aturan, L, y);
  doc.text(`Tanggal Dibuat ${dibuat}`, L, y + 5);
  doc.setTextColor(0);
}

/** jenis: "kalkulator" | "diskon" | "semua" */
export async function buatPdfAmfs(d, jenis = "kalkulator") {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), muatLogo()]);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const m = modelAmfs(d);
  const dibuat = waktuDibuat();
  if (jenis === "kalkulator" || jenis === "semua") halamanKalkulator(doc, d, m, logo, dibuat);
  if (jenis === "semua") doc.addPage();
  if (jenis === "diskon" || jenis === "semua") halamanDiskon(doc, d, m, logo, dibuat);
  return doc.output("blob");
}
