"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { BukaBlokirProvider } from "@/components/admin/BukaBlokir";
import DataKol from "../components/DataKol";
import FileRaport from "../components/FileRaport";
import { useRaport } from "../components/RaportProvider";
import TombolProses from "../components/TombolProses";

const TagihanKol = dynamic(() => import("../components/TagihanKol"));

export default function Page() {
  const { raport, proses } = useRaport();
  const [tab, setTab] = useState("data");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Kol &gt; 1</h1>
        <p className="mt-0.5 text-sm text-zinc-500">Kol 2A, 2B, 2C, 3, 4, dan 5 di JKK 1 dan JKK 2.</p>
      </div>
      <FileRaport />
      {raport ? <TombolProses jenis="kol" /> : null}

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-200/70 p-1 sm:inline-grid">
        {[
          ["data", "Daftar debitur"],
          ["tagihan", "Kirim tagihan WA"],
        ].map(([id, teks]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`h-11 rounded-lg px-5 text-sm font-semibold sm:h-10 ${tab === id ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600"}`}
          >
            {teks}
          </button>
        ))}
      </div>

      {tab === "data" ? (
        <BukaBlokirProvider>
          <DataKol />
        </BukaBlokirProvider>
      ) : raport && proses.kol ? (
        <TagihanKol file={raport} />
      ) : (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
          Proses Kol &gt; 1 dulu, lalu tagihannya bisa dikirim dari sini.
        </p>
      )}
    </div>
  );
}
