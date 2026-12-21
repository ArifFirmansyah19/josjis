import { cabangUnit, cariUnit, nomorUnit } from "@/lib/unit";
// BAST User ID dan Password (PDF dan Word)

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jum’at", "Sabtu"];

export const PREFIX_DEFAULT = "NRF.R02.JBI.UM.JKK";

// "KCP Kuamang Kuning Unit 1" — nama cabang & nomor unit dari Master Data > Unit
export const UNIT_KERJA = new Proxy(
  {},
  {
    get: (_, kode) => {
      if (kode === "CABANG") return cabangUnit();
      const n = nomorUnit(cariUnit(kode)?.value || kode);
      return `${cabangUnit(kode)}${n ? ` Unit ${n}` : ""}`;
    },
  },
);

export function tanggalPanjang(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : "";
}

export function namaHari(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "";
  return HARI[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
}

export const titleName = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/(^|[\s.'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .trim();

export function nomorSurat(f) {
  if (f.nomorManual && String(f.nomorManualText || "").trim()) return String(f.nomorManualText).trim();
  const tahun = String(f.tanggal || "").slice(0, 4);
  return `${f.prefix || PREFIX_DEFAULT}/${String(f.nomor || "").trim() || "             "}/${tahun}`;
}

// "KCP Kuamang Kuning Unit 2" -> "KCP Kuamang Kuning di unit 2"
export function lokasiPihak(unitKerja) {
  const u = String(unitKerja || "").trim();
  const m = /^(.*?)\s+unit\s+(\d+)$/i.exec(u);
  return m ? `${m[1]} di unit ${m[2]}` : u || "KCP Kuamang Kuning";
}

export const JENIS_USER = [
  { value: "BDS", label: "BDS (Branch Delivery System)" },
  { value: "LOS", label: "LOS Smile" },
  { value: "LMAP", label: "LMAP" },
  { value: "DMS", label: "DMS" },
  { value: "LAINNYA", label: "Lainnya (ketik sendiri)" },
];

export const userLabel = (u) =>
  u.jenis === "LAINNYA" ? String(u.jenisLain || "").trim() || "...." : JENIS_USER.find((j) => j.value === u.jenis)?.label || u.jenis;

// password apa pun yang diketik ditampilkan sebagai bintang
export const sensor = (v) => "*".repeat(String(v || "").length);

export const daftarUser = (f) =>
  (f.users || []).map((u) => ({ judul: `USER ID ${userLabel(u)}`, id: u.userId || "", akses: u.akses || "", pass: sensor(u.password) }));

export function isian(f) {
  return {
    NOMOR: nomorSurat(f),
    HARI: namaHari(f.tanggal),
    TANGGAL: tanggalPanjang(f.tanggal),
    P1_NAMA: f.p1.nama,
    P1_NIP: f.p1.nip,
    P1_JABATAN: f.p1.jabatan,
    P1_UNIT: f.p1.unit,
    P1_LOKASI: lokasiPihak(f.p1.unit),
    P2_NAMA: f.p2.nama,
    P2_NIP: f.p2.nip,
    P2_JABATAN: f.p2.jabatan,
    P2_UNIT: f.p2.unit,
    TMT: tanggalPanjang(f.tmt) || "................",
  };
}

export const TEKS = {
  judul: "BERITA ACARA SERAH TERIMA USER ID DAN PASSWORD",
  tempat:
    "bertempat di PT BANK MANDIRI (Persero) Tbk. KCP Jambi Kuamang Kuning Jl. Batanghari SPA Kuamang Kuning Desa Purwasari Kec. Pelepat Ilir Kab. Bungo Provinsi Jambi, yang bertandatangan di bawah ini:",
  para: "Para pihak dalam kedudukannya masing-masing seperti tersebut di atas, terlebih dahulu menerangkan sebagai berikut:",
  sehubungan: "Sehubungan dengan hal tersebut di atas, maka dengan ini PIHAK PERTAMA menyerahkan:",
  beserta:
    "Beserta tanggung jawab penggunaan User-ID kepada PIHAK KEDUA sebagaimana PIHAK KEDUA menerima penyerahan User-ID dan segala tanggung jawab tersebut dari PIHAK PERTAMA.",
  selain: "Selain hal tersebut di atas, dengan adanya penyerahan tersebut, maka PIHAK KEDUA terikat atas kewajiban-kewajiban sbb.:",
  kewajiban: [
    "PIHAK KEDUA bertanggung jawab untuk melaporkan kepada pejabat yang berwenang bilamana PIHAK KEDUA menemukan indikasi adanya kejahatan terhadap keamanan data.",
    "PIHAK KEDUA dilarang untuk melaksanakan transaksi di luar kewenangan yang diberikan tanpa mendapat persetujuan dari pejabat yang berwenang.",
    "PIHAK KEDUA bertanggung jawab atas kerahasiaan segala data nasabah dan data internal bank.",
    "PIHAK KEDUA dilarang untuk menggandakan (membuat duplikat) dan atau dengan sengaja merusak suatu data program atau peralatan komputer.",
  ],
  demikian:
    "Demikian Berita Acara Serah Terima ini dibuat dan ditandatangani bersama oleh kedua belah pihak dan untuk dapat dipergunakan sebagaimana mestinya.",
};

export const poinSatu = (x) =>
  `Pihak Pertama tidak lagi menjadi ${x.P1_JABATAN || "...."} di PT BANK MANDIRI (Persero) Tbk ${x.P1_LOKASI} terhitung mulai tanggal ${x.TMT}.`;
export const poinDua = (x) =>
  `Pihak Kedua telah ditunjuk sebagai penanggung jawab sementara terhadap User ID yang diserahkan terhitung mulai tanggal ${x.TMT}`;

/* ---------------- PDF ---------------- */

export async function buatPdfBastUser(f) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const x = isian(f);
  const L = 20;
  const R = 190;
  const W = R - L;
  const LH = 4.6;
  let y = 20;

  const para = (teks, kiri = L, lebar = W, opsi = {}) => {
    doc.setFont("times", opsi.bold ? "bold" : "normal");
    doc.setFontSize(opsi.size || 10.5);
    const baris = doc.splitTextToSize(teks, lebar);
    doc.text(baris, kiri, y, { align: opsi.align || "justify", maxWidth: lebar });
    y += baris.length * LH;
  };

  // judul
  doc.setFont("times", "bold");
  doc.setFontSize(12.5);
  doc.text(TEKS.judul, 105, y, { align: "center" });
  const lj = doc.getTextWidth(TEKS.judul);
  doc.setLineWidth(0.3);
  doc.line(105 - lj / 2, y + 0.8, 105 + lj / 2, y + 0.8);
  y += 4.6;
  doc.setFontSize(10);
  doc.text(x.NOMOR, 105, y, { align: "center" });
  y += 9;

  para(`Pada hari ini, hari ${x.HARI || "...."} tanggal ${x.TANGGAL || "...."}, ${TEKS.tempat}`);
  y += LH;

  const pihak = (no, p, sebutan) => {
    doc.setFont("times", "normal");
    doc.setFontSize(10.5);
    doc.text(`${no}.`, L + 6, y);
    [
      ["Nama", p.nama, true],
      ["NIP", p.nip],
      ["Jabatan", p.jabatan],
      ["Unit Kerja", p.unit],
    ].forEach(([k, v, tebal]) => {
      doc.setFont("times", "normal");
      doc.text(k, L + 13, y);
      doc.text(":", L + 39, y);
      doc.setFont("times", tebal ? "bold" : "normal");
      doc.text(String(v || ""), L + 41, y);
      y += LH;
    });
    doc.setFont("times", "normal");
    doc.text(`selanjutnya disebut ${sebutan};`, L + 13, y);
    y += LH * 2;
  };
  pihak(1, f.p1, "PIHAK PERTAMA");
  pihak(2, f.p2, "PIHAK KEDUA");

  para(TEKS.para);
  [poinSatu(x), poinDua(x)].forEach((t, i) => {
    doc.setFont("times", "normal");
    doc.text(`${i + 1}.`, L + 6, y);
    para(t, L + 12, W - 12);
  });
  para(TEKS.sehubungan);
  y += 1.5;

  // tabel user id: jumlah kolom mengikuti jumlah user yang diserahkan
  const users = daftarUser(f);
  if (users.length) {
    const n = users.length;
    const tw = n === 1 ? 70 : n === 2 ? 130 : W;
    const tx = 105 - tw / 2;
    const kol = tw / n;
    const fs = n >= 4 ? 8 : n === 3 ? 9 : 10;
    doc.setFontSize(fs);
    doc.setFont("times", "normal");
    const judul = users.map((u) => doc.splitTextToSize(u.judul, kol - 3));
    const th = Math.max(...judul.map((j) => j.length)) * 4 + 2.4;
    const isiH = 17;
    doc.setLineWidth(0.25);
    doc.rect(tx, y, tw, th + isiH);
    doc.line(tx, y + th, tx + tw, y + th);
    for (let i = 1; i < n; i += 1) doc.line(tx + kol * i, y, tx + kol * i, y + th + isiH);
    users.forEach((u, i) => {
      const cx = tx + kol * i;
      doc.setFont("times", "normal");
      doc.text(judul[i], cx + kol / 2, y + 4.2, { align: "center" });
      doc.setFont("times", "normal");
      const lebarLabel = doc.getTextWidth("Password awal") + 1.2;
      [
        ["User Id", u.id],
        ["Akses Level", u.akses],
        ["Password awal", u.pass],
      ].forEach(([k, v], j) => {
        const yy = y + th + 4.6 + j * 4.8;
        doc.setFont("times", "normal");
        doc.text(k, cx + 2, yy);
        doc.text(":", cx + 2 + lebarLabel, yy);
        doc.setFont("times", "bold");
        doc.text(doc.splitTextToSize(String(v || ""), kol - lebarLabel - 5)[0] || "", cx + 4 + lebarLabel, yy);
      });
    });
    y += th + isiH + 5;
  }

  para(TEKS.beserta);
  para(TEKS.selain);
  TEKS.kewajiban.forEach((t, i) => {
    doc.setFont("times", "normal");
    doc.text(`${i + 1}.`, L + 6, y);
    para(t, L + 12, W - 12);
  });
  y += LH;
  para(TEKS.demikian);

  // tanda tangan
  y += LH * 3;
  const kiri = L + 8;
  const kanan = 140;
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  doc.text("Yang menyerahkan,", kiri, y);
  doc.text("Yang menerima,", kanan, y);
  doc.text("PIHAK PERTAMA", kiri, y + LH);
  doc.text("PIHAK KEDUA", kanan, y + LH);
  y += LH + 24;
  doc.setFont("times", "bold");
  [
    [kiri, f.p1],
    [kanan, f.p2],
  ].forEach(([px, p]) => {
    const n = String(p.nama || "");
    doc.text(n, px, y);
    doc.line(px, y + 0.7, px + doc.getTextWidth(n), y + 0.7);
  });
  doc.setFont("times", "normal");
  doc.text(String(f.p1.jabatan || ""), kiri, y + LH);
  doc.text(String(f.p2.jabatan || ""), kanan, y + LH);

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

// tabel Word: satu kolom per user yang diserahkan
function tabelUserXml(f) {
  const users = daftarUser(f);
  if (!users.length) return '<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr></w:p>';
  const n = users.length;
  const total = n === 1 ? 4200 : n === 2 ? 6930 : 9300;
  const kol = Math.floor(total / n);
  const sz = n >= 4 ? 17 : 20;
  const rpr = (b) => `<w:rPr>${b ? "<w:b/>" : ""}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>`;
  const run = (t, b) => `<w:r>${rpr(b)}<w:t xml:space="preserve">${xmlEscape(t)}</w:t></w:r>`;
  const tab = `<w:r>${rpr(false)}<w:tab/></w:r>`;
  const batas =
    '<w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:start w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:end w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tcBorders>';
  const tabStop = Math.min(1450, Math.floor(kol * 0.45));
  const p = (isi, jc = "start") =>
    `<w:p><w:pPr><w:pStyle w:val="Normal"/><w:tabs><w:tab w:val="left" w:pos="${tabStop}"/></w:tabs><w:jc w:val="${jc}"/>${rpr(false)}</w:pPr>${isi}</w:p>`;
  const sel = (isi) => `<w:tc><w:tcPr><w:tcW w:w="${kol}" w:type="dxa"/>${batas}</w:tcPr>${isi}</w:tc>`;
  const header = users.map((u) => sel(p(run(u.judul, false), "center"))).join("");
  const body = users
    .map((u) =>
      sel(
        [
          ["User Id", u.id],
          ["Akses Level", u.akses],
          ["Password awal", u.pass],
        ]
          .map(([k, v]) => p(run(k, false) + tab + run(": ", false) + run(v, true)))
          .join(""),
      ),
    )
    .join("");
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${kol * n}" w:type="dxa"/><w:jc w:val="center"/>` +
    '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:start w:w="80" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:end w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    `<w:tblGrid>${users.map(() => `<w:gridCol w:w="${kol}"/>`).join("")}</w:tblGrid>` +
    `<w:tr>${header}</w:tr><w:tr>${body}</w:tr></w:tbl>`
  );
}

export async function buatDocxBastUser(f) {
  const JSZip = (await import("jszip")).default;
  const res = await fetch("/templates/surat/bast-user.docx", { cache: "no-store" });
  if (!res.ok) throw new Error("Template BAST User ID tidak ditemukan.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const x = isian(f);
  let xml = await zip.file("word/document.xml").async("string");
  xml = xml.replace("<w:tbl>{{TABEL_USER}}</w:tbl>", tabelUserXml(f));
  xml = xml.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => (k in x ? xmlEscape(x[k]) : m));
  zip.file("word/document.xml", xml);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    compression: "DEFLATE",
  });
}

export function namaFile(f, ext) {
  const n = String(f.p1.nama || "Pegawai").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim();
  return `BAST User ID ${n}.${ext}`;
}
