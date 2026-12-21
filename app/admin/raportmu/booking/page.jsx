"use client";

import DaftarBooking from "../components/DaftarBooking";
import FileRaport from "../components/FileRaport";
import { useRaport } from "../components/RaportProvider";

export default function Page() {
  const { raport } = useRaport();
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Booking</h1>
      <FileRaport />
      {raport ? <DaftarBooking raport={raport} aturTarget /> : null}
    </div>
  );
}
