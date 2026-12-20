"use client";

import { useMemo } from "react";
import DaftarTagih from "@/components/mks/raportmu/DaftarTagih";
import { HalamanRaportMks, useRaportMks } from "@/components/mks/raportmu/RaportMks";
import { KOL_LEBIH_1 } from "@/lib/raportmu-lokal";

export default function Page() {
  const { data } = useRaportMks();
  // kol terburuk di atas
  const daftar = useMemo(
    () =>
      (data?.pinjaman || [])
        .filter((b) => KOL_LEBIH_1.includes(b.kol))
        .sort((a, b) => KOL_LEBIH_1.indexOf(b.kol) - KOL_LEBIH_1.indexOf(a.kol) || b.tunggakan - a.tunggakan),
    [data],
  );
  return (
    <HalamanRaportMks judul="Kol > 1" kembali={false}>
      <DaftarTagih daftar={daftar} lihatSaja kosong="Tidak ada debitur Kol > 1." />
    </HalamanRaportMks>
  );
}
