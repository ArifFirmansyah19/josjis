"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import TabelKol from "@/components/mks/TabelKol";
import {
  Activity,
  Calculator,
  CalendarDays,
  ChartColumn,
  Database,
  FileSpreadsheet,
  FileText,
  Files,
  Flame,
  FolderOpen,
  Gauge,
  History,
  PackageCheck,
  Settings,
  ShieldCheck,
  UserRound,
  Wallet,
} from "lucide-react";

// sama dengan sidebar MKS
const mksMenus = [
  { label: "Advis", href: "/mks/advis", icon: FileText, color: "indigo" },
  { label: "Database PK", href: "/mks/data-pk", icon: Database, color: "blue" },
  { label: "RaportMU", href: "/mks/raportmu", icon: FileSpreadsheet, color: "emerald" },
  { label: "Data Agunan Lunas", href: "/mks/agunan-lunas", icon: History, color: "amber" },
  { label: "Rencana Pipeline", href: "/mks/pipeline", icon: CalendarDays, color: "indigo" },
  { label: "AGF Kurang", href: "/mks/agf-kurang", icon: Wallet, color: "amber" },
  { label: "Siatomic & Order Agunan Manual", href: "/mks/request-order-agunan", icon: PackageCheck, color: "emerald" },
  { label: "Siatomic & Order DMS", href: "/mks/order-dms", icon: PackageCheck, color: "emerald" },
  { label: "Order AII MAGI", href: "/mks/order-asuransi/aii-magi", icon: ShieldCheck, color: "sky" },
  { label: "Order Kebakaran (AII)", href: "/mks/order-asuransi/kebakaran-aii", icon: Flame, color: "amber" },
  { label: "Assesoir PK", href: "/mks/assesoir-pk", icon: Files, color: "sky" },
  { label: "Kalkulator AMFS", href: "/mks/kalkulator-amfs", icon: Calculator, color: "violet" },
  { label: "Kalkulator AII MAGI", href: "/mks/kalkulator-aii-magi", icon: Calculator, color: "violet" },
  { label: "Kelola PDF", href: "/mks/kelola-pdf", icon: FolderOpen, color: "slate" },
  { label: "Pengaturan", href: "/mks/pengaturan", icon: Settings, color: "slate" },
];

const colorClasses = {
  blue: "bg-blue-50 text-blue-700 group-hover:bg-blue-100",
  indigo: "bg-indigo-50 text-indigo-700 group-hover:bg-indigo-100",
  amber: "bg-amber-50 text-amber-700 group-hover:bg-amber-100",
  emerald: "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100",
  sky: "bg-sky-50 text-sky-700 group-hover:bg-sky-100",
  pink: "bg-pink-50 text-pink-700 group-hover:bg-pink-100",
  violet: "bg-violet-50 text-violet-700 group-hover:bg-violet-100",
  slate: "bg-slate-100 text-slate-700 group-hover:bg-slate-200",
};

const numberFormat = new Intl.NumberFormat("id-ID");

// nominal dalam juta: 240000000 -> "240", 12500000 -> "12,5"
const jutaFormat = (n) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format((Number(n) || 0) / 1000000);

function AngkaBooking({ label, noa, juta, utama = false }) {
  return (
    <div className={`min-w-0 rounded-2xl p-3.5 ${utama ? "bg-[#174C40] text-white" : "bg-white ring-1 ring-slate-200"}`}>
      <p className={`text-[12px] font-medium ${utama ? "text-white/75" : "text-slate-500"}`}>{label}</p>
      {noa !== undefined ? (
        <p className="mt-1 flex items-baseline gap-1">
          <span className="text-2xl font-bold tabular-nums tracking-tight">{numberFormat.format(noa)}</span>
          <span className={`text-[12px] font-medium ${utama ? "text-white/75" : "text-slate-500"}`}>NoA</span>
        </p>
      ) : null}
      {juta !== undefined ? (
        <p className={noa !== undefined ? `mt-0.5 text-[13px] font-semibold tabular-nums ${utama ? "text-white" : "text-slate-700"}` : "mt-1 flex items-baseline gap-1"}>
          {noa !== undefined ? (
            `Rp${jutaFormat(juta)} juta`
          ) : (
            <>
              <span className="text-2xl font-bold tabular-nums tracking-tight">Rp{jutaFormat(juta)}</span>
              <span className={`text-[12px] font-medium ${utama ? "text-white/75" : "text-slate-500"}`}>juta</span>
            </>
          )}
        </p>
      ) : null}
    </div>
  );
}


function MenuTile({ item, active }) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`group flex min-h-[78px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center transition hover:-translate-y-0.5 hover:shadow-sm sm:min-h-[88px] sm:p-2.5 ${
        active
          ? "border-emerald-300 bg-emerald-50 shadow-sm"
          : "border-slate-200 bg-white hover:border-emerald-200"
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition sm:h-9 sm:w-9 ${
          colorClasses[item.color] || colorClasses.slate
        }`}
      >
        <Icon size={18} strokeWidth={1.9} />
      </span>

      <span className="max-w-full text-[10px] font-semibold leading-3.5 text-slate-700 sm:text-[11px] sm:leading-4">
        {item.label}
      </span>
    </Link>
  );
}

function Panel({ title, subtitle, icon: Icon, children, className = "" }) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}
    >
      {(title || Icon) && (
        <div className="mb-3 flex items-start gap-2.5">
          {Icon && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
              <Icon size={18} strokeWidth={1.9} />
            </span>
          )}

          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                {title}
              </h2>
            )}

            {subtitle && (
              <p className="mt-0.5 text-xs leading-5 text-slate-500">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      )}

      {children}
    </section>
  );
}


function EmptyState({ icon: Icon, title, description, compact = false }) {
  return (
    <div
      className={`flex min-w-0 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 text-center ${
        compact ? "py-4" : "py-6"
      }`}
    >
      <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
        <Icon size={18} />
      </span>

      <p className="text-xs font-semibold text-slate-700">{title}</p>

      <p className="mt-1 max-w-lg text-[11px] leading-4 text-slate-500">
        {description}
      </p>
    </div>
  );
}

export default function RoleDashboardMks({
  nama,
  unit,
  nip = "-",
  unitCode = "-",
  selectedMonth,
  monthOptions = [],
  stats = {},
}) {
  const pathname = usePathname();
  const router = useRouter();

  const today = useMemo(
    () =>
      new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date()),
    [],
  );

  const pkBulan = Number(stats.jumlahPKBulan) || 0;

  return (
    <main className="w-full min-w-0 text-slate-800">
      <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6 xl:px-8">
        {/* Sapaan */}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">
              Area Kerja MKS
            </p>

            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Selamat datang, {nama || "MKS"}!
            </h1>
          </div>

          <p className="text-xs text-slate-500">{today}</p>
        </div>

        {/* Panel dashboard disusun dalam grid */}
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-12">
          {/* Identitas MKS */}
          <Panel
            title="Data MKS"
            icon={UserRound}
            className="md:col-span-2 xl:col-span-12"
          >
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Nama MKS</p>
                <p className="mt-1 break-words text-xs font-semibold text-slate-800">
                  {nama || "-"}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">NIP</p>
                <p className="mt-1 break-all text-xs font-semibold text-slate-800">
                  {nip || "-"}
                </p>
              </div>

              <div className="rounded-lg bg-emerald-50 p-2.5">
                <p className="text-[10px] text-emerald-700">Unit kerja</p>
                <p className="mt-1 break-words text-xs font-semibold text-emerald-900">
                  {unit || "-"}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-[10px] text-slate-500">Kode unit</p>
                <p className="mt-1 text-xs font-semibold text-slate-800">
                  {unitCode || "-"}
                </p>
              </div>
            </div>
          </Panel>

          {/* Debitur Kol > 1 yang dikelola */}
          <Panel title="Data Kol > 1" icon={FileSpreadsheet} className="md:col-span-2 xl:col-span-12">
            <TabelKol />
          </Panel>

          {/* Booking bulan berjalan */}
          <Panel
            title="Booking bulan ini"
            subtitle={monthOptions.find((o) => o.value === selectedMonth)?.label || "PK yang ditugaskan kepada Anda"}
            icon={ChartColumn}
            className="md:col-span-2 xl:col-span-12"
          >
            <div className="mb-3 flex justify-end">
              <label htmlFor="bulan" className="sr-only">
                Pilih bulan
              </label>
              <select
                id="bulan"
                value={selectedMonth}
                onChange={(e) => router.push(`?bulan=${e.target.value}`)}
                className="h-9 max-w-[170px] rounded-full border-0 bg-slate-100 px-3 text-xs font-medium text-slate-700 outline-none ring-1 ring-slate-200 focus:ring-2 focus:ring-emerald-600"
              >
                {monthOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <AngkaBooking label="Jumlah PK" noa={pkBulan} />
              <AngkaBooking label="KUM" noa={Number(stats.bulanKUM) || 0} juta={Number(stats.bulanTotalKUM) || 0} />
              <AngkaBooking label="KUR" noa={Number(stats.bulanKUR) || 0} juta={Number(stats.bulanTotalKUR) || 0} />
              <AngkaBooking
                label="Total booking"
                juta={(Number(stats.bulanTotalKUM) || 0) + (Number(stats.bulanTotalKUR) || 0)}
                utama
              />
            </div>
          </Panel>

          {/* Menu operasional */}
          <Panel
            title="Menu Cepat"
            icon={Gauge}
            className="md:col-span-2 xl:col-span-8"
          >
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-7">
              {mksMenus.map((item) => (
                <MenuTile
                  key={item.href}
                  item={item}
                  active={
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`)
                  }
                />
              ))}
            </div>
          </Panel>

          {/* Log aktivitas */}
          <Panel
            title="Log Activities"
            subtitle="Riwayat aktivitas akun MKS"
            icon={Activity}
            className="md:col-span-2 xl:col-span-4"
          >
            <EmptyState
              icon={History}
              title="Log aktivitas belum terhubung"
              description="Aktivitas akan ditampilkan setelah sumber log JOSJIS dihubungkan dan difilter berdasarkan pengguna serta unit yang berhak melihatnya."
              compact
            />
          </Panel>
        </div>
      </div>
    </main>
  );
}
