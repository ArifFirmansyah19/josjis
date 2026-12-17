// Surat Keterangan Lunas Kredit Normal (PDF)

import { muatLogoMandiri } from "@/lib/logo-mandiri";

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const PREFIX_DEFAULT = "R02.BR.JKK";

export const KOP = [
  "PT. Bank Mandiri (Persero) Tbk",
  "KCP MMU Jambi Kuamang Kuning",
  "Jl. Batang Hari Kuamang Kuning I SP.A",
  "Desa Purwosari – Pelepat Ilir",
  "Telp. (0747) 7326157",
  "Fax.   (0747) 7326156",
  "Kab Bungo",
];

export const TEKS = {
  perihal: "Perihal : Keterangan lunas atas fasilitas kredit saudara",
  pembuka:
    "Sehubungan dengan lunasnya fasilitas kredit yang saudara terima dari PT Bank Mandiri (Persero) Tbk. Branch Kuamang Kuning, sbb:",
  akhir1:
    "Surat keterangan ini sekaligus menyatakan bahwa segala hak dan kewajiban saudara terkait dengan fasilitas kredit sebagaimana tersebut di atas adalah telah berakhir.",
  akhir2:
    "Pada kesempatan ini kami mengucapkan terimakasih atas pilihan Saudara menjadi nasabah di PT Bank Mandiri (Persero) Tbk. KCP Jambi Kuamang Kuning dan kami tetap mengharapkan kerjasama saudara di kemudian hari.",
  akhir3: "Demikian kami sampaikan, terimakasih atas kerjasama Saudara selama ini.",
};

export function tanggalPanjang(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "";
}

// 1100102018675 -> 110-010201867-5
export function formatRekening(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length === 13) return `${d.slice(0, 3)}-${d.slice(3, 12)}-${d.slice(12)}`;
  return String(v || "").trim();
}

export function nomorSurat(s) {
  const tahun = s.tahun || String(s.tanggal || "").slice(0, 4);
  return `${s.prefix || PREFIX_DEFAULT}/${s.nomor_urut || "      "}/${tahun}`;
}

const tc = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/[\p{L}\p{N}]+/gu, (m) => (/^(rt|rw|ii|iii|iv|vi|vii|viii|ix)$/i.test(m) ? m.toUpperCase() : m.charAt(0).toUpperCase() + m.slice(1)));

export const ALAMAT_KOSONG = { jalan: "", rt: "", rw: "", desa: "", kec: "", kab: "" };

export function alamatDariPk(pk) {
  return {
    jalan: tc(pk?.alamat_jalan),
    rt: String(pk?.rt || "").trim(),
    rw: String(pk?.rw || "").trim(),
    desa: tc(pk?.alamat_desa_kelurahan),
    kec: tc(pk?.alamat_kecamatan),
    kab: tc(pk?.alamat_kabupaten),
  };
}

export const alamatTerisi = (a) => Object.values(a || {}).some((v) => String(v || "").trim());

// "Jl. Asahan RT. 40/001, Desa. Purwosari, Kec. Pelepat Ilir, Kab. Bungo"
export function alamatGabung(a) {
  const x = a || {};
  const bagian = [];
  const jalan = String(x.jalan || "").trim();
  const rt = String(x.rt || "").trim();
  const rw = String(x.rw || "").trim();
  let awal = jalan;
  if (rt || rw) awal = `${awal}${awal ? " " : ""}RT. ${rt || "-"}/${rw || "-"}`;
  if (awal) bagian.push(awal);
  const desa = String(x.desa || "").trim();
  if (desa) bagian.push(/^(desa|kel)/i.test(desa) ? desa : `Desa. ${desa}`);
  const kec = String(x.kec || "").trim();
  if (kec) bagian.push(/^kec/i.test(kec) ? kec : `Kec. ${kec}`);
  const kab = String(x.kab || "").trim();
  if (kab) bagian.push(/^(kab|kota)/i.test(kab) ? kab : `Kab. ${kab}`);
  return bagian.join(", ");
}

/* ---------------- PDF ---------------- */

export async function buatPdfSuratLunas(s) {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), muatLogoMandiri()]);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const L = 28;
  const R = 182;
  const W = R - L;
  const LH = 4.4;

  // kop kanan: logo di atas, alamat di bawahnya (tidak bertumpuk)
  const lebarLogo = 40;
  const tinggiLogo = logo ? (lebarLogo * logo.h) / logo.w : 0;
  if (logo) doc.addImage(logo.url, "PNG", R + 4 - lebarLogo, 10, lebarLogo, tinggiLogo, undefined, "FAST");
  const kopY = 10 + tinggiLogo + 3.2;
  doc.setFont("times", "bold");
  doc.setFontSize(6.5);
  KOP.forEach((t, i) => doc.text(t, R + 4, kopY + i * 2.6, { align: "right" }));

  // nomor, tanggal, lampiran
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  [
    ["No.", nomorSurat(s)],
    ["Tanggal", tanggalPanjang(s.tanggal)],
    ["Lampiran", "-"],
  ].forEach(([k, v], i) => {
    doc.text(k, L, 23 + i * 4);
    doc.text(`: ${v}`, L + 24, 23 + i * 4);
  });

  let y = 43;
  doc.setFont("helvetica", "bold");
  doc.text("Kepada Yth.", L, y);
  y += 4.6;
  doc.setFontSize(11.5);
  doc.text(String(s.nama || "").toUpperCase(), L, y);
  y += 4.8;
  doc.setFontSize(10.5);
  const alamat = doc.splitTextToSize(s.alamat || "", W);
  doc.text(alamat, L, y);
  y += alamat.length * 4.6 + 4;

  doc.setFontSize(10);
  doc.text(TEKS.perihal, L, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  const paragraf = (teks) => {
    const baris = doc.splitTextToSize(teks, W);
    doc.text(baris, L, y, { align: "justify", maxWidth: W, lineHeightFactor: 1.25 });
    y += baris.length * LH;
  };
  paragraf(TEKS.pembuka);
  y += LH;

  const data = [
    ["Nama debitur", String(s.nama || "").toUpperCase()],
    ["No. rekening", formatRekening(s.rekening)],
  ];
  if (String(s.nomor_pk || "").trim()) data.push(["Nomor PK", String(s.nomor_pk).trim()]);
  data.forEach(([k, v]) => {
    doc.text(k, L, y);
    doc.text(`: ${v}`, L + 37, y);
    y += LH;
  });
  y += LH * 0.6;

  // "Kami nyatakan telah LUNAS" dengan huruf K lebih besar
  doc.setFontSize(13);
  doc.text("K", L, y);
  let x = L + doc.getTextWidth("K");
  doc.setFontSize(10);
  doc.text("ami nyatakan telah ", x, y);
  x += doc.getTextWidth("ami nyatakan telah ");
  doc.setFont("helvetica", "bold");
  doc.text("LUNAS", x, y);
  doc.setFont("helvetica", "normal");
  y += LH;

  paragraf(TEKS.akhir1);
  paragraf(TEKS.akhir2);
  paragraf(TEKS.akhir3);

  y += LH * 2.2;
  doc.setFont("helvetica", "bold");
  doc.text("PT BANK MANDIRI (Persero) Tbk.", L, y);
  doc.text("Branch Kuamang Kuning", L, y + LH);
  y += LH + 24;
  const ttd = String(s.ttd_nama || "").toUpperCase();
  doc.text(ttd, L, y);
  doc.setLineWidth(0.25);
  doc.line(L, y + 0.7, L + doc.getTextWidth(ttd), y + 0.7);
  doc.text(s.ttd_jabatan || "", L, y + LH);

  return doc.output("blob");
}

export function namaFile(s) {
  const nama = String(s.nama || "Debitur").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim();
  return `Surat Lunas ${nama}${s.nomor_urut ? ` ${s.nomor_urut}-${s.tahun}` : ""}.pdf`;
}
