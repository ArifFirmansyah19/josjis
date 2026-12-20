"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3, Phone, TrendingDown, UserSearch, Users } from "lucide-react";
import FileRaport from "./components/FileRaport";
import { useRaport } from "./components/RaportProvider";
import TombolProses from "./components/TombolProses";

const MENU = [
  { href: "/admin/raportmu/kol", nama: "Kol > 1", icon: TrendingDown, jenis: "kol" },
  { href: "/admin/raportmu/easy-call", nama: "Easy Call", icon: Phone, jenis: "ec" },
  { href: "/admin/raportmu/booking", nama: "Booking", icon: CalendarDays },
  { href: "/admin/raportmu/jatuh-tempo", nama: "Jatuh Tempo", icon: Clock3 },
  { href: "/admin/raportmu/aktif", nama: "Pinjaman Aktif", icon: Users },
  { href: "/admin/raportmu/pantau", nama: "Pantau Pinjaman SGP", icon: UserSearch },
];

export default function RaportMuPage() {
  const { raport } = useRaport();
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">RaportMU</h1>
      </div>
      <FileRaport />

      {raport ? (
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
          {MENU.map(({ href, nama, icon: Icon, jenis }) => (
            <li key={href} className="px-4 py-3.5">
              <Link href={href} className="group flex items-center gap-3">
                <Icon size={20} className="shrink-0 text-[#174C40]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-zinc-900 group-hover:underline">{nama}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-[#174C40]">Buka</span>
                <ChevronRight size={18} className="shrink-0 text-zinc-400" />
              </Link>
              {jenis ? (
                <div className="mt-2.5 pl-8">
                  <TombolProses jenis={jenis} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
