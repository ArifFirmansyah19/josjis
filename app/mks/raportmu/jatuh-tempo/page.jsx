"use client";

import DaftarPinjaman from "@/app/admin/raportmu/components/DaftarPinjaman";
import { HalamanRaportMks, useRaportMks } from "@/components/mks/raportmu/RaportMks";

export default function Page() {
  const { data, buatAdvis } = useRaportMks();
  return (
    <HalamanRaportMks judul="Jatuh Tempo">
      <DaftarPinjaman raport={data} tempo pribadi onAdvis={buatAdvis} />
    </HalamanRaportMks>
  );
}
