"use client";

import { useEffect } from "react";
import { useUnit } from "@/components/UnitContext";

/** Unit dikunci ke unit akun Pengawas; isinya tampil setelah terkunci supaya tidak sempat memuat unit lain. */
export default function KunciUnit({ kode, children }) {
  const { kunciUnit, activeUnit, terkunci } = useUnit();
  useEffect(() => {
    kunciUnit(kode);
  }, [kode, kunciUnit]);
  return terkunci && activeUnit.value === kode ? children : <p className="py-16 text-center text-sm text-zinc-600">Menyiapkan unit...</p>;
}
