// Logo Bank Mandiri untuk PDF: file aslinya punya banyak ruang transparan,
// jadi dipotong dulu ke bagian yang berisi supaya tidak menimpa tulisan kop.

let cache = null;

export async function muatLogoMandiri() {
  if (cache) return cache;
  try {
    const res = await fetch("/images/mandiri-logo.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);

    // cari batas piksel yang tidak transparan
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (data[(y * width + x) * 4 + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) {
      cache = { url: c.toDataURL("image/png"), w: width, h: height };
      return cache;
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    out.getContext("2d").drawImage(c, x0, y0, w, h, 0, 0, w, h);
    cache = { url: out.toDataURL("image/png"), w, h };
    return cache;
  } catch {
    return null;
  }
}

// rasio tinggi/lebar bagian logo yang berisi (800x600, isi 770x224)
export const RASIO_LOGO = 224 / 770;
