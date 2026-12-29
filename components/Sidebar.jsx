"use client";

import LogoJosjis from "@/components/LogoJosjis";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useKembali } from "@/lib/kembali";
import { useJumlahPengingat } from "@/lib/pengingat";
import {
  AlarmClock,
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
  ListChecks,
} from "lucide-react";

// ======================================================
// MENU UTAMA
// ======================================================

export const mainMenus = [
  { label: "Dashboard", href: "/admin/dashboard", icon: Home },
  { label: "My Work", href: "/admin/my-work", icon: BriefcaseBusiness },
  { label: "Pengingat", href: "/admin/pengingat", icon: AlarmClock, angka: "pengingat" },
  { label: "Advis", href: "/admin/advis", icon: FileText },
  { label: "Blokiran Pinjaman", href: "/admin/blokiran", icon: LockKeyhole },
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

export const menuSections = [
  {
    id: "database-pk",
    warna: "#2DD4BF",
    label: "Database PK",
    icon: Database,
    items: [
      { label: "Data PK", href: "/admin/pk", icon: FileSpreadsheet, persis: true },
      { label: "Ceklis Data PK", href: "/admin/pk/ceklis", icon: ListChecks },
      { label: "Assesoir PK", href: "/admin/assesoir-pk", icon: Files },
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
    warna: "#818CF8",
    label: "Migrasi",
    icon: ArrowLeftRight,
    items: [
      { label: "Preview", href: "/admin/preview-migrasi", icon: FileCheck },
      { label: "Daftar Migrasi Legal", href: "/admin/daftar-migrasi-legal", icon: FileText },
    ],
  },
  {
    id: "agunan",
    warna: "#FBBF24",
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
    warna: "#38BDF8",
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
    warna: "#FB7185",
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
    warna: "#E879F9",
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
    warna: "#A3E635",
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
    warna: "#A78BFA",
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
    warna: "#FB923C",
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
    warna: "#22D3EE",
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
    warna: "#FACC15",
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
    warna: "#CBD5E1",
    label: "Pengaturan Sistem",
    icon: Settings,
    items: [
      { label: "Pengguna", href: "/admin/pengguna", icon: Users },
      { label: "Backup & Export", href: "/admin/backup", icon: Archive },
      { label: "Template & Import", href: "/admin/import-data", icon: Files },
      {
        label: "Pindah Cabang",
        href: "/admin/pindah-cabang",
        icon: ArrowLeftRight,
      },
    ],
  },
];

// Menu di paling bawah, terpisah dari modul.
export const bottomMenus = [{ label: "Audit Log", href: "/admin/audit-log", icon: FileClock }];

// Halaman yang dibuka dari menu profil (tidak tampil di menu samping), tetap punya judul di bar atas.
const halamanProfil = [{ label: "Pengaturan Sistem", href: "/admin/pengaturan", icon: Settings }];

// ======================================================
// PEMERIKSAAN HALAMAN AKTIF
// ======================================================

// persis: hanya aktif di alamat itu sendiri, tidak di halaman di bawahnya
function isPathActive(pathname, { href, persis }) {
  if (!pathname || !href) return false;
  if (persis) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Halaman aktif untuk judul di bar atas: { section, item } (section null untuk menu utama). */
export function cariHalaman(pathname) {
  const utama = [...mainMenus, ...bottomMenus, ...halamanProfil].find((item) => isPathActive(pathname, item));
  if (utama) return { section: null, item: utama };
  for (const section of menuSections) {
    const cocok = section.items.filter((item) => isPathActive(pathname, item)).sort((a, b) => b.href.length - a.href.length)[0];
    if (cocok) return { section, item: cocok };
  }
  return null;
}

// Warna menu samping. Bawaan: komposisi biru dongker, teal laut, dan arang.
export const TEMA_MENU = [
  { id: "komposisi", nama: "Komposisi", latar: "linear-gradient(180deg, #14234B 0%, #0E3B4A 55%, #1F2630 100%)", teks: "#14234B" },
  { id: "dongker", nama: "Biru dongker", latar: "#14234B", teks: "#14234B" },
  { id: "teal", nama: "Teal laut", latar: "#0E3B4A", teks: "#0E3B4A" },
  { id: "arang", nama: "Arang", latar: "#1F2630", teks: "#1F2630" },
];
const KUNCI_TEMA = "josjis_tema_menu";

function useTemaMenu() {
  const [id, setId] = useState("komposisi");
  useEffect(() => {
    try {
      const simpan = window.localStorage.getItem(KUNCI_TEMA);
      if (TEMA_MENU.some((t) => t.id === simpan)) setId(simpan);
    } catch {
      // tanpa penyimpanan browser: pakai bawaan
    }
  }, []);
  const pilih = (baru) => {
    setId(baru);
    try {
      window.localStorage.setItem(KUNCI_TEMA, baru);
    } catch {
      // abaikan
    }
  };
  return [TEMA_MENU.find((t) => t.id === id) || TEMA_MENU[0], pilih];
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
  const [tema, pilihTema] = useTemaMenu();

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

      {/* Sidebar: hijau tua JOSJIS, tiap kelompok menu punya warna sendiri */}
      <aside
        aria-label="Navigasi utama"
        className={`sidebar-josjis fixed inset-y-0 left-0 z-50 flex h-dvh w-[284px] max-w-[86vw] flex-col text-white transition-[translate,visibility] duration-300 ease-out lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-[264px] lg:max-w-none lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full max-lg:invisible"
        }`}
        style={{ background: tema.latar, "--sb-teks": tema.teks }}
      >
        {/* Header */}
        <div className="flex h-[76px] shrink-0 items-center justify-between px-5">
          <Link href="/admin/dashboard" onClick={handleNavigate} className="flex min-w-0 items-center gap-3">
            <LogoJosjis />
            <div className="min-w-0">
              <div className="text-[18px] font-extrabold tracking-tight text-white">JOSJIS</div>
              <div className="mt-0.5 text-[11px] font-medium text-white/65">Agunan Management</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-white/70 transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            <X size={19} />
          </button>
        </div>

        {/* Navigasi */}
        <nav className="sidebar-gulir min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-1">
          <div className="space-y-0.5">
            {mainMenus.map((item) => (
              <SidebarLink key={item.href} item={item} active={isPathActive(pathname, item)} onNavigate={handleNavigate} warna="#6EE7B7" />
            ))}
          </div>

          <p className="mb-1.5 mt-5 px-3 text-[11px] font-semibold text-white/50">Modul</p>
          <div className="space-y-0.5">
            {menuSections.map((section) => {
              const SectionIcon = section.icon;
              const expanded = Boolean(expandedSections[section.id]);
              const hasActiveItem = sectionHasActiveItem(pathname, section);

              return (
                <div key={section.id} className={expanded ? "rounded-2xl bg-white/[0.04] pb-1" : ""}>
                  <button
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    aria-expanded={expanded}
                    className={`group flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 ${
                      hasActiveItem ? "text-white" : "text-white/80 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${section.warna}26`, color: section.warna }}
                    >
                      <SectionIcon size={17} strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1 text-[13.5px] font-semibold">{section.label}</span>
                    {hasActiveItem && !expanded ? <span className="h-2 w-2 rounded-full" style={{ backgroundColor: section.warna }} aria-hidden /> : null}
                    <ChevronRight
                      size={16}
                      className={`shrink-0 text-white/40 transition-transform duration-200 ${expanded ? "rotate-90" : ""}`}
                    />
                  </button>

                  {expanded && (
                    <div className="gerak-submenu ml-[26px] mt-0.5 space-y-0.5 border-l py-0.5 pl-2.5" style={{ borderColor: `${section.warna}55` }}>
                      {section.items.map((item) => (
                        <SidebarLink
                          key={item.href}
                          item={item}
                          active={isPathActive(pathname, item)}
                          nested
                          onNavigate={handleNavigate}
                          warna={section.warna}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 space-y-0.5 border-t border-white/10 pt-3">
            {bottomMenus.map((item) => (
              <SidebarLink key={item.href} item={item} active={isPathActive(pathname, item)} onNavigate={handleNavigate} warna="#CBD5E1" />
            ))}
          </div>
        </nav>

        {/* Footer */}
        <div className="shrink-0 border-t border-white/10 p-3">
          <div className="flex items-center justify-between gap-2 px-3" role="group" aria-label="Warna menu">
            <span className="whitespace-nowrap text-[11px] font-medium text-white/60">Warna menu</span>
            <span className="flex gap-1.5">
              {TEMA_MENU.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pilihTema(t.id)}
                  aria-label={`Warna menu ${t.nama}`}
                  aria-pressed={tema.id === t.id}
                  title={t.nama}
                  className="!min-h-0 !min-w-0 flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <span
                    className={`block h-5 w-5 rounded-full ring-2 ${tema.id === t.id ? "ring-white" : "ring-white/25"}`}
                    style={{ background: t.latar }}
                  />
                </button>
              ))}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}

// ======================================================
// ITEM MENU
// ======================================================

/** Angka putih di lingkaran merah: pengingat yang belum dicentang. */
function AngkaPengingat() {
  const n = useJumlahPengingat();
  if (!n) return null;
  return (
    <span
      aria-label={`${n} pengingat belum selesai`}
      className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-none text-white tabular-nums"
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

function SidebarLink({ item, active, nested = false, onNavigate, warna = "#6EE7B7" }) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group relative flex min-h-10 items-center gap-3 rounded-xl px-2.5 py-1.5 transition-colors duration-150 ${
        nested ? "text-[13px]" : "text-[13.5px]"
      } ${active ? "bg-white font-bold text-[color:var(--sb-teks)] shadow-sm" : "font-medium text-white/75 hover:bg-white/[0.07] hover:text-white"}`}
    >
      {Icon && (
        <span className={`flex shrink-0 items-center justify-center ${nested ? "h-6 w-6" : "h-8 w-8"}`}>
          <Icon size={nested ? 15 : 17} strokeWidth={active ? 2.3 : 1.9} style={{ color: active ? "var(--sb-teks)" : warna }} />
        </span>
      )}
      <span className="min-w-0 flex-1 leading-5">{item.label}</span>
      {item.angka === "pengingat" ? <AngkaPengingat /> : null}
      {active ? <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: warna === "#6EE7B7" ? "#059669" : warna }} aria-hidden /> : null}
    </Link>
  );
}
