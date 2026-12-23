// Foto bukti serah terima agunan lunas: kompres foto, susun PDF, dan ambil kembali foto dari PDF lama untuk diedit.

const MAX_SIDE = 1400;
const START_QUALITY = 0.72;
const MIN_QUALITY = 0.45;
const TARGET_PHOTO_BYTES = 180 * 1024;
const MIN_SIDE = 900;
export const MAX_FOTO = 12;

// tata letak halaman PDF bukti (pt): sama dengan saat draft diproses
const MARGIN = 28;
const CAPTION_H = 26;

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Gagal memproses gambar."))), "image/jpeg", quality),
  );
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* lanjut ke cara lain */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("bukan gambar yang valid"));
      el.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Kompres foto (sumber: File atau Blob) jadi JPEG kecil. */
export async function kompresFoto(file) {
  const nama = file.name || "foto";
  if (file.name && !/^image\//i.test(file.type || "") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))
    throw new Error(`"${nama}" bukan gambar yang valid.`);
  let bitmap;
  try {
    bitmap = await loadBitmap(file);
  } catch {
    throw new Error(`"${nama}" bukan gambar yang valid atau formatnya tidak didukung browser.`);
  }
  const srcW = bitmap.width || bitmap.naturalWidth;
  const srcH = bitmap.height || bitmap.naturalHeight;
  if (!srcW || !srcH) throw new Error(`"${nama}" tidak dapat dibaca.`);

  let side = MAX_SIDE;
  let quality = START_QUALITY;
  let best = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const ratio = Math.min(1, side / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * ratio));
    const h = Math.max(1, Math.round(srcH * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, quality);
    best = { blob, width: w, height: h };
    canvas.width = 1;
    canvas.height = 1;
    if (blob.size <= TARGET_PHOTO_BYTES) break;
    if (quality > MIN_QUALITY + 0.001) quality = Math.max(MIN_QUALITY, quality - 0.08);
    else if (side > MIN_SIDE) side = Math.max(MIN_SIDE, Math.round(side * 0.85));
    else break;
  }
  if (bitmap.close) bitmap.close();
  return best;
}

const asciiOnly = (text) =>
  String(text || "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();

/** Gabungkan foto jadi satu PDF (tata letak sama dengan PDF bukti saat draft diproses). */
export async function susunPdfBukti(photos, caption) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < photos.length; i += 1) {
    const photo = photos[i];
    const image = await pdf.embedJpg(new Uint8Array(await photo.blob.arrayBuffer()));
    const landscape = photo.width > photo.height;
    const pageW = landscape ? 841.89 : 595.28;
    const pageH = landscape ? 595.28 : 841.89;
    const page = pdf.addPage([pageW, pageH]);
    const boxW = pageW - MARGIN * 2;
    const boxH = pageH - MARGIN * 2 - CAPTION_H;
    const scale = Math.min(boxW / photo.width, boxH / photo.height);
    const drawW = photo.width * scale;
    const drawH = photo.height * scale;
    page.drawImage(image, { x: (pageW - drawW) / 2, y: MARGIN + (boxH - drawH) / 2, width: drawW, height: drawH });
    const text = asciiOnly(`${caption} - ${photo.label || "Foto"} ${i + 1}/${photos.length}`);
    page.drawText(text.slice(0, 110), { x: MARGIN, y: pageH - MARGIN - 12, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
  }
  pdf.setTitle(asciiOnly(caption) || "Bukti Penyerahan Agunan");
  pdf.setProducer("Siatomic");
  const out = await pdf.save({ useObjectStreams: true });
  return new Blob([out], { type: "application/pdf" });
}

/** potong pinggiran putih di sekeliling foto */
function potongPutih(ctx, w, h) {
  const { data } = ctx.getImageData(0, 0, w, h);
  const putih = (x, y) => {
    const i = (y * w + x) * 4;
    return data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245;
  };
  const barisPutih = (y) => {
    for (let x = 0; x < w; x += 3) if (!putih(x, y)) return false;
    return true;
  };
  const kolomPutih = (x, y0, y1) => {
    for (let y = y0; y < y1; y += 3) if (!putih(x, y)) return false;
    return true;
  };
  let top = 0;
  let bottom = h - 1;
  while (top < bottom && barisPutih(top)) top += 1;
  while (bottom > top && barisPutih(bottom)) bottom -= 1;
  let left = 0;
  let right = w - 1;
  while (left < right && kolomPutih(left, top, bottom)) left += 1;
  while (right > left && kolomPutih(right, top, bottom)) right -= 1;
  if (right - left < 20 || bottom - top < 20) return { x: 0, y: 0, w, h };
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/**
 * Ambil kembali foto dari PDF bukti lama: tiap halaman dirender, judul di atas dibuang,
 * pinggiran putih dipotong. Label foto dibaca dari judul halaman.
 */
export async function ambilFotoDariPdf(url, onProgres) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  const tugas = pdfjs.getDocument({ url, withCredentials: false });
  const doc = await tugas.promise;
  const hasil = [];
  try {
    for (let n = 1; n <= doc.numPages; n += 1) {
      onProgres?.(n, doc.numPages);
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      // resolusi cukup untuk foto 1400 px di sisi terpanjang
      const scale = Math.min(2.4, 1400 / Math.max(base.width, base.height) + 0.4);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      // buang judul dan margin
      const atas = Math.round((MARGIN + CAPTION_H) * scale);
      const tepi = Math.round(MARGIN * scale);
      const w0 = canvas.width - tepi * 2;
      const h0 = canvas.height - atas - tepi;
      const isi = document.createElement("canvas");
      isi.width = w0;
      isi.height = h0;
      const ictx = isi.getContext("2d", { willReadFrequently: true });
      ictx.drawImage(canvas, tepi, atas, w0, h0, 0, 0, w0, h0);
      const k = potongPutih(ictx, w0, h0);
      const akhir = document.createElement("canvas");
      akhir.width = k.w;
      akhir.height = k.h;
      akhir.getContext("2d").drawImage(isi, k.x, k.y, k.w, k.h, 0, 0, k.w, k.h);
      const blob = await canvasToBlob(akhir, 0.82);
      const kecil = await kompresFoto(blob);

      // label dari judul halaman: "<nama> - <label> 2/5"
      let label = "";
      try {
        const teks = (await page.getTextContent()).items.map((t) => t.str).join(" ");
        const m = /-\s*([^-]+?)\s+\d+\/\d+\s*$/.exec(teks);
        if (m && !/^foto$/i.test(m[1].trim())) label = m[1].trim();
      } catch {
        /* tanpa label */
      }
      hasil.push({ ...kecil, label, name: `Halaman ${n}` });
      [canvas, isi, akhir].forEach((c) => {
        c.width = 1;
        c.height = 1;
      });
    }
  } finally {
    tugas.destroy();
  }
  return hasil;
}
