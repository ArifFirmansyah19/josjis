"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Sub-menu yang bisa digeser kiri-kanan di HP, menempel di bawah kepala halaman (gaya tab aplikasi). */
export default function SubMenuGeser({ items, label = "Sub menu", rapat = false }) {
  const pathname = usePathname();
  const aktif = (it) => (it.persis ? pathname === it.href : pathname === it.href || pathname?.startsWith(`${it.href}/`));
  return (
    <nav
      aria-label={label}
      className={`sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 border-b border-zinc-200/80 bg-white/95 backdrop-blur lg:hidden ${
        rapat ? "" : "-mx-3 -mt-3 mb-3 sm:top-20 sm:-mx-6 sm:-mt-6 sm:mb-5"
      }`}
    >
      <div className="flex gap-1.5 overflow-x-auto px-3 py-2 [scrollbar-width:none] sm:px-6">
        {items.map((it) => {
          const on = aktif(it);
          return (
            <Link
              key={it.href}
              href={it.href}
              aria-current={on ? "page" : undefined}
              className={`inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${
                on ? "bg-[#174C40] text-white" : "bg-zinc-100 text-zinc-700 active:bg-zinc-200"
              }`}
            >
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
