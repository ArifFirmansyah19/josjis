"use client";

import PantauPinjaman from "@/components/PantauPinjaman";
import { useUnit } from "@/components/UnitContext";
import { useRaport } from "../components/RaportProvider";

export default function Page() {
  const { activeUnit } = useUnit();
  const { raport, siap } = useRaport();
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Pantau Pinjaman SGP</h1>
      {/* dimuat ulang begitu ada file baru diunggah */}
      {siap ? <PantauPinjaman key={raport?.waktu || "kosong"} unitAwal={activeUnit.value} /> : null}
    </div>
  );
}
