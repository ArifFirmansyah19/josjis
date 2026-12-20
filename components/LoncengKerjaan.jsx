"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useKerjaan } from "@/lib/kerjaan";
import { useUnit } from "./UnitContext";

/**
 * Jumlah pekerjaan mendesak di unit aktif; diperbarui paling sering tiap 10 menit.
 * Ditunda 10 detik: datanya banyak dan di jaringan HP memperlambat halaman yang sedang dibuka.
 */
export default function LoncengKerjaan() {
  const { activeUnit } = useUnit();
  const { data } = useKerjaan(activeUnit.value, 600_000, 10_000);
  const merah = data?.merah || 0;

  return (
    <Link
      href="/admin/my-work"
      aria-label={merah ? `My Work, ${merah} pekerjaan mendesak` : "My Work"}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
    >
      <Bell className="h-5 w-5" />
      {merah ? (
        <span className="absolute right-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none tabular-nums text-white ring-2 ring-white">
          {merah > 99 ? "99+" : merah}
        </span>
      ) : null}
    </Link>
  );
}
