// BAST Pengambilan Agunan (surat kuasa mengambil agunan di MBC): PDF dan Word
import { cabangUnit, cariUnit } from "@/lib/unit";
import { muatLogoMandiri } from "@/lib/logo-mandiri";

export const PREFIX_DEFAULT = "CSB.R02.JBI.JKK";

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const KOP = [
  "PT. Bank Mandiri (Persero) Tbk",
  "KCP Jambi Kuamang Kuning",
  "Jl. Batang Hari Kuamang Kuning I SP A",
  "Desa Purwosari – Pelepat Ilir",
  "Telp. (0747) 7326156",
  "Fax. (0747) 7326157",
  "Kab. Bungo",
];

export const KEPADA = [
  "Kepada Yth.",
  "PT. Bank Mandiri (Persero) Tbk",
  "Micro Business Cluster Jambi Bungo",
  "Jl. Jendral Sudirman No. 58 RT 03/01",
  "Kel. Pasir Putih Kec Rimbo Tengah – 37214",
  "Telp 0747 - 321603",
];

export const TEKS = {
  pembuka: "Saya yang bertanda tangan di bawah ini:",
  kuasa: "Memberikan Kuasa Kepada",
  isi: "Untuk mengambil agunan pending notaris, lunas, maupun debitur top up yang berada di Micro Business Cluster Jambi Bungo, Mohon bantuannya untuk mengeluarkan agunan tersebut.",
  demikian: "Demikian surat ini saya berikan untuk dipergunakan sebagaimana mestinya.",
  tempat: "Kuamang Kuning",
  hormat: "Hormat Saya,",
};

export function tanggalPanjang(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "";
}

export const titleName = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/(^|[\s.'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .trim();

/** "KCP Kuamang Kuning 2" dari Master Data > Unit; pegawai tanpa unit (cabang) -> "KCP Kuamang Kuning" */
export function unitKerja(kode) {
  const u = kode ? cariUnit(kode) : null;
  if (!u) return cabangUnit();
  return `KCP ${u.shortName || String(u.name || "").replace(/^\s*Jambi\s+/i, "")}`;
}

/** jabatan untuk surat: MKS ditulis SGP */
export const jabatanSurat = (j) => (/^\s*mks\s*$/i.test(String(j || "")) ? "SGP" : String(j || "").trim());

/** MBCM tidak dipakai di surat ini */
export const bukanMbcm = (p) => !/mbcm/i.test(`${p?.jabatan || ""} ${p?.jenis_pegawai || ""}`);

export function nomorSurat(f) {
  const tahun = String(f.tanggal || "").slice(0, 4);
  return `${String(f.prefix || PREFIX_DEFAULT).trim()}/${String(f.nomor || "").trim() || "        "}/${tahun}`;
}

export function isian(f) {
  return {
    NOMOR: nomorSurat(f),
    TANGGAL: tanggalPanjang(f.tanggal),
    P1_NAMA: f.p1.nama.trim(),
    P1_NIP: f.p1.nip.trim(),
    P1_UNIT: f.p1.unit.trim(),
    P1_JABATAN: f.p1.jabatan.trim(),
    P2_NAMA: f.p2.nama.trim(),
    P2_NIP: f.p2.nip.trim(),
    P2_UNIT: f.p2.unit.trim(),
    P2_JABATAN: f.p2.jabatan.trim(),
  };
}

/* ---------------- PDF ---------------- */

export async function buatPdfBastAmbil(f) {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), muatLogoMandiri()]);
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const x = isian(f);
  const L = 25.4;
  const W = 210 - L * 2;
  const LH = 5.2;

  // kop kanan: logo lalu alamat
  const lebarLogo = 34;
  const tinggiLogo = logo ? (lebarLogo * logo.h) / logo.w : 0;
  if (logo) doc.addImage(logo.url, "PNG", 140, 12, lebarLogo, tinggiLogo, undefined, "FAST");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  KOP.forEach((t, i) => doc.text(t, 140, 12 + tinggiLogo + 3.5 + i * 3));

  doc.setFont("times", "normal");
  doc.setFontSize(11);
  let y = 30;
  [
    ["Nomor", x.NOMOR],
    ["Tanggal", x.TANGGAL],
    ["Lampiran", "-"],
  ].forEach(([k, v]) => {
    doc.text(k, L, y);
    doc.text(`: ${v}`, L + 25, y);
    y += LH;
  });
  y = Math.max(y, 12 + tinggiLogo + 3.5 + KOP.length * 3) + 4;
  KEPADA.forEach((t) => {
    doc.text(t, L, y);
    y += LH;
  });
  y += LH;
  doc.text("Dengan Hormat,", L, y);
  y += LH * 2;

  const pihak = (judul, p) => {
    doc.text(judul, L, y);
    y += LH;
    [
      ["Nama Lengkap", p.nama],
      ["Nomor Pegawai", p.nip],
      ["Unit Kerja", p.unit],
      ["Pangkat / Jabatan", p.jabatan],
    ].forEach(([k, v]) => {
      doc.text(k, L, y);
      doc.text(`: ${v || ""}`, L + 37, y);
      y += LH;
    });
    y += LH;
  };
  pihak(TEKS.pembuka, { nama: x.P1_NAMA, nip: x.P1_NIP, unit: x.P1_UNIT, jabatan: x.P1_JABATAN });
  pihak(TEKS.kuasa, { nama: x.P2_NAMA, nip: x.P2_NIP, unit: x.P2_UNIT, jabatan: x.P2_JABATAN });

  const para = (t) => {
    const baris = doc.splitTextToSize(t, W);
    doc.text(baris, L, y, { align: "justify", maxWidth: W });
    y += baris.length * LH + LH;
  };
  para(TEKS.isi);
  para(TEKS.demikian);
  doc.text(`${TEKS.tempat}, ${x.TANGGAL}`, L, y);
  y += LH * 2;
  doc.text(TEKS.hormat, L, y);
  y += LH * 6;

  const kanan = L + 95;
  [
    [L, x.P1_NAMA, x.P1_JABATAN],
    [kanan, x.P2_NAMA, x.P2_JABATAN],
  ].forEach(([kx, nama, jab]) => {
    doc.setFont("times", "bold");
    const n = nama || "................................";
    doc.text(n, kx, y);
    doc.setLineWidth(0.25);
    doc.line(kx, y + 0.8, kx + doc.getTextWidth(n), y + 0.8);
    doc.setFont("times", "normal");
    doc.text(doc.splitTextToSize(jab || "", 70), kx, y + LH);
  });
  return doc.output("blob");
}

/* ---------------- Word ---------------- */

function xmlEscape(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function buatDocxBastAmbil(f) {
  const JSZip = (await import("jszip")).default;
  const res = await fetch("/templates/surat/bast-ambil-agunan.docx", { cache: "no-store" });
  if (!res.ok) throw new Error("Template BAST Pengambilan Agunan tidak ditemukan.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const x = isian(f);
  let xml = await zip.file("word/document.xml").async("string");
  xml = xml.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (k in x ? xmlEscape(x[k]) : m));
  zip.file("word/document.xml", xml);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
}

export function namaFile(f, ext) {
  const n = String(f.p2.nama || "Pegawai").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim();
  return `BAST Pengambilan Agunan ${n}.${ext}`;
}
