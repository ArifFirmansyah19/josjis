/*
 * PDF "Surat Permintaan dan Pernyataan Kesehatan" AII MAGI, mengikuti template
 * FORM ORDER MANUAL STANDAR DSG - MIKRO KUMKUR. Letak semua garis, kotak, dan teks diambil
 * dari template itu (mm, kertas A4). Huruf Carlito berukuran sama dengan Calibri; berkas
 * "-latin" hanya berisi huruf Latin supaya ringan di HP (20 KB, aslinya 650 KB).
 */
const BIRU = [180, 197, 231];
const HIJAU = [111, 172, 70];

let fontCache = null;
async function muatFont() {
  if (fontCache) return fontCache;
  const ambil = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Huruf formulir gagal dimuat. Periksa koneksi internet.");
    const buf = new Uint8Array(await res.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const [biasa, tebal] = await Promise.all([ambil("/fonts/Carlito-Regular-latin.ttf"), ambil("/fonts/Carlito-Bold-latin.ttf")]);
  fontCache = { biasa, tebal };
  return fontCache;
}

export const PERTANYAAN_KESEHATAN = [
  "Apakah Anda pernah merasakan gejala apa pun, terdiagnosis, menjalani pemeriksaan, dan/atau berniat menjalani pemeriksaan gangguan jantung, paru-paru, peredaran darah, tekanan darah tinggi, stroke, diabetes, ginjal, liver, kelainan saraf, infeksi HIV atau AIDS, hepatitis B atau C, kanker, melanoma, tumor, atau pertumbuhan jaringan abnormal?",
  "Dalam 5 tahun terakhir, apakah Anda pernah mendapat pengobatan atau perawatan atau dioperasi atau dirawat inap di rumah sakit selama lebih dari 7 (tujuh) hari berturut-turut?",
  "Dalam 5 tahun terakhir, apakah Anda pernah mendapatkan hasil tes kesehatan* yang tidak normal, atau Anda sedang menunggu hasil pemeriksaan tersebut?",
];

/**
 * d: isian siap cetak (semua teks): cabang, kode, aplikasi, nama, nik, kelamin ("L"/"P"), tempatLahir,
 * lahir [tgl, bln, thn], usia, alamat, kantor, telepon, handphone, email, profesi, profesiLainnya, jabatan,
 * jenisKredit, tenor [tahun, bulan], kredit, mulai [tgl, bln, thn], kesehatan ["YA"|"TIDAK"|""],
 * tempatTtd, tanggalTtd, petugas. Yang kosong dibiarkan sebagai garis isian.
 */
export async function buatPdfMagi(d) {
  const [{ jsPDF }, font] = await Promise.all([import("jspdf"), muatFont()]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  doc.addFileToVFS("Carlito-Regular.ttf", font.biasa);
  doc.addFont("Carlito-Regular.ttf", "Carlito", "normal");
  doc.addFileToVFS("Carlito-Bold.ttf", font.tebal);
  doc.addFont("Carlito-Bold.ttf", "Carlito", "bold");
  doc.setProperties({ title: `Formulir AII MAGI ${d.nama || ""}`.trim() });

  const tulis = (teks, x, y, { size = 8, tebal = false, rata = "left" } = {}) => {
    doc.setFont("Carlito", tebal ? "bold" : "normal");
    doc.setFontSize(size);
    doc.text(String(teks ?? ""), x, y, { align: rata });
  };
  // isian panjang dikecilkan sampai muat satu baris, lalu dipecah menjadi dua baris
  const isi = (teks, x, y, lebar, { size = 9, rata = "left" } = {}) => {
    const t = String(teks ?? "").trim();
    if (!t) return;
    doc.setFont("Carlito", "bold");
    for (let s = size; s >= 7; s -= 0.5) {
      doc.setFontSize(s);
      if (doc.getTextWidth(t) <= lebar) {
        doc.text(t, x, y, { align: rata });
        return;
      }
    }
    doc.splitTextToSize(t, lebar)
      .slice(0, 2)
      .forEach((baris, i) => doc.text(baris, x, y - 1.2 + i * 2.6, { align: rata }));
  };
  const garis = (x1, y1, x2, y2 = y1, tebal = 0.2) => {
    doc.setLineWidth(tebal);
    doc.line(x1, y1, x2, y2);
  };
  const centang = (x, y, w, h) => {
    doc.setDrawColor(0);
    doc.setLineWidth(0.7);
    const t = Math.min(w, h);
    const cx = x + w / 2;
    const cy = y + h / 2;
    doc.line(cx - t * 0.35, cy, cx - t * 0.08, cy + t * 0.28);
    doc.line(cx - t * 0.08, cy + t * 0.28, cx + t * 0.4, cy - t * 0.32);
  };
  const kotak = (x, y, w, h, pilih, warna = [0, 0, 0]) => {
    doc.setDrawColor(...warna);
    doc.setLineWidth(0.35);
    doc.rect(x, y, w, h);
    if (pilih) centang(x, y, w, h);
    doc.setDrawColor(0);
  };
  const bagian = (judul, y) => {
    doc.setFillColor(...BIRU);
    doc.rect(4.2, y, 199.9, 6.4, "F");
    garis(4.2, y, 204.1);
    garis(4.2, y + 6.4, 204.1);
    tulis(judul, 6.2, y + 4.4, { size: 10, tebal: true });
  };
  // "15 / 03 / 1980" di atas tiga garis isian
  const tanggal = (nilai, ruas, y) =>
    ruas.forEach(([x1, x2], i) => {
      garis(x1, y + 0.7, x2);
      isi(nilai?.[i], (x1 + x2) / 2, y, x2 - x1, { rata: "center" });
      tulis(i < 2 ? "/" : "/ (tgl/bln/thn)", x2 + 0.15, y);
    });

  doc.setTextColor(0);
  doc.setDrawColor(0);

  /* ---------- kepala ---------- */
  tulis("CABANG KOTA :", 6.2, 9, { tebal: true });
  isi(d.cabang, 28, 9, 54);
  garis(27, 9.8, 83);
  tulis("KODE CABANG :", 6.2, 15.6, { tebal: true });
  isi(d.kode, 28, 15.6, 54);
  garis(27, 16.4, 83);
  tulis("SURAT PERMINTAAN DAN PERNYATAAN KESEHATAN", 6.2, 24.6, { size: 16, tebal: true });
  tulis("ASURANSI KUMPULAN KEMATIAN BERJANGKA", 6.2, 29.4, { size: 10, tebal: true });
  tulis("NO APLIKASI :", 147, 29.4, { tebal: true });
  isi(d.aplikasi, 164.5, 29.4, 38.5);

  /* ---------- I ---------- */
  bagian("I. DATA PRIBADI (Lampirkan Fotokopi KTP/Paspor)", 31);
  const label = (teks, y) => {
    tulis(teks, 6, y);
    tulis(":", 51.9, y);
  };
  label("1. Nama Lengkap (sesuai kartu", 41);
  tulis("identitas)", 9, 44);
  isi(d.nama, 56, 41, 146);
  garis(55, 41.9, 204.1);
  label("2. No. KTP/Paspor", 49.4);
  isi(d.nik, 56, 49.4, 63);
  garis(55, 50.1, 120.3);
  tulis("Jenis Kelamin", 164.7, 49.4);
  tulis(":", 187.5, 49.4);
  garis(188.5, 50.1, 194.6);
  isi(d.kelamin, 191.5, 49.4, 6, { rata: "center" });
  tulis("(L/P)", 195.2, 49.4);
  label("3. Tempat/Tgl lahir", 54.7);
  garis(55, 55.4, 76.8);
  isi(d.tempatLahir, 56, 54.7, 20.5);
  tulis(",", 76.9, 54.7);
  tanggal(d.lahir, [[78.2, 84.3], [85.6, 92.2], [93.5, 103.2]], 54.7);
  tulis("Usia", 164.7, 54.7);
  tulis(":", 187.5, 54.7);
  garis(188.5, 55.4, 194.6);
  isi(d.usia, 191.5, 54.7, 6, { rata: "center" });
  tulis("tahun", 195.2, 54.7);
  label("4. Alamat Rumah", 60);
  isi(d.alamat, 55, 60, 148);
  label("5. Nama/Alamat Kantor", 65.3);
  isi(d.kantor, 55, 65.3, 148);
  label("6. No. Telp", 70.6);
  garis(55, 71.3, 94.6);
  isi(d.telepon, 56, 70.6, 38);
  tulis("No. handphone", 95.4, 70.6);
  garis(115.5, 71.3, 146);
  isi(d.handphone, 116.5, 70.6, 29);
  tulis("Alamat email :", 147.2, 70.6);
  isi(d.email, 166, 70.6, 37);
  label("7. Jenis Profesi", 77);
  [
    ["PNS/BUMN", 57.1, 74.2, 65.3],
    ["Swasta/Wiraswasta", 97.3, 74.2, 103.8],
    ["Lainnya", 137.4, 74.2, 144.1],
    ["TNI/Polri", 57.1, 80.6, 65.3],
    ["Profesional", 97.3, 80.6, 103.8],
  ].forEach(([nama, x, y, xt]) => {
    const pilih = d.profesi === nama;
    kotak(x, y, 4.8, 3.8, pilih, HIJAU);
    if (nama === "Lainnya" && pilih && d.profesiLainnya) {
      tulis("Lainnya:", xt, y + 2.8);
      isi(d.profesiLainnya, xt + 12.5, y + 2.8, 46);
    } else tulis(nama === "Lainnya" ? "Lainnya……………………..." : nama, xt, y + 2.8);
  });
  label("8. Jabatan", 88.2);
  isi(d.jabatan, 56, 87.8, 146);
  garis(55, 88.6, 204.1);

  /* ---------- II ---------- */
  bagian("II. DATA PERTANGGUNGAN", 90.4);
  label("1. Jenis Kredit", 100.1);
  isi(d.jenisKredit, 55, 100.1, 70);
  label("2. Jangka Waktu", 105.5);
  garis(53.5, 106.2, 63.2);
  isi(d.tenor?.[0], 58.3, 105.5, 9, { rata: "center" });
  tulis("tahun", 63.6, 105.5);
  garis(71.5, 106.2, 79.5);
  isi(d.tenor?.[1], 75.5, 105.5, 7.5, { rata: "center" });
  tulis("bulan", 80, 105.5);
  tulis("Jumlah Kredit Awal : Rp.", 133.7, 105.5);
  isi(d.kredit, 166, 105.5, 37);
  label("3. Tanggal Mulai Pertanggungan", 110.8);
  tanggal(d.mulai, [[53.5, 60.4], [61.8, 68.4], [69.8, 79.2]], 110.8);
  label("4. Uang Pertanggungan", 115.5);
  tulis("Sesuai dengan nilai Sisa Pinjaman Pokok pada saat Tertanggung mengalami risiko meninggal dunia.", 53.5, 115.5);

  /* ---------- III ---------- */
  bagian("III. PERTANYAAN KESEHATAN (Wajib diisi oleh Tertanggung)", 118);
  tulis("Ya", 155.9, 128, { tebal: true, rata: "center" });
  tulis("Tidak", 191.2, 128, { tebal: true, rata: "center" });
  [133.4, 149.2, 157.4].forEach((y, i) => {
    tulis(`${i + 1}.`, 7.8, y);
    doc.setFontSize(8);
    doc.splitTextToSize(PERTANYAAN_KESEHATAN[i], 121).forEach((baris, n) => tulis(baris, 14.1, y + n * 3.45));
  });
  tulis("*Tes kesehatan misalnya tes darah, tes urine, USG, biopsi, dll.", 14.1, 164.2, { size: 7 });
  [135.8, 147.1, 158.4].forEach((y, i) => {
    kotak(150.3, y, 11.2, 5.4, d.kesehatan?.[i] === "YA");
    kotak(185.7, y, 11.2, 5.4, d.kesehatan?.[i] === "TIDAK");
  });
  doc.setLineWidth(0.2);
  doc.rect(8.1, 167.7, 126.6, 12.1);
  tulis("Asuransi hanya akan memproses jika semua jawaban dari pernyataan kesehatan jawabannya", 10.9, 172.6, { size: 9 });
  tulis("adalah “TIDAK”", 10.9, 176.8, { size: 9 });

  /* ---------- IV ---------- */
  bagian("IV. PERNYATAAN", 183.1);
  doc.setFont("Carlito", "normal");
  doc.setFontSize(8);
  doc.text(
    "Saya telah membaca, mengerti, menjawab dan mengisi pertanyaan-pertanyaan tersebut di atas dengan sebenar-benarnya, lengkap dan sesuai dengan keadaan yang sebenarnya. Saya mengetahui bahwa jika terdapat sesuatu hal yang tidak sesuai dengan keadaan yang sebenarnya, maka PT AXA Insurance Indonesia berhak membatalkan pertanggungan atau menolak membayar uang pertanggungan.",
    6.2,
    194.2,
    { maxWidth: 196, align: "justify", lineHeightFactor: 1.22 },
  );
  tulis("Ditandatangani di", 106.6, 206.5);
  garis(129.5, 207.2, 161.8);
  isi(d.tempatTtd, 145.6, 206.5, 31.5, { rata: "center" });
  tulis(",", 162, 206.5);
  isi(d.tanggalTtd, 164, 206.5, 38);
  tulis("Petugas/Pegawai", 33, 213.2, { rata: "center" });
  tulis("Calon Tertanggung", 171.8, 213.2, { rata: "center" });
  const ttd = (nama, x) => {
    if (!nama) return tulis("(Nama Lengkap dan Tanda Tangan)", x, 230.5, { rata: "center" });
    doc.setFontSize(9);
    doc.setFont("Carlito", "bold");
    return isi(`(${nama})`, x, 230.5, 60, { rata: "center" });
  };
  ttd(d.petugas, 33);
  ttd(d.nama, 171.8);
  tulis("Catatan: Setiap koreksi penulisan atau pengisian wajib ditandatangani", 6.8, 237.3);

  doc.setLineWidth(0.2);
  doc.rect(4.2, 4.2, 199.9, 238.6);
  return doc.output("blob");
}
