import html2canvas from "html2canvas";

/**
 * Potret tabel tagihan lalu kirim gambarnya lewat WhatsApp; dipakai Kol > 1 dan Easy Call.
 * Hasil false: perangkat tidak bisa berbagi gambar, jadi WhatsApp dibuka dengan teks `pesan` saja.
 */
export async function kirimGambarWa({ elemen, namaFile, judul, teks, pesan }) {
  const originalConsoleWarn = console.warn;

  console.warn = (...args) => {
    const message = args.map((item) => String(item)).join(" ");

    if (
      message.includes(
        'Attempting to parse an unsupported color function "lab"',
      ) ||
      message.includes(
        "Attempting to parse an unsupported color function 'lab'",
      )
    ) {
      return;
    }

    originalConsoleWarn(...args);
  };

  let canvas;

  try {
    canvas = await html2canvas(elemen, {
      backgroundColor: "#ffffff",
      scale: Math.min(window.devicePixelRatio || 2, 2),
      useCORS: true,
      allowTaint: false,
      logging: false,
      imageTimeout: 15000,
      // ukuran gambar mengikuti salinan tabel (setelah pembungkusnya dibuka di onclone),
      // jadi tabel yang lebih lebar dari layar tetap terpotret utuh
      onclone: (clonedDocument, salinan) => {
        // pembungkus yang bisa digeser jangan memotong tabel
        for (let el = salinan?.parentElement; el && el !== clonedDocument.body; el = el.parentElement) {
          el.style.overflow = "visible";
          el.style.maxWidth = "none";
          el.style.maxHeight = "none";
          el.scrollLeft = 0;
        }
        // ruang di atas judul supaya huruf tidak terpotong saat dipotret
        if (salinan) salinan.style.paddingTop = "20px";

        const style = clonedDocument.createElement("style");

        style.textContent = `
          * {
            color: #000000 !important;
            background: #ffffff !important;
            background-color: #ffffff !important;
            border-color: #cccccc !important;
            box-shadow: none !important;
            text-shadow: none !important;
            filter: none !important;
            outline: none !important;
          }

          /* jarak baris longgar: html2canvas suka memotong bagian atas huruf */
          body * {
            line-height: 1.5 !important;
            overflow: visible !important;
          }

          html,
          body {
            background: #ffffff !important;
            color: #000000 !important;
          }

          table {
            background: #ffffff !important;
            border-collapse: collapse !important;
          }

          thead,
          tbody,
          tr,
          th,
          td {
            background: #ffffff !important;
            color: #000000 !important;
            border-color: #cccccc !important;
          }

          svg {
            color: #000000 !important;
            background: transparent !important;
          }
        `;

        clonedDocument.head.appendChild(style);
      },
    });
  } finally {
    console.warn = originalConsoleWarn;
  }

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result && result.size > 0) {
          resolve(result);
        } else {
          reject(new Error("Screenshot laporan gagal dibuat."));
        }
      },
      "image/png",
      1,
    );
  });

  const imageFile = new File([blob], namaFile, {
    type: "image/png",
    lastModified: Date.now(),
  });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    let canShareFile = true;

    if (typeof navigator.canShare === "function") {
      try {
        canShareFile = navigator.canShare({
          files: [imageFile],
        });
      } catch (canShareError) {
        console.warn("navigator.canShare gagal:", canShareError);
        canShareFile = true;
      }
    }

    if (canShareFile) {
      try {
        await navigator.share({
          title: judul,
          text: teks,
          files: [imageFile],
        });

        return true;
      } catch (shareError) {
        if (shareError?.name === "AbortError") {
          return true;
        }

        console.warn("Native file share gagal:", shareError);
      }
    }
  }

  window.open(`https://wa.me/?text=${encodeURIComponent(pesan)}`, "_blank", "noopener,noreferrer");
  return false;
}

export const TANPA_GAMBAR = "Browser tidak mendukung pengiriman screenshot langsung. WhatsApp dibuka tanpa gambar.";

/** Nama SGP yang aman untuk nama file. */
export const namaFileSgp = (sgp) =>
  sgp === "ALL"
    ? "Semua-SGP"
    : String(sgp)
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, "-")
        .replace(/\s+/g, "-")
        .slice(0, 80);
