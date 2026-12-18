"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/*
 * Tombol back HP naik satu tingkat di dalam halaman.
 *
 * Setiap tingkat (menu di dalam halaman, detail, pop-up, laci menu) menambah satu
 * catatan riwayat browser pada alamat yang sama. Saat back ditekan, tingkat paling
 * atas ditutup dan halaman tidak berpindah. Bila tidak ada tingkat terbuka, back
 * bekerja seperti biasa (ke halaman sebelumnya).
 *
 * Tingkat yang ditutup lewat tombol di layar meninggalkan sisa catatan riwayat.
 * Sisa itu tidak langsung dihapus (bisa bertabrakan dengan perpindahan halaman),
 * tetapi dipakai ulang oleh tingkat berikutnya atau dilewati saat back ditekan.
 */

let lapisan = []; // { n, hidup, tutup }
let posisi = { n: 0, alamat: "" };
let terpasang = false;

const alamatKini = () => window.location.pathname + window.location.search;
const nomorKini = () => Number(window.history.state?.__lapis) || 0;

function catat() {
  posisi = { n: nomorKini(), alamat: alamatKini() };
}

function tambahRiwayat(n) {
  // state milik Next.js ikut disalin supaya router tetap mengenali catatan ini
  window.history.pushState({ ...(window.history.state || {}), __lapis: n }, "");
  posisi = { n, alamat: alamatKini() };
}

function saatRiwayatBerubah(event) {
  const asal = posisi;
  catat();
  if (asal.alamat !== posisi.alamat || posisi.n >= asal.n) return; // pindah halaman atau maju

  // mundur di halaman yang sama: tidak perlu diproses router
  event.stopImmediatePropagation();
  const ditutup = lapisan.filter((l) => l.n > posisi.n);
  if (!ditutup.length) {
    window.history.back(); // sisa tingkat yang sudah ditutup lewat tombol di layar
    return;
  }
  lapisan = lapisan.filter((l) => l.n <= posisi.n);
  [...ditutup].reverse().forEach((l) => l.tutup());

  // tingkat yang menolak ditutup (mis. sedang menyimpan) dipasang lagi
  window.setTimeout(() => {
    const bertahan = ditutup.filter((l) => l.hidup && !lapisan.includes(l));
    if (!bertahan.length || posisi.alamat !== alamatKini()) return;
    bertahan.forEach((l) => {
      tambahRiwayat(posisi.n + 1);
      l.n = posisi.n;
      lapisan.push(l);
    });
  }, 200);
}

function pasang() {
  if (terpasang) return;
  terpasang = true;
  catat();
  window.addEventListener("popstate", saatRiwayatBerubah, true);
}

/** Selama `aktif`, tombol back HP memanggil `tutup`, bukan pindah halaman. */
export function useKembali(tutup, aktif = true) {
  const tutupRef = useRef(tutup);
  useEffect(() => {
    tutupRef.current = tutup;
  });

  useEffect(() => {
    if (!aktif) return undefined;
    pasang();
    if (posisi.alamat !== alamatKini()) catat();
    const teratas = lapisan.reduce((m, l) => Math.max(m, l.n), 0);
    if (posisi.n <= teratas) tambahRiwayat(teratas + 1);
    const ini = { n: posisi.n, hidup: true, tutup: () => tutupRef.current?.() };
    lapisan.push(ini);
    return () => {
      ini.hidup = false;
      lapisan = lapisan.filter((l) => l !== ini);
    };
  }, [aktif]);
}

/** Dipasang di dalam pop-up yang hanya dirender saat terbuka. */
export function LapisKembali({ tutup }) {
  useKembali(tutup);
  return null;
}

/** Dipasang sekali di layout: mencatat posisi riwayat setiap pindah halaman. */
export function PencatatHalaman() {
  const pathname = usePathname();
  useEffect(() => {
    pasang();
    catat();
  }, [pathname]);
  return null;
}
