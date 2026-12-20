"use client";

import Link from "next/link";
import { CalendarDays, ChevronRight, Clock3, Phone, TrendingDown, UserSearch, Users } from "lucide-react";
import { HalamanRaportMks, useRaportMks } from "@/components/mks/raportmu/RaportMks";
import { KOL_LEBIH_1 } from "@/lib/raportmu-lokal";

const MENU = [
  { href: "/mks/raportmu/kol", nama: "Kol > 1", icon: TrendingDown, hitung: (p) => p.filter((b) => KOL_LEBIH_1.includes(b.kol)).length },
  { href: "/mks/raportmu/easy-call", nama: "Easy Call", icon: Phone, hitung: (p) => p.filter((b) => /^easy/i.test(b.easyCall)).length },
  { href: "/mks/raportmu/booking", nama: "Booking", icon: CalendarDays },
  { href: "/mks/raportmu/jatuh-tempo", nama: "Jatuh Tempo", icon: Clock3 },
  { href: "/mks/raportmu/aktif", nama: "Pinjaman Aktif", icon: Users, hitung: (p) => p.length },
  { href: "/mks/raportmu/pantau", nama: "Pantau Pinjaman", icon: UserSearch },
];

export default function Page() {
  const { data } = useRaportMks();
  return (
    <HalamanRaportMks judul="RaportMU" kembali={false}>
      <ul className="max-w-3xl divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {MENU.map(({ href, nama, icon: Icon, hitung }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-zinc-50">
              <Icon size={20} className="shrink-0 text-[#174C40]" />
              <span className="min-w-0 flex-1 text-sm font-bold text-zinc-900">{nama}</span>
              {hitung ? <span className="text-sm tabular-nums text-zinc-600">{hitung(data?.pinjaman || [])} debitur</span> : null}
              <ChevronRight size={18} className="shrink-0 text-zinc-400" />
            </Link>
          </li>
        ))}
      </ul>
    </HalamanRaportMks>
  );
}
