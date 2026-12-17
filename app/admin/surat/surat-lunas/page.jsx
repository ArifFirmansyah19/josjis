"use client";

import { Clock3 } from "lucide-react";

export default function Page() {
  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Surat Lunas Kredit Normal</h1>
        <p className="mt-0.5 text-xs text-zinc-500">Surat keterangan lunas untuk kredit dengan kolektibilitas normal.</p>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
        <Clock3 className="h-8 w-8 text-zinc-300" />
        <p className="mt-3 text-sm font-semibold text-zinc-700">Halaman ini sedang disiapkan</p>
        <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
          Format surat akan dibuat setelah contoh dokumennya tersedia.
        </p>
      </div>
    </div>
  );
}
