"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { keluarAkun } from "@/lib/akun";
import { useKembali } from "@/lib/kembali";
import {
  Archive,
  ArrowLeftRight,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  Calculator,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Database,
  FileCheck,
  FileClock,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Files,
  Flame,
  History,
  Home,
  KeyRound,
  Landmark,
  LockKeyhole,
  LogOut,
  Package,
  PackageCheck,
  Phone,
  Send,
  Settings,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Upload,
  UserSearch,
  Users,
  Wallet,
  X,
} from "lucide-react";

// ======================================================
// MENU UTAMA
// ======================================================

const mainMenus = [
  { label: "Dashboard", href: "/admin/dashboard", icon: Home },
  { label: "My Work", href: "/admin/my-work", icon: BriefcaseBusiness },
  { label: "Advis", href: "/admin/advis", icon: FileText },
  { label: "List Pembukaan Blokir", href: "/admin/blokiran", icon: LockKeyhole },
  { label: "Assesoir PK", href: "/admin/assesoir-pk", icon: Files },
  {
    label: "Pelunasan Pinjaman",
    href: "/admin/pelunasan-pinjaman",
    icon: Wallet,
  },
  { label: "Surat Keluar Unit", href: "/admin/surat-keluar", icon: Send },
];

// ======================================================
// GRUP MENU
// ======================================================

const menuSections = [
  {
    id: "database-pk",
    label: "Database PK",
    icon: Database,
    items: [
      { label: "Data PK", href: "/admin/pk", icon: FileSpreadsheet },
      {
        label: "Kelengkapan Dokumen PK",
        href: "/admin/pemeriksaan",
        icon: ClipboardCheck,
      },
      {
        label: "Memo Aktivasi",
        href: "/admin/surat/memo-aktivasi",
        icon: ClipboardList,
      },
    ],
  },
  {
    id: "migrasi",
    label: "Migrasi",
    icon: ArrowLeftRight,
    items: [
      { label: "Preview", href: "/admin/preview-migrasi", icon: FileCheck },
      { label: "Daftar Migrasi Legal", href: "/admin/daftar-migrasi-legal", icon: FileText },
    ],
  },
  {
    id: "agunan",
    label: "Agunan",
    icon: Landmark,
    items: [
      {
        label: "Siatomic & Order Agunan Manual",
        href: "/admin/order-agunan",
        icon: Package,
      },
      {
        label: "Siatomic & Order DMS",
        href: "/admin/order-migrasi-dms",
        icon: Package,
      },
      {
        label: "History Order Agunan",
        href: "/admin/history-order-agunan",
        icon: History,
      },
      {
        label: "Pending Notaris",
        href: "/admin/pending-notaris",
        icon: FileClock,
      },
      { label: "Agunan Aktif", href: "/admin/agunan", icon: Building2 },
      { label: "Agunan Lunas", href: "/admin/agunan-lunas", icon: Archive },
      {
        label: "Serah Terima Agunan Lunas",
        href: "/admin/penyerahan-agunan-lunas",
        icon: PackageCheck,
      },
    ],
  },
  {
    id: "order-asuransi-manual",
    label: "Order Asuransi Manual",
    icon: ShieldCheck,
    items: [
      { label: "Order AII MAGI", href: "/admin/order-asuransi/aii-magi", icon: ShieldCheck },
      { label: "Order Asuransi Kebakaran (AII)", href: "/admin/order-asuransi/kebakaran-aii", icon: Flame },
      { label: "Cover AJK", href: "/admin/cover-ajk", icon: ShieldCheck },
    ],
  },
  {
    id: "surat",
    label: "Surat",
    icon: FileSignature,
    items: [
      {
        label: "Surat Pengantar Roya",
        href: "/admin/surat/pengantar-roya",
        icon: FileText,
      },
      {
        label: "Surat Lunas Kredit Normal",
        href: "/admin/surat/surat-lunas",
        icon: FileCheck,
      },
      {
        label: "Surat Peringatan (SP)",
        href: "/admin/surat/surat-peringatan",
        icon: FileText,
      },
      {
        label: "Surat Underlying LMAP",
        href: "/admin/surat/underlying-lmap",
        icon: Files,
      },
    ],
  },
  {
    id: "bast",
    label: "BAST",
    icon: PackageCheck,
    items: [
      { label: "BAST Notaris", href: "/admin/surat/bast-notaris", icon: Files },
      { label: "BAST User ID", href: "/admin/surat/bast-user-id", icon: KeyRound },
      { label: "BAST Agunan Lunas", href: "/admin/bast-agunan-lunas", icon: FileCheck },
      { label: "BAST Moral Obligasi", href: "/admin/surat/bast-moral", icon: FileSignature },
      { label: "BAST Pengambilan Agunan", href: "/admin/surat/bast-ambil-agunan", icon: Package },
    ],
  },
  {
    id: "raportmu",
    label: "RaportMU",
    icon: FileSpreadsheet,
    items: [
      { label: "Unggah Data", href: "/admin/raportmu", icon: Upload, persis: true },
      { label: "Kol > 1", href: "/admin/raportmu/kol", icon: TrendingDown },
      { label: "Easy Call", href: "/admin/raportmu/easy-call", icon: Phone },
      { label: "Booking", href: "/admin/raportmu/booking", icon: CalendarDays },
      { label: "Jatuh Tempo", href: "/admin/raportmu/jatuh-tempo", icon: Clock3 },
      { label: "Pinjaman Aktif", href: "/admin/raportmu/aktif", icon: Users },
      { label: "Pantau Pinjaman SGP", href: "/admin/raportmu/pantau", icon: UserSearch },
      { label: "Rekap Produktivitas Mikro", href: "/admin/raportmu/rekap", icon: BarChart3 },
    ],
  },
  {
    id: "laporan",
    label: "Laporan",
    icon: BarChart3,
    items: [
      {
        label: "Laporan AGF Cukup Belum Posting",
        href: "/admin/laporan-agf",
        icon: ClipboardList,
      },
      {
        label: "Laporan AGF Kurang",
        href: "/admin/agf-kurang",
        icon: Wallet,
      },
      {
        label: "Komitmen DG to 2A",
        href: "/admin/komitmen-dg2a",
        icon: TrendingDown,
      },
      {
        label: "Laporan Upgrade",
        href: "/admin/laporan-upgrade",
        icon: TrendingUp,
      },
      {
        label: "Laporan Pipeline",
        href: "/admin/laporan-pipeline",
        icon: CalendarDays,
      },
      {
        label: "Update JAPS",
        href: "/admin/update-japs",
        icon: FileSpreadsheet,
      },
      {
        label: "Laporan Booking dan Aktivasi",
        href: "/admin/booking-harian",
        icon: FileText,
      },
    ],
  },
  {
    id: "operasional",
    label: "Operasional",
    icon: BriefcaseBusiness,
    items: [
      {
        label: "Kelola PDF",
        href: "/admin/kelola-pdf",
        icon: Files,
      },
      {
        label: "Pengajuan Lembur",
        href: "/admin/pengajuan-lembur-mka",
        icon: Clock3,
      },
    ],
  },
  {
    id: "master-data",
    label: "Master Data",
    icon: Database,
    items: [
      { label: "Unit", href: "/admin/master-unit", icon: Building2 },
      { label: "Pegawai Unit", href: "/admin/pegawai-unit", icon: Users },
      { label: "Notaris", href: "/admin/notaris", icon: Landmark },
      { label: "Asuradur", href: "/admin/asuradur", icon: Landmark },
      { label: "Account", href: "/admin/account", icon: KeyRound },
    ],
  },
  {
    id: "kalkulator",
    label: "Kalkulator",
    icon: Calculator,
    items: [
      {
        label: "Kalkulator AMFS",
        href: "/admin/rumus/amfs",
        icon: Calculator,
      },
      {
        label: "Kalkulator AII MAGI",
        href: "/admin/rumus/aii-magi",
        icon: Calculator,
      },
      {
        label: "Kalkulator Pra Pencairan",
        href: "/admin/rumus/pra-pencairan",
        icon: FileSpreadsheet,
      },
    ],
  },
  {
    id: "pengaturan-sistem",
    label: "Pengaturan Sistem",
    icon: Settings,
    items: [
      { label: "Pengguna", href: "/admin/pengguna", icon: Users },
      { label: "Audit Log", href: "/admin/audit-log", icon: FileClock },
      { label: "Backup & Export", href: "/admin/backup", icon: Archive },
      { label: "Template & Import", href: "/admin/import-data", icon: Files },
      {
        label: "Pindah Cabang",
        href: "/admin/pindah-cabang",
        icon: ArrowLeftRight,
      },
      { label: "Pengaturan", href: "/admin/pengaturan", icon: Settings },
    ],
  },
];

// ======================================================
// PEMERIKSAAN HALAMAN AKTIF
// ======================================================

// persis: hanya aktif di alamat itu sendiri, tidak di halaman di bawahnya
function isPathActive(pathname, { href, persis }) {
  if (!pathname || !href) return false;
  if (persis) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function sectionHasActiveItem(pathname, section) {
  return section.items.some((item) => isPathActive(pathname, item));
}

// ======================================================
// SIDEBAR UTAMA
// ======================================================

export default function Sidebar({ open = false, onClose }) {
  const pathname = usePathname();
  useKembali(onClose, open);

  const [expandedSections, setExpandedSections] = useState(() => {
    const initial = {};
    menuSections.forEach((section) => {
      initial[section.id] = false;
    });
    return initial;
  });

  useEffect(() => {
    const activeSection = menuSections.find((section) =>
      sectionHasActiveItem(pathname, section),
    );

    setExpandedSections(() => {
      const next = {};
      menuSections.forEach((section) => {
        next[section.id] = section.id === activeSection?.id;
      });
      return next;
    });
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open, onClose]);

  const toggleSection = (sectionId) => {
    setExpandedSections((previous) => {
      const isCurrentlyOpen = previous[sectionId];
      const next = {};

      menuSections.forEach((section) => {
        next[section.id] = !isCurrentlyOpen && section.id === sectionId;
      });

      return next;
    });
  };

  const handleNavigate = () => {
    onClose?.();
  };

  const handleLogout = () => {
    onClose?.();
    keluarAkun();
  };

  return (
    <>
      {/* Overlay mobile */}
      <button
        type="button"
        aria-label="Tutup menu"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden ${
          open
            ? "visible opacity-100"
            : "invisible pointer-events-none opacity-0"
        }`}
      />

      {/* Sidebar */}
      <aside
        aria-label="Navigasi utama"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[280px] max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-[translate,visibility] duration-300 ease-out lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-[260px] lg:max-w-none lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full max-lg:invisible"
        }`}
      >
        {/* Header */}
        <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-slate-100 px-5">
          <Link
            href="/admin/dashboard"
            onClick={handleNavigate}
            className="flex min-w-0 items-center gap-3"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#174C40] text-white shadow-sm">
              <Landmark size={21} strokeWidth={2.2} />
            </div>

            <div className="min-w-0">
              <div className="text-[17px] font-bold tracking-[0.08em] text-slate-800">
                JOSJIS
              </div>
              <div className="mt-0.5 text-[10px] font-medium tracking-[0.16em] text-slate-400">
                AGUNAN MANAGEMENT
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup sidebar"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 lg:hidden"
          >
            <X size={19} />
          </button>
        </div>

        {/* Navigasi */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            {mainMenus.map((item) => (
              <SidebarLink
                key={item.href}
                item={item}
                active={isPathActive(pathname, item)}
                onNavigate={handleNavigate}
              />
            ))}
          </div>

          <div className="mt-5 space-y-1">
            {menuSections.map((section) => {
              const SectionIcon = section.icon;
              const expanded = Boolean(expandedSections[section.id]);
              const hasActiveItem = sectionHasActiveItem(pathname, section);

              return (
                <div key={section.id}>
                  <button
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    aria-expanded={expanded}
                    className={`group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 ${
                      hasActiveItem
                        ? "bg-[#174C40]/[0.07] text-[#174C40]"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <SectionIcon
                      size={18}
                      strokeWidth={1.9}
                      className={`shrink-0 ${
                        hasActiveItem
                          ? "text-[#174C40]"
                          : "text-slate-400 group-hover:text-slate-600"
                      }`}
                    />

                    <span className="min-w-0 flex-1 text-[12px] font-bold uppercase tracking-[0.075em]">
                      {section.label}
                    </span>

                    <ChevronRight
                      size={16}
                      className={`shrink-0 text-slate-400 transition-transform duration-200 ${
                        expanded ? "rotate-90" : ""
                      }`}
                    />
                  </button>

                  {expanded && (
                    <div className="gerak-submenu ml-[21px] mt-1 space-y-1 border-l border-slate-200 py-1 pl-3">
                      {section.items.map((item) => (
                        <SidebarLink
                          key={item.href}
                          item={item}
                          active={isPathActive(pathname, item)}
                          nested
                          onNavigate={handleNavigate}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 p-3">
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#174C40]/10 text-[#174C40]">
              <Landmark size={16} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-700">
                JOSJIS
              </p>
              <p className="mt-0.5 truncate text-[10px] text-slate-400">
                Sistem Informasi Agunan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600"
          >
            <LogOut size={18} strokeWidth={1.9} />
            <span>Keluar</span>
          </button>
        </div>
      </aside>
    </>
  );
}

// ======================================================
// ITEM MENU
// ======================================================

function SidebarLink({ item, active, nested = false, onNavigate }) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 transition-colors duration-150 ${
        nested ? "text-[12px]" : "text-[13px]"
      } ${
        active
          ? "bg-[#174C40] font-semibold text-white shadow-sm shadow-[#174C40]/10"
          : "font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      {active && (
        <span className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-white/80" />
      )}

      {Icon && (
        <Icon
          size={nested ? 16 : 18}
          strokeWidth={active ? 2.1 : 1.8}
          className={`shrink-0 ${
            active ? "text-white" : "text-slate-400 group-hover:text-slate-600"
          }`}
        />
      )}

      <span className="min-w-0 flex-1 leading-5">{item.label}</span>
    </Link>
  );
}
