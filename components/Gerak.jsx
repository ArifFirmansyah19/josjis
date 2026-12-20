"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/*
 * Animasi antarmuka. Memakai Web Animations API, bukan kelas CSS, supaya:
 * - html2canvas (gambar dan PDF) tidak ikut memotret animasi yang sedang berjalan;
 * - setelah selesai tidak ada transform tersisa yang menggeser pop-up `fixed`.
 * Pengguna yang mematikan animasi di perangkatnya tidak melihat gerakan apa pun.
 */

const HALUS = "cubic-bezier(0.22, 1, 0.36, 1)";
const MAKS_URUT = 8; // anak ke-9 dan seterusnya muncul bersama, supaya tidak menunggu lama

const diam = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function muncul(el, dari, { durasi = 320, tunda = 0 } = {}) {
  el.animate([dari, { opacity: 1, translate: "0 0", scale: "1" }], {
    duration: durasi,
    delay: tunda,
    easing: HALUS,
    fill: "backwards",
  });
}

// muatan pertama sudah tampil dari server; menganimasikannya lagi membuat layar berkedip
let pernahTampil = false;

/** Isi halaman masuk berurutan setiap pindah menu. Dipasang lewat template.jsx. */
export function GerakHalaman({ children }) {
  const wadah = useRef(null);

  useLayoutEffect(() => {
    const pertama = !pernahTampil;
    pernahTampil = true;
    const halaman = wadah.current?.firstElementChild;
    if (pertama || !halaman || diam()) return;
    const bagian = halaman.childElementCount > 1 ? [...halaman.children] : [halaman];
    bagian.forEach((el, i) =>
      muncul(el, { opacity: 0, translate: "0 14px" }, { durasi: 380, tunda: Math.min(i, MAKS_URUT) * 45 }),
    );
  }, []);

  return <div ref={wadah}>{children}</div>;
}

const POPUP = ".fixed.inset-0.flex";
const TOAST = ".fixed.inset-x-0.bottom-4";

function bukaPopup(latar) {
  latar.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
  const panel = latar.querySelector('[role="dialog"]') || latar.lastElementChild;
  if (!panel || panel === latar) return;
  // di HP pop-up naik dari bawah; di layar lebar membesar sedikit di tempatnya
  const hp = window.matchMedia("(max-width: 639px)").matches;
  muncul(panel, hp ? { opacity: 1, translate: "0 48px" } : { opacity: 0, translate: "0 8px", scale: "0.97" }, { durasi: 280 });
}

/** Satu pengamat untuk semua pop-up dan toast, supaya tiap halaman tidak perlu diubah. */
export function GerakPopup() {
  useEffect(() => {
    const pengamat = new MutationObserver((catatan) => {
      for (const { addedNodes } of catatan) {
        for (const el of addedNodes) {
          if (el.nodeType !== Node.ELEMENT_NODE || diam()) continue;
          const popup = el.matches(POPUP) ? el : el.querySelector(POPUP);
          if (popup) bukaPopup(popup);
          else if (el.matches(TOAST)) muncul(el, { opacity: 0, translate: "0 20px" });
        }
      }
    });
    pengamat.observe(document.body, { childList: true, subtree: true });
    return () => pengamat.disconnect();
  }, []);
  return null;
}
