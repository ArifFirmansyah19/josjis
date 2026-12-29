"use client";

import Link from "next/link";
import { useJumlahPengingat } from "@/lib/pengingat";
import { usePathname } from "next/navigation";
import {
  BriefcaseBusiness,
  CalendarDays,
  Database,
  FileSpreadsheet,
  FileText,
  Home,
  LayoutGrid,
  LockKeyhole,
  TrendingDown,
  Wallet,
} from "lucide-react";

/*
 * Navigasi bawah gaya aplikasi HP (tampil di bawah lebar laptop).
 * Tab "Menu" (paling kiri) membuka laci menu lengkap; Beranda di tengah.
 */
const TAB = {
  ADMIN: [
    { label: "Pekerjaan", href: "/admin/my-work", icon: BriefcaseBusiness },
    { label: "Beranda", href: "/admin/dashboard", icon: Home },
    { label: "RaportMU", href: "/admin/raportmu", icon: FileSpreadsheet },
    { label: "Blokir", href: "/admin/blokiran", icon: LockKeyhole },
  ],
  MKS: [
    { label: "Advis", href: "/mks/advis", icon: FileText },
    { label: "Beranda", href: "/mks/dashboard", icon: Home },
    { label: "Data PK", href: "/mks/data-pk", icon: Database },
    { label: "RaportMU", href: "/mks/raportmu", icon: FileSpreadsheet },
  ],
  PENGAWAS: [
    { label: "Kol > 1", href: "/pengawas/raportmu/kol", icon: TrendingDown },
    { label: "Beranda", href: "/pengawas/dashboard", icon: Home },
    { label: "Booking", href: "/pengawas/raportmu/booking", icon: Wallet },
    { label: "Pipeline", href: "/pengawas/pipeline", icon: CalendarDays },
  ],
};

const aktif = (pathname, href) => pathname === href || pathname?.startsWith(`${href}/`);

/** pengingat yang belum dicentang, di pojok tombol Menu */
function AngkaMenu() {
  const n = useJumlahPengingat();
  if (!n) return null;
  return (
    <span className="pointer-events-none absolute right-[calc(50%-1.6rem)] top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
      {n > 99 ? "99+" : n}
    </span>
  );
}

export default function NavBawah({ peran = "ADMIN", onMenu, menuTerbuka = false }) {
  const pathname = usePathname();
  const tab = TAB[peran] || TAB.ADMIN;
  const adaYangAktif = tab.some((t) => aktif(pathname, t.href));

  const kelasTab = (on) =>
    `nav-bawah-tab group flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl pt-1.5 text-[11px] font-semibold transition-colors ${
      on ? "text-[#174C40]" : "text-zinc-500"
    }`;
  const pil = (on) =>
    `flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200 ${on ? "bg-emerald-100" : "group-active:bg-zinc-100"}`;

  return (
    <nav
      aria-label="Navigasi utama"
      className="nav-bawah fixed inset-x-0 bottom-0 z-[35] border-t border-zinc-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_rgba(0,0,0,0.05)] backdrop-blur-md lg:hidden print:hidden"
    >
      <div className="mx-auto flex h-16 max-w-xl items-stretch px-1">
        {/* Menu di kiri, searah dengan laci menu yang muncul dari kiri */}
        <button type="button" onClick={onMenu} aria-expanded={menuTerbuka} aria-label="Buka semua menu" className={`relative ${kelasTab(menuTerbuka || !adaYangAktif)}`}>
          <span className={pil(menuTerbuka || !adaYangAktif)}>
            <LayoutGrid size={20} strokeWidth={menuTerbuka || !adaYangAktif ? 2.4 : 2} />
          </span>
          {peran === "ADMIN" ? <AngkaMenu /> : null}
          <span>Menu</span>
        </button>
        {tab.map((t) => {
          const on = aktif(pathname, t.href);
          const Ikon = t.icon;
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={kelasTab(on)}>
              <span className={pil(on)}>
                <Ikon size={20} strokeWidth={on ? 2.4 : 2} />
              </span>
              <span className="max-w-full truncate px-0.5">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
