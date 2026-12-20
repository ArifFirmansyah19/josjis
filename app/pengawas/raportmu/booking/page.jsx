"use client";

import DaftarBooking from "@/app/admin/raportmu/components/DaftarBooking";
import { HalamanRaportMks, useRaportMks } from "@/components/mks/raportmu/RaportMks";

export default function Page() {
  const { data } = useRaportMks();
  return (
    <HalamanRaportMks judul="Booking" kembali={false}>
      <DaftarBooking raport={data} unitTetap />
    </HalamanRaportMks>
  );
}
