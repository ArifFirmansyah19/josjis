"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PencatatHalaman, useKembali } from "@/lib/kembali";
import {
  Archive,
  Calculator,
  Database,
  FileText,
  Files,
  FolderOpen,
  Gauge,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Settings,
  UserRound,
  X,
} from "lucide-react";

// menu MKS
const GRUP_MENU = [
  {
    judul: "Menu",
    items: [
      { label: "Dashboard", href: "/mks/dashboard", icon: LayoutDashboard },
      { label: "Advis", href: "/mks/advis", icon: FileText },
      { label: "Database PK", href: "/mks/data-pk", icon: Database },
      { label: "Data Agunan Lunas", href: "/mks/agunan-lunas", icon: Archive },
      { label: "Siatomic & Request Order Agunan", href: "/mks/request-order-agunan", icon: PackageCheck },
      { label: "Assesoir PK", href: "/mks/assesoir-pk", icon: Files },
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

function SidebarIsi({ nama, unitNama, onNavigate }) {
  const pathname = usePathname();
  const { keluar, logout } = useLogout();

  return (
    <>
      <Link
        href="/mks/dashboard"
        onClick={onNavigate}
        title="Ke dashboard"
        className="flex h-[76px] shrink-0 items-center gap-3 border-b border-slate-100 px-5 hover:bg-slate-50"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#174C40] text-white shadow-sm">
          <Landmark size={21} strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <div className="text-[17px] font-bold tracking-[0.08em] text-slate-800">JOSJIS</div>
          <div className="mt-0.5 text-[10px] font-medium tracking-[0.16em] text-slate-400">PORTAL MKS</div>
        </div>
      </Link>

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {GRUP_MENU.map((g) => (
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
                    className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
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
          <p className="mt-0.5 truncate text-[10px] text-slate-400">MKS · {unitNama}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          disabled={keluar}
          className="flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
        >
          <LogOut size={18} strokeWidth={1.9} />
          <span>{keluar ? "Keluar…" : "Keluar"}</span>
        </button>
      </div>
    </>
  );
}

export default function MksLayoutClient({ nama, unitNama, children }) {
  const [buka, setBuka] = useState(false);
  const { keluar, logout } = useLogout();
  const pathname = usePathname();
  useKembali(() => setBuka(false), buka);

  // tutup laci menu saat pindah halaman
  useEffect(() => {
    setBuka(false);
  }, [pathname]);

  return (
    <div className="mks-ui flex min-h-screen w-full bg-slate-50 text-zinc-900">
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
        aria-label="Navigasi MKS"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[270px] max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-[250px] lg:translate-x-0 ${
          buka ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button
          type="button"
          onClick={() => setBuka(false)}
          aria-label="Tutup sidebar"
          className="absolute right-3 top-5 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X size={19} />
        </button>
        <SidebarIsi nama={nama} unitNama={unitNama} onNavigate={() => setBuka(false)} />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip">
        {/* topbar (gaya header dashboard) */}
        <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-2 px-2 sm:px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBuka(true)}
                aria-label="Buka menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                <Menu size={21} />
              </button>
              <Link href="/mks/dashboard" className="flex min-w-0 items-center gap-2.5">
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
              <Link href="/mks/pengaturan" title="Pengaturan akun" className="flex min-w-0 items-center gap-2 rounded-full sm:gap-3">
                <span className="hidden min-w-0 text-right sm:block">
                  <span className="block max-w-[220px] truncate text-xs font-semibold text-slate-800">{nama}</span>
                  <span className="block max-w-[220px] truncate text-[11px] text-slate-500">{unitNama}</span>
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
                  <UserRound size={18} />
                </span>
              </Link>
              <button
                type="button"
                onClick={logout}
                disabled={keluar}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
              >
                <LogOut size={15} />
                <span>{keluar ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          </div>
        </header>

        <div className="w-full min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
