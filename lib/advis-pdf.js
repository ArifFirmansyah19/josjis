// pdf-lib baru dimuat saat PDF dibuat, supaya halaman advis cepat terbuka
let PDFDocument;
let StandardFonts;
let BLACK;
async function muatPdfLib() {
  if (PDFDocument) return;
  const lib = await import("pdf-lib");
  StandardFonts = lib.StandardFonts;
  BLACK = lib.rgb(0, 0, 0);
  PDFDocument = lib.PDFDocument;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;

const DETAIL_X = 57;
const DETAIL_WIDTH = 480;
const DETAIL_SIZE = 11;
const DETAIL_LINE_HEIGHT = 15;
const DETAIL_DEFAULT_TOP = 220;
// batas bawah keterangan: di atas tulisan TERBILANG pada formulir
const DETAIL_BOTTOM = 305;
const DETAIL_MIN_TOP = 120;
const DETAIL_GAP = 2;

function drawText(page, text, x, top, font, size, options = {}) {
  const value = String(text ?? "");
  if (!value) return;

  page.drawText(value, {
    x,
    y: PAGE_HEIGHT - top - size,
    font,
    size,
    color: options.color || BLACK,
  });
}

function fitText(text, font, preferredSize, maxWidth, minSize = 7) {
  let size = preferredSize;

  while (
    size > minSize &&
    font.widthOfTextAtSize(String(text), size) > maxWidth
  ) {
    size -= 0.25;
  }

  return size;
}

function drawFit(page, text, x, top, maxWidth, font, preferredSize = 11) {
  const value = String(text ?? "");
  const size = fitText(value, font, preferredSize, maxWidth);

  drawText(page, value, x, top, font, size);

  return size;
}

function wrapText(text, font, size, maxWidth) {
  const words = String(text ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;

    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);

      // Menangani kata yang lebih panjang dari lebar halaman.
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        let part = "";

        for (const character of word) {
          const candidatePart = part + character;

          if (part && font.widthOfTextAtSize(candidatePart, size) > maxWidth) {
            lines.push(part);
            part = character;
          } else {
            part = candidatePart;
          }
        }

        current = part;
      } else {
        current = word;
      }
    }
  }

  if (current) lines.push(current);

  return lines;
}

function drawWrapped(
  page,
  text,
  x,
  top,
  maxWidth,
  font,
  size,
  lineHeight,
  maxBottom,
) {
  const lines = wrapText(text, font, size, maxWidth);
  let currentTop = top;

  for (const line of lines) {
    if (currentTop + lineHeight > maxBottom) {
      throw new Error(
        "Keterangan terlalu panjang untuk area Advis. Periksa kembali isi keterangan.",
      );
    }

    drawFit(page, line, x, currentTop, maxWidth, font, size);
    currentTop += lineHeight;
  }

  return currentTop;
}

/**
 * Menghitung tinggi aktual keterangan berdasarkan hasil wrapping PDF.
 * Setiap elemen array merupakan kelompok baris tersendiri.
 */
function getStackedHeight(
  lines,
  font,
  size,
  maxWidth,
  lineHeight,
  gap = DETAIL_GAP,
) {
  let totalHeight = 0;
  let groupCount = 0;
  let renderedLineCount = 0;

  for (const line of lines) {
    if (!String(line ?? "").trim()) continue;

    const wrappedLines = wrapText(line, font, size, maxWidth);

    if (!wrappedLines.length) continue;

    totalHeight += wrappedLines.length * lineHeight;
    renderedLineCount += wrappedLines.length;
    groupCount += 1;
  }

  if (groupCount > 0) {
    totalHeight += groupCount * gap;
  }

  return {
    totalHeight,
    groupCount,
    renderedLineCount,
  };
}

/**
 * Menggambar keterangan bertingkat.
 */
function drawStacked(
  page,
  lines,
  x,
  top,
  maxWidth,
  font,
  size,
  lineHeight,
  maxBottom,
  gap = DETAIL_GAP,
) {
  let currentTop = top;

  for (const line of lines) {
    if (!String(line ?? "").trim()) continue;

    currentTop = drawWrapped(
      page,
      line,
      x,
      currentTop,
      maxWidth,
      font,
      size,
      lineHeight,
      maxBottom,
    );

    currentTop += gap;
  }

  return currentTop;
}

/**
 * Menentukan posisi awal keterangan secara dinamis.
 * Keterangan yang lebih panjang dinaikkan agar posisi akhirnya
 * tetap relatif dekat dengan posisi standar.
 */
function getDetailStartTop(
  lines,
  font,
  size,
  maxWidth,
  defaultTop = DETAIL_DEFAULT_TOP,
  lineHeight = DETAIL_LINE_HEIGHT,
  gap = DETAIL_GAP,
) {
  const { totalHeight, renderedLineCount } = getStackedHeight(
    lines,
    font,
    size,
    maxWidth,
    lineHeight,
    gap,
  );

  if (!renderedLineCount) return defaultTop;

  const targetEnd = defaultTop + lineHeight + gap;
  const calculatedTop = targetEnd - totalHeight;

  return Math.max(DETAIL_MIN_TOP, calculatedTop);
}

/**
 * Menggambar keterangan dan mengembalikan posisi akhirnya.
 */
function drawAdaptiveDetail(page, lines, font) {
  const detailTop = getDetailStartTop(lines, font, DETAIL_SIZE, DETAIL_WIDTH);

  const detailHeight = getStackedHeight(
    lines,
    font,
    DETAIL_SIZE,
    DETAIL_WIDTH,
    DETAIL_LINE_HEIGHT,
    DETAIL_GAP,
  );

  if (detailTop + detailHeight.totalHeight > DETAIL_BOTTOM) {
    throw new Error(
      "Keterangan Advis terlalu panjang. Kurangi panjang keterangan agar muat dalam satu halaman.",
    );
  }

  const detailEnd = drawStacked(
    page,
    lines,
    DETAIL_X,
    detailTop,
    DETAIL_WIDTH,
    font,
    DETAIL_SIZE,
    DETAIL_LINE_HEIGHT,
    DETAIL_BOTTOM,
    DETAIL_GAP,
  );

  return {
    detailTop,
    detailEnd,
  };
}

/**
 * Mengubah byte PDF menjadi base64.
 */
function base64FromBytes(bytes) {
  let binary = "";
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

/**
 * Normalisasi nomor aplikasi.
 * Mencegah awalan AD- menjadi ganda.
 */
function normalizeNomorAplikasi(value) {
  return String(value ?? "")
    .trim()
    .replace(/^AD-/i, "");
}

/**
 * Memisahkan keterangan Notaris menjadi beberapa baris.
 * Jika nama debitur belum ada, otomatis ditambahkan.
 */
function splitNotarisDetail(detailTransaksi, nama) {
  const detail = String(detailTransaksi ?? "").trim();

  if (!detail) return [];

  let lines = detail
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // Mendukung format satu baris:
  // Pembayaran Biaya SKMHT/APHT an. Nama Debitur
  if (lines.length === 1) {
    const match = lines[0].match(/^([\s\S]*?)\s+an\.\s*([\s\S]*)$/i);

    if (match && match[1].trim() && match[2].trim()) {
      lines = [match[1].trim(), `an. ${match[2].trim()}`];
    }
  }

  const sudahAdaNamaDebitur = lines.some((line) => /\ban\./i.test(line));

  if (!sudahAdaNamaDebitur && String(nama ?? "").trim()) {
    lines.push(`an. ${String(nama).trim()}`);
  }

  return lines;
}

/**
 * Posisi isian pada formulir "advis debet" Bank Mandiri (FBO - 009), dalam poin dari
 * kiri dan atas kertas. `dasar` adalah garis bawah huruf. Diukur dari hasil cetak
 * 18 Desember 2026; 1 mm = 2,83 poin. Ubah angka di sini bila cetakan perlu digeser.
 */
const POSISI = {
  tanggal: { x: 97.5, dasar: 87.5, ukuran: 12 }, // sebaris dengan "tanggal date"
  k: { x: 339, dasar: 143.5, ukuran: 19 },
  kRekening: { x: 367, dasar: 129.5, ukuran: 11, lebar: 180 }, // sebaris "KIRIM KEPADA"
  kNama: { x: 367, dasar: 149.5, ukuran: 11, lebar: 180 },
  nominal: { x: 268, dasar: 312, ukuran: 12, lebar: 105 }, // baris "JUMLAH Total"
  terbilang: { x: 74, dasar: 331, ukuran: 11, lebar: 408 }, // garis titik-titik "Say :"
  d: { x: 244, dasar: 390.5, ukuran: 19 },
  dRekening: { x: 268, dasar: 378.5, ukuran: 11, lebar: 155 }, // sebaris "DARI SDR."
  dNama: { x: 268, dasar: 397.5, ukuran: 11, lebar: 225 },
};

function drawPosisi(page, text, posisi, font) {
  const value = String(text ?? "").trim();
  const size = posisi.lebar
    ? fitText(value, font, posisi.ukuran, posisi.lebar)
    : posisi.ukuran;

  drawText(page, value, posisi.x, posisi.dasar - size, font, size);
}

/**
 * Menggambar semua isian selain keterangan. Dipakai semua jenis advis.
 */
function drawIsianFormulir(
  page,
  {
    tanggal,
    rekeningTujuan,
    namaTujuan,
    nominal,
    terbilang,
    rekeningDebet,
    namaDebet,
  },
  bold,
  italic,
) {
  drawPosisi(page, tanggal, POSISI.tanggal, bold);

  drawPosisi(page, "K/", POSISI.k, bold);
  drawPosisi(page, rekeningTujuan, POSISI.kRekening, bold);
  drawPosisi(page, namaTujuan, POSISI.kNama, bold);

  drawPosisi(page, `Rp. ${nominal}`, POSISI.nominal, bold);

  // Ruang terbilang hanya cukup dua baris; huruf dikecilkan bila lebih panjang.
  const t = POSISI.terbilang;
  let size = t.ukuran;
  while (size > 7 && wrapText(terbilang, italic, size, t.lebar).length > 2) {
    size -= 0.25;
  }
  wrapText(terbilang, italic, size, t.lebar).forEach((line, i) => {
    drawText(page, line, t.x, t.dasar + i * 13 - size, italic, size);
  });

  drawPosisi(page, "D/", POSISI.d, bold);
  drawPosisi(page, rekeningDebet, POSISI.dRekening, bold);
  drawPosisi(page, namaDebet, POSISI.dNama, bold);
}

/**
 * Generator Advis Pelunasan, Angsuran, dan EC.
 */
export async function createAdvisPelunasanPdf(data) {
  await muatPdfLib();
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  const {
    nama = "",
    norekPinjaman = "",
    norekTabungan = "",
    tanggal = "",
    nominal = "",
    terbilang = "",
    detailTransaksi = "PEMBAYARAN PELUNASAN PINJAMAN",
  } = data || {};

  if (!nama || !norekPinjaman || !norekTabungan || !nominal) {
    throw new Error(
      "Nama debitur, rekening pinjaman, rekening tabungan, dan nominal wajib tersedia.",
    );
  }

  drawWrapped(
    page,
    detailTransaksi,
    DETAIL_X,
    DETAIL_DEFAULT_TOP,
    DETAIL_WIDTH,
    regular,
    DETAIL_SIZE,
    DETAIL_LINE_HEIGHT,
    DETAIL_BOTTOM,
  );

  drawIsianFormulir(
    page,
    {
      tanggal,
      rekeningTujuan: norekPinjaman,
      namaTujuan: nama,
      nominal,
      terbilang,
      rekeningDebet: norekTabungan,
      namaDebet: nama,
    },
    bold,
    italic,
  );

  const bytes = await pdf.save();
  return base64FromBytes(bytes);
}

/**
 * Generator Advis Notaris.
 * Satu objek data menghasilkan satu halaman PDF.
 * Array data menghasilkan satu PDF dengan beberapa halaman.
 *
 * Format:
 * Pembayaran Biaya SKMHT/APHT
 * an. Nama Debitur
 */
export async function createAdvisNotarisPdf(dataArray) {
  const items = Array.isArray(dataArray) ? dataArray : [dataArray];

  if (!items.length) {
    throw new Error("Belum ada data Advis Notaris.");
  }

  await muatPdfLib();
  const pdf = await PDFDocument.create();

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  for (let index = 0; index < items.length; index++) {
    const data = items[index] || {};

    const {
      nama = "",
      rekeningNotaris = "",
      namaNotaris = "",
      rekeningTabunganDebitur = "",
      tanggal = "",
      nominal = "",
      terbilang = "",
      detailTransaksi = "",
    } = data;

    if (
      !String(nama).trim() ||
      !String(rekeningNotaris).trim() ||
      !String(namaNotaris).trim() ||
      !String(rekeningTabunganDebitur).trim() ||
      !String(nominal).trim() ||
      !String(tanggal).trim() ||
      !String(detailTransaksi).trim()
    ) {
      throw new Error(
        `Data Advis Notaris halaman ${index + 1} belum lengkap. Periksa nama debitur, notaris, rekening, tanggal, nominal, dan keterangan.`,
      );
    }

    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

    const detailLines = splitNotarisDetail(detailTransaksi, nama);
    drawAdaptiveDetail(page, detailLines, regular);

    drawIsianFormulir(
      page,
      {
        tanggal,
        rekeningTujuan: rekeningNotaris,
        namaTujuan: namaNotaris,
        nominal,
        terbilang,
        rekeningDebet: rekeningTabunganDebitur,
        namaDebet: nama,
      },
      bold,
      italic,
    );
  }

  const bytes = await pdf.save();
  return base64FromBytes(bytes);
}

/**
 * Generator Advis Asuransi.
 *
 * Digunakan untuk Asuransi Jiwa dan Asuransi Kebakaran.
 * Satu debitur menghasilkan satu halaman.
 * Array debitur menghasilkan satu PDF gabungan.
 */
async function createAdvisAsuransiPdf(
  dataArray,
  jenisAsuransi,
  namaJenisAsuransi,
) {
  const items = Array.isArray(dataArray) ? dataArray : [dataArray];

  if (!items.length) {
    throw new Error(`Belum ada data Advis Asuransi ${namaJenisAsuransi}.`);
  }

  await muatPdfLib();
  const pdf = await PDFDocument.create();

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);

  for (let index = 0; index < items.length; index++) {
    const data = items[index] || {};

    const {
      nama = "",
      rekeningGiroAsuradur = "",
      namaAsuradur = "",
      rekeningTabunganDebitur = "",
      nomorAplikasi = "",
      tanggal = "",
      nominal = "",
      terbilang = "",
    } = data;

    if (
      !String(nama).trim() ||
      !String(rekeningGiroAsuradur).trim() ||
      !String(namaAsuradur).trim() ||
      !String(rekeningTabunganDebitur).trim() ||
      !String(nomorAplikasi).trim() ||
      !String(tanggal).trim() ||
      !String(nominal).trim()
    ) {
      throw new Error(
        `Data Advis Asuransi ${namaJenisAsuransi} halaman ${index + 1} belum lengkap. Periksa nama debitur, asuradur, rekening, nomor aplikasi, tanggal, dan nominal.`,
      );
    }

    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

    // Nomor aplikasi tanpa awalan AD- ganda.
    // Nomor aplikasi tanpa awalan AD- ganda dan otomatis kapital.
    const nomorAplikasiFinal =
      normalizeNomorAplikasi(nomorAplikasi).toLocaleUpperCase("id-ID");

    // Tiga baris keterangan transaksi.
    // Tiga baris keterangan transaksi.
    const detailLines = [
      `Pembayaran Premi ${jenisAsuransi}`,
      `AD - ${String(nama).trim().toLocaleUpperCase("id-ID")}`,
      `${nomorAplikasiFinal}`,
    ];

    drawAdaptiveDetail(page, detailLines, regular);

    drawIsianFormulir(
      page,
      {
        tanggal,
        rekeningTujuan: rekeningGiroAsuradur,
        namaTujuan: namaAsuradur,
        nominal,
        terbilang,
        rekeningDebet: rekeningTabunganDebitur,
        namaDebet: nama,
      },
      bold,
      italic,
    );
  }

  const bytes = await pdf.save();
  return base64FromBytes(bytes);
}

/**
 * Generator Advis Asuransi Jiwa.
 *
 * Format:
 * Pembayaran Premi Asuransi Jiwa
 * an. Nama Debitur
 * AD-Nomor Aplikasi
 */
export async function createAdvisAsuransiJiwaPdf(dataArray) {
  return createAdvisAsuransiPdf(dataArray, "Asuransi Jiwa", "Jiwa");
}

/**
 * Generator Advis Asuransi Kebakaran.
 *
 * Format:
 * Pembayaran Premi Asuransi Kebakaran
 * an. Nama Debitur
 * AD-Nomor Aplikasi
 */
export async function createAdvisAsuransiKebakaranPdf(dataArray) {
  return createAdvisAsuransiPdf(dataArray, "Asuransi Kebakaran", "Kebakaran");
}
