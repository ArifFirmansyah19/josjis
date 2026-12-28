"use client";

import { useCallback, useEffect, useState } from "react";

/*
 * Ceklis yang tetap ada setelah refresh, pindah halaman, atau aplikasi ditutup.
 * Disimpan di browser ini berdasarkan nomor rekening (bukan nomor baris), jadi tetap
 * menempel ke debitur yang benar walau datanya diunggah ulang.
 *
 * tanggal: diisi untuk data harian (Easy Call); ceklis hari lain tidak dipakai.
 */

const AWALAN = "josjis_ceklis_";
const cadangan = {}; // dipakai bila penyimpanan browser tidak tersedia

function baca(kunci, tanggal) {
  let isi = cadangan[kunci];
  try {
    isi = JSON.parse(window.localStorage.getItem(AWALAN + kunci) || "null") || isi;
  } catch {
    // pakai cadangan
  }
  if (!isi || !Array.isArray(isi.pilih) || isi.tanggal !== tanggal) return new Set();
  return new Set(isi.pilih);
}

function tulis(kunci, tanggal, set) {
  const isi = { tanggal, pilih: [...set] };
  cadangan[kunci] = isi;
  try {
    window.localStorage.setItem(AWALAN + kunci, JSON.stringify(isi));
  } catch {
    // ceklis tetap jalan selama aplikasi terbuka
  }
}

/** Tanggal hari ini (WIB), untuk ceklis yang hanya berlaku hari ini. */
export const hariIniWib = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

/** Nomor rekening sebagai penanda ceklis; baris tanpa rekening memakai kunci barisnya. */
export const kunciCeklis = (rekening, kunciBaris) => String(rekening ?? "").trim() || `baris:${kunciBaris}`;

export function useCeklis(kunci, tanggal = "") {
  const [dipilih, setDipilih] = useState(() => new Set());

  useEffect(() => {
    const muat = () => setDipilih(baca(kunci, tanggal));
    muat();
    // ikut berubah bila diceklis di tab lain
    const saatBerubah = (e) => e.key === AWALAN + kunci && muat();
    window.addEventListener("storage", saatBerubah);
    return () => window.removeEventListener("storage", saatBerubah);
  }, [kunci, tanggal]);

  const pilih = useCallback(
    (daftar, aktif) => {
      const baru = baca(kunci, tanggal);
      daftar.forEach((k) => (aktif ? baru.add(k) : baru.delete(k)));
      tulis(kunci, tanggal, baru);
      setDipilih(baru);
    },
    [kunci, tanggal],
  );

  return [dipilih, pilih];
}

/**
 * Debitur yang sudah punya status upgrade (misalnya dari AGF Cukup) ikut tercentang otomatis.
 * Tiap debitur hanya dicentang otomatis sekali per hari, jadi bila dilepas manual tidak tercentang lagi.
 */
export function useCentangOtomatis(kunci, tanggal, daftarKunci, pilih) {
  const tanda = daftarKunci.join("|");
  useEffect(() => {
    if (!daftarKunci.length) return;
    const sudah = baca(`${kunci}_otomatis`, tanggal);
    const baru = daftarKunci.filter((k) => !sudah.has(k));
    if (!baru.length) return;
    baru.forEach((k) => sudah.add(k));
    tulis(`${kunci}_otomatis`, tanggal, sudah);
    pilih(baru, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci, tanggal, tanda, pilih]);
}
