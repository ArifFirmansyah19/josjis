"use client";

import { useMemo } from "react";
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
      <PkManager unit={unit} isAdmin={false} mksId={mksId} mksOptions={mksOptions} />
    </main>
  );
}
