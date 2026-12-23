"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import FotoAkun from "@/components/akun/FotoAkun";
import { useAkun } from "@/lib/akun";
import { PencatatHalaman, useKembali } from "@/lib/kembali";
import NavBawah from "@/components/NavBawah";
import {
  Archive,
  BarChart3,
  Calculator,
  CalendarDays,
  Database,
  FileSpreadsheet,
  FileText,
  Files,
  Flame,
  FolderOpen,
  Gauge,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Settings,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

// menu tiap peran
const MENU_MKS = [
  {
    judul: "Menu",
    items: [
      { label: "Dashboard", href: "/mks/dashboard", icon: LayoutDashboard },
      { label: "Advis", href: "/mks/advis", icon: FileText },
      { label: "Database PK", href: "/mks/data-pk", icon: Database },
      { label: "RaportMU", href: "/mks/raportmu", icon: FileSpreadsheet },
      { label: "AGF Kurang", href: "/mks/agf-kurang", icon: Wallet },
      { label: "Rencana Pipeline", href: "/mks/pipeline", icon: CalendarDays },
      { label: "Data Agunan Lunas", href: "/mks/agunan-lunas", icon: Archive },
      { label: "Assesoir PK", href: "/mks/assesoir-pk", icon: Files },
    ],
  },
  {
    judul: "Siatomic & Order Agunan",
    items: [
      { label: "Order Agunan Manual", href: "/mks/request-order-agunan", icon: PackageCheck },
      { label: "Order DMS", href: "/mks/order-dms", icon: PackageCheck },
    ],
  },
  {
    judul: "Order Asuransi Manual",
    items: [
      { label: "Order AII MAGI", href: "/mks/order-asuransi/aii-magi", icon: ShieldCheck },
      { label: "Order Kebakaran (AII)", href: "/mks/order-asuransi/kebakaran-aii", icon: Flame },
    ],
  },
  {
    judul: "Kalkulator",
    items: [
      { label: "Kalkulator AMFS", href: "/mks/kalkulator-amfs", icon: Calculator },
      { label: "Kalkulator AII MAGI", href: "/mks/kalkulator-aii-magi", icon: Calculator },
    ],
  },
  {
    judul: "Lainnya",
    items: [
      { label: "Kelola PDF", href: "/mks/kelola-pdf", icon: FolderOpen },
      { label: "Pengaturan", href: "/mks/pengaturan", icon: Settings },
    ],
  },
];

const MENU_PENGAWAS = [
  {
    judul: "Menu",
    items: [
      { label: "Dashboard", href: "/pengawas/dashboard", icon: LayoutDashboard },
      { label: "Rencana Pipeline", href: "/pengawas/pipeline", icon: CalendarDays },
      { label: "Kol > 1", href: "/pengawas/raportmu/kol", icon: TrendingDown },
      { label: "Booking", href: "/pengawas/raportmu/booking", icon: Wallet },
      { label: "Laporan Upgrade", href: "/pengawas/laporan-upgrade", icon: TrendingUp },
      { label: "AGF Kurang", href: "/pengawas/agf-kurang", icon: Wallet },
      { label: "Komitmen DG to 2A", href: "/pengawas/komitmen-dg2a", icon: TrendingDown },
      { label: "Cover AJK", href: "/pengawas/cover-ajk", icon: ShieldCheck },
      { label: "Rekap Produktivitas Mikro", href: "/pengawas/rekap", icon: BarChart3 },
      { label: "Pengaturan", href: "/pengawas/pengaturan", icon: Settings },
    ],
  },
];

const PERAN = {
  MKS: { nama: "MKS", dasar: "/mks", menu: MENU_MKS },
  PENGAWAS: { nama: "Pengawas", dasar: "/pengawas", menu: MENU_PENGAWAS },
};

const aktif = (pathname, href) => pathname === href || pathname?.startsWith(`${href}/`);

function useLogout() {
  const [keluar, setKeluar] = useState(false);
  async function logout() {
    if (keluar) return;
    setKeluar(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      const hasil = await res.json().catch(() => null);
      if (!res.ok || !hasil?.success) {
        alert(hasil?.error || "Logout gagal. Silakan coba lagi.");
        setKeluar(false);
        return;
      }
      window.location.replace("/login");
    } catch {
      alert("Tidak dapat terhubung ke server. Silakan coba lagi.");
      setKeluar(false);
    }
  }
  return { keluar, logout };
}

function SidebarIsi({ peran, nama, unitNama, onNavigate }) {
  const pathname = usePathname();
  const { keluar, logout } = useLogout();

  return (
    <>
      <Link
        href={`${peran.dasar}/dashboard`}
        onClick={onNavigate}
        title="Ke dashboard"
        className="flex h-[76px] shrink-0 items-center gap-3 border-b border-slate-100 px-5 hover:bg-slate-50"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#174C40] text-white shadow-sm">
          <Landmark size={21} strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <div className="text-[17px] font-bold tracking-[0.08em] text-slate-800">JOSJIS</div>
          <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400">Portal {peran.nama}</div>
        </div>
      </Link>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {peran.menu.map((g) => (
          <div key={g.judul} className="mb-4">
            <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{g.judul}</p>
            <div className="space-y-0.5">
              {g.items.map((item) => {
                const Icon = item.icon;
                const on = aktif(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={on ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      on ? "bg-[#174C40] text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.9} className={`shrink-0 ${on ? "text-white" : "text-slate-400"}`} />
                    <span className="min-w-0 truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-slate-100 p-3">
        <div className="mb-2 rounded-xl bg-slate-50 px-3 py-3">
          <p className="truncate text-xs font-semibold text-slate-700">{nama}</p>
          <p className="mt-0.5 truncate text-[10px] text-slate-400">{peran.nama} · {unitNama}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          disabled={keluar}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
        >
          <LogOut size={18} strokeWidth={1.9} />
          <span>{keluar ? "Keluar…" : "Keluar"}</span>
        </button>
      </div>
    </>
  );
}

/** Bingkai halaman akun MKS dan Pengawas. peran: "MKS" atau "PENGAWAS". */
export default function MksLayoutClient({ peran = "MKS", nama, unitNama, children }) {
  const p = PERAN[peran];
  const akun = useAkun();
  const [buka, setBuka] = useState(false);
  const { keluar, logout } = useLogout();
  const pathname = usePathname();
  useKembali(() => setBuka(false), buka);

  // tutup laci menu saat pindah halaman
  useEffect(() => {
    setBuka(false);
  }, [pathname]);

  // sama seperti laci admin: halaman di belakang tidak ikut tergulir, Escape menutup
  useEffect(() => {
    if (!buka) return undefined;
    const semula = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (event) => event.key === "Escape" && setBuka(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = semula;
      window.removeEventListener("keydown", esc);
    };
  }, [buka]);

  return (
    <div className="mks-ui ada-nav-bawah flex min-h-screen w-full bg-slate-50 text-zinc-900" style={{ "--lebar-menu": "250px" }}>
      <PencatatHalaman />
      {/* overlay HP */}
      <button
        type="button"
        aria-label="Tutup menu"
        onClick={() => setBuka(false)}
        className={`fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] transition-opacity lg:hidden ${
          buka ? "visible opacity-100" : "pointer-events-none invisible opacity-0"
        }`}
      />

      <aside
        aria-label={`Navigasi ${p.nama}`}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[270px] max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-[translate,visibility] duration-300 ease-out lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-[250px] lg:translate-x-0 ${
          buka ? "translate-x-0" : "-translate-x-full max-lg:invisible"
        }`}
      >
        <button
          type="button"
          onClick={() => setBuka(false)}
          aria-label="Tutup sidebar"
          className="absolute right-3 top-4 flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X size={19} />
        </button>
        <SidebarIsi peran={p} nama={nama} unitNama={unitNama} onNavigate={() => setBuka(false)} />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip">
        {/* topbar (gaya header dashboard) */}
        <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-2 px-3 sm:px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBuka(true)}
                aria-label="Buka menu"
                className="hidden"
              >
                <Menu size={21} />
              </button>
              <Link href={`${p.dasar}/dashboard`} className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white">
                  <Gauge size={21} />
                </span>
                <span className="min-w-0">
                  <span className="block text-base font-extrabold leading-tight tracking-wide text-slate-900">JOSJIS</span>
                  <span className="block truncate text-[10px] font-semibold tracking-[0.13em] text-emerald-700">OPERASIONAL MIKRO</span>
                </span>
              </Link>
            </div>

            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
              <Link href={`${p.dasar}/pengaturan`} title="Pengaturan akun" className="flex min-w-0 items-center gap-2 rounded-full sm:gap-3">
                <span className="hidden min-w-0 text-right sm:block">
                  <span className="block max-w-[220px] truncate text-xs font-semibold text-slate-800">{nama}</span>
                  <span className="block max-w-[220px] truncate text-[11px] text-slate-500">{unitNama}</span>
                </span>
                <FotoAkun src={akun?.foto} className="h-9 w-9 !rounded-full" />
              </Link>
              <button
                type="button"
                onClick={logout}
                disabled={keluar}
                aria-label="Keluar"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60 sm:h-auto sm:w-auto sm:rounded-lg sm:px-3 sm:py-2"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">{keluar ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          </div>
        </header>

        <div className="isi-halaman w-full min-w-0 flex-1">{children}</div>
      </div>

      <NavBawah peran={peran} onMenu={() => setBuka(true)} menuTerbuka={buka} />
    </div>
  );
}
