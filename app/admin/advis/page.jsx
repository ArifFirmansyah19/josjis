"use client";

import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  FileCheck2,
  Flame,
  HeartPulse,
  Landmark,
  Phone,
} from "lucide-react";

const advisMenus = [
  {
    title: "Advis Pelunasan",
    description: "Membuat dan mencetak Advis Pelunasan Pinjaman.",
    href: "/admin/advis/pelunasan",
    icon: FileCheck2,
  },
  {
    title: "Advis Easy Call",
    description: "Pengelolaan Advis dari proses Easy Call.",
    href: "/admin/advis/easycoll",
    icon: Phone,
  },
  {
    title: "Advis Angsuran",
    description: "Membuat dan mencetak Advis Angsuran.",
    href: "/admin/advis/angsuran",
    icon: CalendarDays,
  },
  {
    title: "Advis Notaris",
    description: "Pengelolaan Advis yang berkaitan dengan Notaris.",
    href: "/admin/advis/notaris",
    icon: Landmark,
  },
  {
    title: "Advis Asuransi Kebakaran",
    description: "Membuat dan mengelola Advis Asuransi Kebakaran.",
    href: "/admin/advis/asuransi-kebakaran",
    icon: Flame,
  },
  {
    title: "Advis Asuransi Jiwa",
    description: "Membuat dan mengelola Advis Asuransi Jiwa.",
    href: "/admin/advis/asuransi-jiwa",
    icon: HeartPulse,
  },
];

export default function AdvisPage() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-2xl">
      <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Advis</h1>
      <p className="mt-0.5 text-[13px] text-slate-500">Pilih advis yang ingin dibuat, dicetak, atau dikelola.</p>

      <nav aria-label="Jenis advis" className="mt-5 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
        <ul className="divide-y divide-slate-100">
          {advisMenus.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="group flex min-h-[68px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[#174C40]/[0.04] focus-visible:bg-[#174C40]/[0.06] focus-visible:outline-none active:bg-[#174C40]/[0.08]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#174C40] text-white">
                    <Icon size={20} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-slate-900">{item.title.replace(/^Advis /, "")}</span>
                    <span className="block truncate text-[13px] text-slate-500">{item.description}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-slate-300 transition-colors group-hover:text-[#174C40]" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </main>
  );
}
