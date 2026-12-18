"use client";

import dynamic from "next/dynamic";
import FileRaport from "../components/FileRaport";
import { useRaport } from "../components/RaportProvider";

const Isi = dynamic(() => import("../components/EasyCallModal"));

export default function Page() {
  const { raport } = useRaport();
  return (
    <div className="space-y-4">
      <FileRaport />
      {raport ? <Isi file={raport} /> : null}
    </div>
  );
}
