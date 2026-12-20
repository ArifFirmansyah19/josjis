"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PantauPinjaman from "@/components/PantauPinjaman";
import { useRaportMks } from "@/components/mks/raportmu/RaportMks";

export default function Page() {
  const { buatAdvis } = useRaportMks();
  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-4 px-4 py-5 sm:px-6">
      <div>
        <Link href="/mks/raportmu" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-900">
          <ArrowLeft size={16} /> RaportMU
        </Link>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Pantau Pinjaman</h1>
      </div>
      <PantauPinjaman pribadi onAdvis={buatAdvis} />
    </main>
  );
}
