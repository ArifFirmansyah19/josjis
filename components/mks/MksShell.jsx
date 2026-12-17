"use client";

import { useEffect } from "react";
import { Lock } from "lucide-react";
import { useUnit } from "@/components/UnitContext";

/**
 * Bingkai halaman MKS: unit dikunci ke unit milik akun MKS (tidak bisa diganti),
 * isi halaman baru ditampilkan setelah unit terkunci supaya tidak sempat memuat unit lain.
 */
export default function MksShell({ unit, judul, children, lebar = "max-w-6xl" }) {
  const { kunciUnit, activeUnit, terkunci } = useUnit();
  const kode = unit?.kode_unit || "";

  useEffect(() => {
    kunciUnit(kode);
  }, [kode, kunciUnit]);

  const siap = terkunci && activeUnit?.value === kode;

  return (
    <main className={`mx-auto w-full ${lebar} px-3 py-5 sm:px-6`}>
      <div className="mb-4 flex justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-700">
          <Lock size={12} />
          Unit terkunci: {unit?.nama_unit || kode}
        </span>
      </div>
      {judul ? <h1 className="sr-only">{judul}</h1> : null}
      {siap ? children : <p className="py-10 text-center text-sm text-zinc-500">Menyiapkan unit…</p>}
    </main>
  );
}
