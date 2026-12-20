"use client";

import DaftarBooking from "@/app/admin/raportmu/components/DaftarBooking";
import { HalamanRaportMks, useRaportMks } from "@/components/mks/raportmu/RaportMks";

export default function Page() {
  const { data, buatAdvis } = useRaportMks();
  return (
    <HalamanRaportMks judul="Booking">
      <DaftarBooking raport={data} pribadi onAdvis={buatAdvis} />
    </HalamanRaportMks>
  );
}
