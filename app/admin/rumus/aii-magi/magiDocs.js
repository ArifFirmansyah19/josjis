// Format, model dan pembuat PDF Kalkulator AII MAGI (Proteksi Kecelakaan Diri Plus).
import { RENTANG_KELOMPOK, hitungMagi } from "./magiHitung";

export const JUDUL = "Kalkulator Proteksi Kecelakaan Diri Plus";
export const SUBJUDUL = "Hanya untuk Jaminan Meninggal Dunia";
export const CATATAN = [
  "- Menggunakan Plan Masa Tunggu 3 bulan",
  "- Premi yang akan dibayarakan adalah sebagaimana tercantum dalam ikhtisar polis dan/atau sertifikat asuransi.",
];
export const LOGO_URL = "/templates/aii-magi/axa.jpg";
export const WARNA_JUDUL = [252, 228, 214];
export const WARNA_ISIAN = [218, 242, 208];

const BLN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// 29-Oct-2026 seperti format Excel
export const tanggalExcel = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])}-${BLN[Number(m[2]) - 1]}-${m[1]}` : "";
};

export const ribuan = (n) => (n === null || n === undefined || n === "" || Number.isNaN(Number(n)) ? "" : Math.round(Number(n)).toLocaleString("en-US"));

// tarif pecahan -> "1.346%" (3 desimal seperti template)
export const persen = (f, d = 3) => (f === null || f === undefined || !Number.isFinite(f) ? "" : `${(f * 100).toFixed(d)}%`);

export const waktuDibuat = (d = new Date()) =>
  `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export const DATA_KOSONG = {
  pkId: null,
  nama: "",
  rekening: "",
  nomorPk: "",
  nilaiPertanggungan: "",
  tanggalLahir: "",
  jangkaWaktu: "",
  tanggalMulai: "",
  tarifManual: null, // null = tarif default template
};

export function dataDariPk(p) {
  return {
    ...DATA_KOSONG,
    pkId: p.id,
    nama: String(p.nama_debitur || "").toUpperCase(),
    rekening: p.rekening_kredit || p.rekening_tabungan || "",
    nomorPk: p.nomor_pk || "",
    nilaiPertanggungan: p.limit_kredit ? String(Math.round(Number(p.limit_kredit))) : "",
    tanggalLahir: p.tanggal_lahir || "",
    jangkaWaktu: p.jangka_waktu ? String(p.jangka_waktu) : "",
    tanggalMulai: p.tanggal_pk || "", // tanggal mulai asuransi = tanggal PK
  };
}

export function modelMagi(d) {
  const h = hitungMagi(d);
  const ketDefault =
    h.premiDefault === null
      ? "Premi default belum dapat dihitung."
      : `Premi default sesuai tarif template: ${persen(h.tarifDefault)} x Rp ${ribuan(h.np)} = Rp ${ribuan(h.premiDefault)}` +
        ` (kelompok usia ${RENTANG_KELOMPOK[h.kelompok]} tahun, ${h.tenor} bulan).`;
  return {
    ...h,
    tarifTeks: h.tarif === null ? (h.pesan ? "Error" : "") : persen(h.tarif),
    premiTeks: h.premi === null ? (h.pesan ? "Error" : "") : ribuan(h.premi),
    ketDefault,
    ketStatus: h.manual ? `Tarif premi diubah manual menjadi ${persen(h.tarif)}.` : "Tarif premi sesuai default template.",
  };
}

export const namaFile = (d) => {
  const nama = String(d.nama || "DEBITUR").replace(/[^A-Za-z0-9 ._-]/g, "").trim() || "DEBITUR";
  return `Kalkulator AII MAGI - ${nama}.pdf`;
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

export async function buatPdfMagi(d, unitLabel = "") {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), muatLogo()]);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const m = modelMagi(d);
  const L = 20;
  const R = 190;
  const kol = 132; // titik dua
  const nilaiX = 136;
  const nilaiW = 50;

  doc.setLineWidth(0.5);
  doc.rect(12, 14, 186, 200);

  if (logo) doc.addImage(logo, "JPEG", L - 2, 18, 11, 11);
  doc.setFillColor(...WARNA_JUDUL);
  doc.rect(L + 12, 19, R - L - 12, 12, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(JUDUL, (L + 12 + R) / 2, 25, { align: "center" });
  const lebarJudul = doc.getTextWidth(JUDUL);
  doc.setLineWidth(0.3);
  doc.line((L + 12 + R) / 2 - lebarJudul / 2, 26, (L + 12 + R) / 2 + lebarJudul / 2, 26);
  doc.setFontSize(8);
  doc.text(SUBJUDUL, (L + 12 + R) / 2, 29.5, { align: "center" });

  let y = 41;
  // data debitur
  doc.setFontSize(9.5);
  const info = [
    ["Nama Tertanggung", d.nama || "-"],
    ["No. Rekening", d.rekening || "-"],
    ["Nomor PK", d.nomorPk || "-"],
  ];
  if (unitLabel) info.push(["Unit", unitLabel]);
  info.forEach(([k, v]) => {
    doc.setFont("helvetica", "normal");
    doc.text(k, L + 12, y);
    doc.text(":", L + 50, y);
    doc.setFont("helvetica", "bold");
    doc.text(doc.splitTextToSize(String(v), R - L - 56)[0], L + 53, y);
    y += 5.5;
  });
  doc.setDrawColor(180);
  doc.setLineWidth(0.2);
  doc.line(L + 12, y - 2, R, y - 2);
  doc.setDrawColor(0);
  y += 6;

  const baris = (label, nilai, opsi = {}) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(label, L + 12, y);
    doc.text(":", kol, y);
    if (opsi.hijau) {
      doc.setFillColor(...WARNA_ISIAN);
      doc.rect(nilaiX - 1, y - 4.6, nilaiW + 1, 6.4, "F");
    }
    if (opsi.bold) doc.setFont("helvetica", "bold");
    doc.text(String(nilai ?? ""), opsi.tengah ? nilaiX + nilaiW / 2 : nilaiX + nilaiW - 1, y, { align: opsi.tengah ? "center" : "right" });
    if (opsi.merah) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(255, 0, 0);
      doc.text(opsi.merah, R, y + 4.5, { align: "right" });
      doc.setTextColor(0);
    }
    y += opsi.jarak || 6.4;
  };

  baris("Nilai Pertanggungan (Rupiah)", ribuan(d.nilaiPertanggungan), { hijau: true });
  baris("Tanggal Lahir Tertanggung", tanggalExcel(d.tanggalLahir), { hijau: true });
  baris("Jangka Waktu Pertanggungan (Bulan)", d.jangkaWaktu, { hijau: true });
  baris("Tanggal Mulai Asuransi", tanggalExcel(d.tanggalMulai), { hijau: true });
  baris("Tanggal Akhir Asuransi", tanggalExcel(m.akhir), { jarak: 16 });
  baris("Usia Tertanggung Pada Saat Mulai Asuransi (Tahun)", m.usia ?? "", { tengah: true, merah: m.peringatanUsia, jarak: 16 });
  baris("Tarif Premi (%)", m.tarifTeks, { tengah: true });
  baris("Premi", m.premiTeks, { bold: true, jarak: 9 });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Catatan:", L + 12, y);
  y += 4.2;
  CATATAN.forEach((c) => {
    doc.text(c, L + 12, y);
    y += 4.2;
  });
  doc.setLineWidth(0.8);
  doc.line(L + 12, y - 2.6, nilaiX - 6, y - 2.6);
  y += 7;

  // keterangan premi default
  doc.setFillColor(245, 245, 245);
  const ket = doc.splitTextToSize(m.ketDefault, R - L - 24);
  const tinggi = 11 + ket.length * 4.4;
  doc.rect(L + 12, y - 4.5, R - L - 12, tinggi, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("Keterangan Premi", L + 15, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(ket, L + 15, y + 4.8);
  if (m.manual) doc.setTextColor(192, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.text(m.ketStatus, L + 15, y + 4.8 + ket.length * 4.4);
  doc.setTextColor(0);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(110);
  doc.text(`Tanggal Dibuat ${waktuDibuat()}`, L + 12, 208);
  doc.text("Versi kalkulator 2.1", R, 208, { align: "right" });
  doc.setTextColor(0);

  return doc.output("blob");
}
