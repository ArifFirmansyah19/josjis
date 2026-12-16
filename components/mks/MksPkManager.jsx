"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PkManager from "@/app/admin/pk/components/PkManager";

/**
 * Data PK sisi MKS: memakai komponen PK yang sama dengan Admin.
 * Unit dan identitas MKS ditentukan server dari sesi login. Pembatasan data
 * (hanya PK milik sendiri, tidak bisa ubah data yang dikunci Admin) ditegakkan
 * oleh aturan RLS di database, bukan oleh tampilan ini.
 */
export default function MksPkManager({ unit, mksId, namaMks }) {
  const mksOptions = useMemo(() => [{ value: mksId, label: namaMks || "MKS" }], [mksId, namaMks]);

  return (
    <main className="mx-auto w-full max-w-[1500px] px-4 py-5 sm:px-6">
      <Link
        href="/mks/dashboard"
        className="mb-3 inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
      >
        <ArrowLeft size={14} />
        Dashboard
      </Link>
      <PkManager unit={unit} isAdmin={false} mksId={mksId} mksOptions={mksOptions} />
    </main>
  );
}
