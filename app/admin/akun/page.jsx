"use client";

import GantiPassword from "@/components/akun/GantiPassword";
import KartuAkun from "@/components/akun/KartuAkun";
import { useAkun } from "@/lib/akun";

export default function PengaturanAkunPage() {
  const akun = useAkun();

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Pengaturan akun</h1>

      <KartuAkun>
        {akun ? (
          <dl className="mt-4 grid grid-cols-[110px_1fr] gap-y-2 border-t border-zinc-100 pt-4 text-sm">
            <dt className="text-zinc-500">Username</dt>
            <dd className="break-all text-zinc-900">{akun.username}</dd>
            <dt className="text-zinc-500">Email</dt>
            <dd className="break-all text-zinc-900">{akun.email}</dd>
          </dl>
        ) : null}
      </KartuAkun>

      <GantiPassword />
    </div>
  );
}
