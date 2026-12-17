"use client";

import { Clock3 } from "lucide-react";

export default function Page() {
  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Order AII MAGI</h1>
        <p className="mt-0.5 text-xs text-zinc-500">Order manual asuransi AII MAGI (Proteksi Kecelakaan Diri Plus).</p>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
        <Clock3 className="h-8 w-8 text-zinc-300" />
        <p className="mt-3 text-sm font-semibold text-zinc-700">Halaman ini sedang disiapkan</p>
        <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">
          Isi dan alur order akan dibuat setelah format atau kebutuhannya tersedia.
        </p>
      </div>
    </div>
  );
}
