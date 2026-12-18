"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const PERISTIWA = "josjis:cari";

/**
 * Halaman yang dibuka dari pencarian di bar atas membawa ?cari=...
 * pasang(cari, param) dipanggil saat halaman dibuka, atau saat hasil lain
 * di halaman yang sama dipilih.
 */
export function useCariUrl(pasang) {
  const param = useSearchParams();
  const pathname = usePathname();
  const kunci = param.toString();
  const pasangRef = useRef(pasang);
  useEffect(() => {
    pasangRef.current = pasang;
  });

  useEffect(() => {
    const isi = new URLSearchParams(kunci);
    if (isi.get("cari")) pasangRef.current(isi.get("cari"), isi);
  }, [kunci]);

  useEffect(() => {
    const terima = (event) => {
      const alamat = new URL(event.detail, window.location.origin);
      if (alamat.pathname !== pathname) return;
      pasangRef.current(alamat.searchParams.get("cari") || "", alamat.searchParams);
    };
    window.addEventListener(PERISTIWA, terima);
    return () => window.removeEventListener(PERISTIWA, terima);
  }, [pathname]);
}

export function kabariCari(href) {
  window.dispatchEvent(new CustomEvent(PERISTIWA, { detail: href }));
}
