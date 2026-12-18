/*
 * Kompresi berlapis untuk dokumen scan.
 * Tiap halaman dipecah menjadi:
 *  - masker 1-bit resolusi tinggi: bentuk huruf, garis, tanda tangan (tetap tajam),
 *  - warna tinta resolusi rendah (stempel biru tetap biru),
 *  - latar resolusi sedang: kertas, foto, KTP, dan goresan yang terlalu tipis untuk masker.
 * Tidak ada bagian yang dibuang: yang tidak masuk masker tetap ada di latar.
 */

export const PETAK = 16; // sisi petak analisis (px)

function hitungLuminans(data, jumlah) {
  const lum = new Uint8Array(jumlah);
  for (let i = 0, j = 0; i < jumlah; i++, j += 4) {
    lum[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  }
  return lum;
}

// terang kertas per petak: persentil 85, lalu maksimum 3x3 supaya teks rapat tidak menggelapkan
function terangKertas(lum, w, h) {
  const gw = Math.ceil(w / PETAK);
  const gh = Math.ceil(h / PETAK);
  const dasar = new Uint8Array(gw * gh);
  const hist = new Uint16Array(256);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      hist.fill(0);
      let n = 0;
      const yMax = Math.min(h, (gy + 1) * PETAK);
      const xMax = Math.min(w, (gx + 1) * PETAK);
      for (let y = gy * PETAK; y < yMax; y++) {
        for (let x = gx * PETAK; x < xMax; x++) {
          hist[lum[y * w + x]]++;
          n++;
        }
      }
      let sisa = n * 0.15;
      let v = 255;
      while (v > 0 && (sisa -= hist[v]) > 0) v--;
      dasar[gy * gw + gx] = v;
    }
  }
  const hasil = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let m = 0;
      for (let b = Math.max(0, gy - 1); b <= Math.min(gh - 1, gy + 1); b++) {
        for (let a = Math.max(0, gx - 1); a <= Math.min(gw - 1, gx + 1); a++) {
          m = Math.max(m, dasar[b * gw + a]);
        }
      }
      hasil[gy * gw + gx] = m;
    }
  }
  return { hasil, gw, gh };
}

function buatMasker(lum, w, h) {
  const { hasil: kertas, gw, gh } = terangKertas(lum, w, h);
  const masker = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const baris = ((y / PETAK) | 0) * gw;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (lum[i] < kertas[baris + ((x / PETAK) | 0)] * 0.74) masker[i] = 1;
    }
  }

  // petak foto/blok gelap: banyak piksel yang sekelilingnya (radius 3) juga gelap.
  // Goresan huruf terlalu tipis untuk itu. Petak seperti ini dibiarkan di latar.
  const inti = new Uint16Array(gw * gh);
  const R = 3;
  for (let y = R; y < h - R; y++) {
    for (let x = R; x < w - R; x++) {
      const i = y * w + x;
      if (
        masker[i] && masker[i - R] && masker[i + R] && masker[i - R * w] && masker[i + R * w] &&
        masker[i - R * w - R] && masker[i - R * w + R] && masker[i + R * w - R] && masker[i + R * w + R]
      ) {
        inti[((y / PETAK) | 0) * gw + ((x / PETAK) | 0)]++;
      }
    }
  }
  const foto = new Uint8Array(gw * gh);
  const batas = PETAK * PETAK * 0.3;
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      if (inti[gy * gw + gx] < batas) continue;
      for (let b = Math.max(0, gy - 1); b <= Math.min(gh - 1, gy + 1); b++) {
        for (let a = Math.max(0, gx - 1); a <= Math.min(gw - 1, gx + 1); a++) foto[b * gw + a] = 1;
      }
    }
  }
  for (let y = 0; y < h; y++) {
    const baris = ((y / PETAK) | 0) * gw;
    for (let x = 0; x < w; x++) if (foto[baris + ((x / PETAK) | 0)]) masker[y * w + x] = 0;
  }

  // buang bintik satu piksel (tetap terlihat di latar)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (
        masker[i] && !masker[i - 1] && !masker[i + 1] && !masker[i - w] && !masker[i + w] &&
        !masker[i - w - 1] && !masker[i - w + 1] && !masker[i + w - 1] && !masker[i + w + 1]
      ) {
        masker[i] = 0;
      }
    }
  }
  return masker;
}

// sel kosong diisi rata-rata tetangga yang sudah terisi, menyebar sampai penuh
function isiKosong(rgb, terisi, w, h) {
  let antre = [];
  for (let i = 0; i < terisi.length; i++) if (terisi[i]) antre.push(i);
  if (!antre.length) {
    rgb.fill(255);
    return;
  }
  while (antre.length) {
    const calon = new Set();
    for (const i of antre) {
      const x = i % w;
      if (x > 0 && !terisi[i - 1]) calon.add(i - 1);
      if (x < w - 1 && !terisi[i + 1]) calon.add(i + 1);
      if (i >= w && !terisi[i - w]) calon.add(i - w);
      if (i < w * (h - 1) && !terisi[i + w]) calon.add(i + w);
    }
    const baru = [...calon];
    for (const i of baru) {
      const x = i % w;
      let r = 0, g = 0, b = 0, n = 0;
      const ambil = (t) => {
        if (terisi[t] !== 1) return;
        r += rgb[t * 3]; g += rgb[t * 3 + 1]; b += rgb[t * 3 + 2]; n++;
      };
      if (x > 0) ambil(i - 1);
      if (x < w - 1) ambil(i + 1);
      if (i >= w) ambil(i - w);
      if (i < w * (h - 1)) ambil(i + w);
      rgb[i * 3] = r / n; rgb[i * 3 + 1] = g / n; rgb[i * 3 + 2] = b / n;
      terisi[i] = 2;
    }
    for (const i of baru) terisi[i] = 1;
    antre = baru;
  }
}

// rata-rata warna per sel dari piksel terpilih; bobot(i) = 0 berarti dilewati
function perkecil(data, w, h, sel, bobot) {
  const sw = Math.ceil(w / sel);
  const sh = Math.ceil(h / sel);
  const jumlah = new Float32Array(sw * sh * 3);
  const berat = new Float32Array(sw * sh);
  for (let y = 0; y < h; y++) {
    const baris = ((y / sel) | 0) * sw;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const k = bobot(i);
      if (!k) continue;
      const s = baris + ((x / sel) | 0);
      jumlah[s * 3] += data[i * 4] * k;
      jumlah[s * 3 + 1] += data[i * 4 + 1] * k;
      jumlah[s * 3 + 2] += data[i * 4 + 2] * k;
      berat[s] += k;
    }
  }
  const rgb = new Float32Array(sw * sh * 3);
  const terisi = new Uint8Array(sw * sh);
  for (let s = 0; s < berat.length; s++) {
    if (!berat[s]) continue;
    terisi[s] = 1;
    for (let c = 0; c < 3; c++) rgb[s * 3 + c] = jumlah[s * 3 + c] / berat[s];
  }
  isiKosong(rgb, terisi, sw, sh);
  return { rgb, width: sw, height: sh };
}

function keCanvas({ rgb, width, height }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas tidak tersedia.");
  const image = context.createImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    image.data[i * 4] = rgb[i * 3];
    image.data[i * 4 + 1] = rgb[i * 3 + 1];
    image.data[i * 4 + 2] = rgb[i * 3 + 2];
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// canvas halaman -> { latar, tinta: canvas, masker: Uint8Array 0/1, width, height }
export function pisahLapisan(canvas, selLatar) {
  const w = canvas.width;
  const h = canvas.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas tidak tersedia.");
  const { data } = context.getImageData(0, 0, w, h);
  const lum = hitungLuminans(data, w * h);
  const masker = buatMasker(lum, w, h);
  const dekatTinta = (i) =>
    masker[i] || masker[i - 1] || masker[i + 1] || masker[i - w] || masker[i + w];
  return {
    latar: keCanvas(perkecil(data, w, h, selLatar, (i) => (dekatTinta(i) ? 0 : 1))),
    // piksel paling gelap mewakili warna tinta; tepi huruf yang memudar hampir tidak dihitung
    tinta: keCanvas(perkecil(data, w, h, PETAK, (i) => (masker[i] ? (256 - lum[i]) ** 4 / 1e6 : 0))),
    masker,
    width: w,
    height: h,
  };
}

// 0/1 per piksel -> 1 bit per piksel, dilebarkan ke ukuran tujuan (tambahannya kosong)
export function kemasBit(masker, w, h, lebar, tinggi) {
  const langkah = (lebar + 7) >> 3;
  const out = new Uint8Array(langkah * tinggi);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (masker[y * w + x]) out[y * langkah + (x >> 3)] |= 128 >> (x & 7);
    }
  }
  return out;
}
