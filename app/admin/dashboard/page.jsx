"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  ClipboardCheck,
  Copy,
  FileCheck,
  FileText,
  FilePen,
  Package,
  Pencil,
  Truck,
  Wallet,
  X,
  RefreshCw,
  Building2,
  Clock3,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Handshake,
} from "lucide-react";

import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

/* =========================================================
   MENU
========================================================= */

const works = [
  {
    label: "Pending Order",
    description: "Order agunan menunggu proses",
    icon: Package,
    href: "/admin/order-agunan",
  },
  {
    label: "Pending Migrasi",
    description: "Agunan atau dokumen dalam proses migrasi",
    icon: Truck,
    href: "/admin/migrasi",
  },
  {
    label: "Pending Notaris",
    description: "Menunggu proses notaris",
    icon: FileCheck,
    href: "/admin/pending-notaris",
  },
  {
    label: "Kelengkapan Dokumen",
    description: "PK yang memerlukan pemeriksaan",
    icon: ClipboardCheck,
    href: "/admin/pemeriksaan",
  },
];

/* =========================================================
   HELPER
========================================================= */

function formatTanggal(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatWaktu(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatAngka(value) {
  if (value === null || value === undefined) return "—";

  return new Intl.NumberFormat("id-ID").format(value);
}

function formatTanggalPK(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${String(value).slice(0, 10)}T12:00:00+07:00`));
}

function formatRupiah(value) {
  if (value === null || value === undefined) return "—";

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

/* =========================================================
   MODAL
========================================================= */

function Modal({ title, children, onClose, width = "max-w-lg" }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <LapisKembali tutup={onClose} />
      <div
        className={`w-full ${width} max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* =========================================================
   KARTU STATISTIK
========================================================= */

function StatCard({
  label,
  value,
  description,
  icon: Icon,
  color,
  loading,
  href,
}) {
  const colors = {
    emerald: "bg-emerald-50 text-emerald-700",
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
    red: "bg-red-50 text-red-700",
    cyan: "bg-cyan-50 text-cyan-700",
    slate: "bg-slate-100 text-slate-700",
  };

  const content = (
    <div className="flex h-full items-start justify-between gap-2 sm:gap-3">
      <div className="min-w-0">
        <p className="text-[13px] font-medium leading-5 text-slate-500 sm:text-sm">{label}</p>

        <p className="mt-2 text-2xl sm:mt-3 sm:text-3xl font-extrabold tracking-tight text-slate-900">
          {loading ? (
            <span className="inline-block h-8 w-12 animate-pulse rounded bg-slate-100" />
          ) : (
            value
          )}
        </p>

        <p className="mt-1.5 text-[11px] leading-4 text-slate-500 sm:mt-2 sm:text-xs sm:leading-5">{description}</p>
      </div>

      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-11 sm:w-11 sm:rounded-xl ${
          colors[color] || colors.emerald
        }`}
      >
        <Icon className="h-4 w-4 sm:h-[21px] sm:w-[21px]" />
      </div>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
      {content}
    </div>
  );
}

/* =========================================================
   CACHE (modul) — tampil instan saat kembali ke dashboard
========================================================= */

const CACHE_TTL = 30_000;
const unitCache = new Map(); // kode -> { id, kode_unit, nama_unit, namaCabang }
const statsCache = new Map(); // unit.id -> { at, data }
let electricityCache = null;

const EMPTY_STATS = {
  total_pk: null,
  pk_bulan_ini: null,
  pk_aktif: null,
  pk_lunas: null,
  agunan_lunas: null,
  agunan_diserahkan: null,
  draft_penyerahan: null,
  pending_order: null,
  pending_migrasi: null,
  pending_notaris: null,
  pk_terbaru: [],
};

function unitCandidates(unit) {
  return [unit?.value, unit?.code, unit?.kode]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
}

async function resolveUnit(unit) {
  const candidates = unitCandidates(unit);
  for (const c of candidates) if (unitCache.has(c)) return unitCache.get(c);
  if (!candidates.length) return null;

  const { data, error } = await supabase
    .from("unit")
    .select("id, kode_unit, nama_unit, cabang_id")
    .in("kode_unit", candidates)
    .limit(1);
  if (error) throw error;

  const row = data?.[0];
  if (!row) return null;

  let namaCabang = "";
  if (row.cabang_id) {
    const { data: cabang } = await supabase
      .from("cabang")
      .select("nama_cabang")
      .eq("id", row.cabang_id)
      .maybeSingle();
    namaCabang = cabang?.nama_cabang || "";
  }

  const resolved = {
    id: row.id,
    kode_unit: row.kode_unit,
    nama_unit: row.nama_unit,
    namaCabang,
  };
  candidates.forEach((c) => unitCache.set(c, resolved));
  return resolved;
}

function friendlyError(err, fallback) {
  const message = String(err?.message || "");
  if (
    err?.code === "42501" ||
    /row-level security|permission denied/i.test(message)
  )
    return "Anda tidak punya izin membaca data ini.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  if (/Could not find the function|schema cache/i.test(message))
    return "Fungsi statistik belum tersedia di database.";
  return message || fallback;
}

/* =========================================================
   TOAST
========================================================= */

function Toast({ toast, onClose }) {
  if (!toast) return null;
  const error = toast.type === "error";
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[120] flex justify-center px-4">
      <div
        role="status"
        className={`pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
          error ? "bg-red-700" : "bg-emerald-800"
        }`}
      >
        {error ? (
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
        ) : (
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
        )}
        <span className="min-w-0 break-words">{toast.message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="-mr-1 ml-1 shrink-0 rounded p-0.5 text-white/80 hover:text-white"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   DASHBOARD ADMIN
========================================================= */

export default function AdminDashboardPage() {
  const { activeUnit } = useUnit();
  const unitKey = unitCandidates(activeUnit)[0] || "";

  /* -------------------- JAM -------------------- */

  const [now, setNow] = useState(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  /* -------------------- UNIT AKTIF -------------------- */

  const [unit, setUnit] = useState(() => {
    const first = unitCandidates(activeUnit)[0];
    return first && unitCache.has(first) ? unitCache.get(first) : null;
  });
  const [unitError, setUnitError] = useState("");

  /* -------------------- STATISTIK -------------------- */

  const [stats, setStats] = useState(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsRefreshing, setStatsRefreshing] = useState(false);
  const [statsError, setStatsError] = useState("");
  const reqRef = useRef(0);

  /* -------------------- LISTRIK -------------------- */

  const [electricityCustomers, setElectricityCustomers] = useState(
    electricityCache || [],
  );
  const [electricityLoading, setElectricityLoading] =
    useState(!electricityCache);
  const [electricitySaving, setElectricitySaving] = useState(false);
  const [electricityModalOpen, setElectricityModalOpen] = useState(false);
  const [selectedElectricity, setSelectedElectricity] = useState(null);
  const [electricityDraftName, setElectricityDraftName] = useState("");
  const [electricityDraftId, setElectricityDraftId] = useState("");

  /* -------------------- TOAST -------------------- */

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((message, type = "success") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /* =====================================================
     STATISTIK PER UNIT AKTIF
     Satu panggilan database untuk semua angka + 5 PK terbaru.
     Cache ditampilkan lebih dulu, lalu diperbarui di latar belakang.
  ===================================================== */

  const loadStats = useCallback(async (unitId, { force = false } = {}) => {
    if (!unitId) return;

    const cached = statsCache.get(unitId);
    if (cached) {
      setStats(cached.data);
      setStatsLoading(false);
      if (!force && Date.now() - cached.at < CACHE_TTL) {
        setStatsError("");
        return;
      }
      setStatsRefreshing(true);
    } else {
      setStats(EMPTY_STATS);
      setStatsLoading(true);
    }

    const req = ++reqRef.current;

    try {
      const { data, error } = await supabase.rpc("dashboard_admin_stats", {
        p_unit_id: unitId,
      });
      if (error) throw error;
      if (req !== reqRef.current) return;

      const next = { ...EMPTY_STATS, ...(data || {}) };
      statsCache.set(unitId, { at: Date.now(), data: next });
      setStats(next);
      setStatsError("");
    } catch (err) {
      if (req !== reqRef.current) return;
      console.error("Gagal memuat statistik dashboard:", err);
      setStatsError(friendlyError(err, "Statistik dashboard gagal dimuat."));
    } finally {
      if (req === reqRef.current) {
        setStatsLoading(false);
        setStatsRefreshing(false);
      }
    }
  }, []);

  /* ----- unit aktif berubah -> cari unit, lalu muat statistiknya ----- */

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setUnitError("");
        const u = await resolveUnit(activeUnit);
        if (!alive) return;

        if (!u) {
          setUnit(null);
          setStatsLoading(false);
          setUnitError(
            "Unit kerja belum ditentukan. Statistik tidak ditampilkan agar data antarunit tidak tercampur.",
          );
          return;
        }

        setUnit(u);
        loadStats(u.id);
      } catch (err) {
        if (!alive) return;
        setStatsLoading(false);
        setUnitError(friendlyError(err, "Data unit gagal dimuat."));
      }
    })();

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey]);

  /* =====================================================
     LISTRIK
  ===================================================== */

  const loadElectricity = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("dashboard_electricity_customers")
        .select("id, customer_name, customer_id, sort_order")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      electricityCache = data || [];
      setElectricityCustomers(electricityCache);
    } catch (err) {
      console.error("Gagal mengambil data listrik:", err);
      if (!electricityCache) setElectricityCustomers([]);
    } finally {
      setElectricityLoading(false);
    }
  }, []);

  useEffect(() => {
    loadElectricity();
  }, [loadElectricity]);

  function openElectricityModal(customer) {
    setSelectedElectricity(customer);
    setElectricityDraftName(customer.customer_name || "");
    setElectricityDraftId(customer.customer_id || "");
    setElectricityModalOpen(true);
  }

  function closeElectricityModal() {
    if (electricitySaving) return;
    setElectricityModalOpen(false);
    setSelectedElectricity(null);
  }

  async function saveElectricity() {
    if (!selectedElectricity) return;

    const customerName = electricityDraftName.trim();
    const customerId = electricityDraftId.trim();

    if (!customerName || !customerId) {
      showToast("Nama pelanggan dan IDPEL wajib diisi.", "error");
      return;
    }

    setElectricitySaving(true);

    try {
      const { data, error } = await supabase
        .from("dashboard_electricity_customers")
        .update({
          customer_name: customerName,
          customer_id: customerId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedElectricity.id)
        .select("id")
        .maybeSingle();

      if (error) throw error;
      if (!data)
        throw new Error(
          "Data listrik tidak diperbarui. Periksa izin database.",
        );

      const updated = electricityCustomers.map((item) =>
        item.id === selectedElectricity.id
          ? { ...item, customer_name: customerName, customer_id: customerId }
          : item,
      );
      electricityCache = updated;
      setElectricityCustomers(updated);

      setElectricityModalOpen(false);
      setSelectedElectricity(null);
      showToast("Data pelanggan listrik tersimpan.");
    } catch (err) {
      console.error("Gagal menyimpan data listrik:", err);
      showToast(friendlyError(err, "Data listrik gagal disimpan."), "error");
    } finally {
      setElectricitySaving(false);
    }
  }

  async function copyElectricityId(customerId) {
    if (!customerId) {
      showToast("IDPEL belum tersedia.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(customerId);
      showToast("IDPEL berhasil disalin.");
    } catch {
      showToast("IDPEL gagal disalin.", "error");
    }
  }

  /* =====================================================
     TAMPILAN
  ===================================================== */

  const busy = statsLoading || statsRefreshing;
  const latestPK = stats.pk_terbaru || [];
  const unitLabel = unit
    ? [unit.kode_unit, unit.nama_unit].filter(Boolean).join(" · ")
    : "";

  const pendingByLabel = {
    "Pending Order": stats.pending_order,
    "Pending Migrasi": stats.pending_migrasi,
    "Pending Notaris": stats.pending_notaris,
  };

  return (
    <div className="min-h-full space-y-6 bg-slate-50/60 pb-8">
      {/* HEADER */}

      <section className="overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-950 via-emerald-800 to-teal-700 p-5 text-white shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium">
              <Activity size={14} />
              JOSJIS · ADMINISTRATOR
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Dashboard Admin
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50">
              Pantau statistik PK, pengelolaan agunan, dan pengingat pembayaran
              untuk unit yang sedang aktif.
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-white/15 bg-white/10 p-4 xl:min-w-[300px]">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-white/10 p-2.5">
                <Building2 size={21} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs text-emerald-100">Cabang</p>

                <p className="mt-1 break-words text-sm font-bold">
                  {unit
                    ? unit.namaCabang || "Cabang belum tersedia"
                    : "Memuat cabang..."}
                </p>

                <p className="mt-2 text-xs text-emerald-100">Unit aktif</p>

                <p className="mt-0.5 break-words text-sm font-semibold">
                  {unit
                    ? unitLabel || "Unit belum ditentukan"
                    : "Memuat unit..."}
                </p>
              </div>
            </div>

            {unitError && (
              <div className="mt-3 flex gap-2 rounded-lg bg-red-950/20 p-2.5 text-xs leading-5 text-red-100">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{unitError}</span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-white/15 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-emerald-50">
            <CalendarDays size={17} />
            <span>{now ? formatTanggal(now) : "Memuat tanggal..."}</span>
          </div>

          <div className="flex items-center gap-2 text-xs text-emerald-100">
            <Clock3 size={15} />
            <span>{now ? `${formatWaktu(now)} WIB` : "Memuat waktu..."}</span>
            <span className="rounded-full bg-white/10 px-2 py-1">
              Waktu Jakarta
            </span>
          </div>
        </div>
      </section>

      {/* STATISTIK */}

      <section>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Statistik Operasional
            </h2>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              {unitLabel
                ? `Data unit ${unitLabel}. Ganti unit lewat pilihan unit aktif.`
                : "Data berdasarkan unit kerja yang sedang aktif."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => unit && loadStats(unit.id, { force: true })}
            disabled={busy || !unit}
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
            Perbarui Statistik
          </button>
        </div>

        {statsError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{statsError}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
          <StatCard
            label="Total PK"
            value={formatAngka(stats.total_pk)}
            description="Seluruh PK pada unit aktif"
            icon={Wallet}
            color="emerald"
            loading={statsLoading}
            href="/admin/pk"
          />

          <StatCard
            label="PK Bulan Ini"
            value={formatAngka(stats.pk_bulan_ini)}
            description="Berdasarkan tanggal PK bulan berjalan"
            icon={CalendarDays}
            color="blue"
            loading={statsLoading}
            href="/admin/pk"
          />

          <StatCard
            label="PK Aktif"
            value={formatAngka(stats.pk_aktif)}
            description="Pinjaman dengan status aktif"
            icon={Activity}
            color="cyan"
            loading={statsLoading}
            href="/admin/pk"
          />

          <StatCard
            label="PK Lunas"
            value={formatAngka(stats.pk_lunas)}
            description="Pinjaman yang telah lunas"
            icon={CheckCircle2}
            color="emerald"
            loading={statsLoading}
            href="/admin/pk"
          />

          <StatCard
            label="Data Agunan Lunas"
            value={formatAngka(stats.agunan_lunas)}
            description="Debitur lunas yang agunannya belum diserahkan"
            icon={ShieldCheck}
            color="amber"
            loading={statsLoading}
            href="/admin/agunan-lunas"
          />

          <StatCard
            label="Draft Penyerahan"
            value={formatAngka(stats.draft_penyerahan)}
            description="BAST tersimpan, menunggu bukti penyerahan"
            icon={FilePen}
            color="violet"
            loading={statsLoading}
            href="/admin/penyerahan-agunan-lunas/draft"
          />

          <StatCard
            label="Agunan Diserahkan"
            value={formatAngka(stats.agunan_diserahkan)}
            description="Bukti penyerahan agunan lunas"
            icon={Handshake}
            color="blue"
            loading={statsLoading}
            href="/admin/penyerahan-agunan-lunas"
          />

          <StatCard
            label="Pending Order"
            value={formatAngka(stats.pending_order)}
            description="Agunan yang perlu order atau sedang diproses"
            icon={Package}
            color="amber"
            loading={statsLoading}
            href="/admin/order-agunan"
          />

          <StatCard
            label="Pending Migrasi"
            value={formatAngka(stats.pending_migrasi)}
            description="Agunan yang perlu atau sedang migrasi"
            icon={Truck}
            color="violet"
            loading={statsLoading}
            href="/admin/migrasi"
          />

          <StatCard
            label="Pending Notaris"
            value={formatAngka(stats.pending_notaris)}
            description="Pengikatan yang belum selesai diproses"
            icon={FileText}
            color="red"
            loading={statsLoading}
            href="/admin/pending-notaris"
          />
        </div>
      </section>

      {/* LISTRIK */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Activity size={21} />
            </div>

            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Pembayaran Listrik
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Pengingat pembayaran setiap tanggal 5
              </p>
            </div>
          </div>

          <span className="w-fit rounded-full bg-blue-50 px-3 py-1 text-[10px] font-semibold text-blue-700">
            {electricityLoading
              ? "Memuat..."
              : `${electricityCustomers.length} IDPEL`}
          </span>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-100">
          {electricityLoading ? (
            <div className="space-y-2 p-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 animate-pulse rounded-lg bg-slate-100"
                />
              ))}
            </div>
          ) : electricityCustomers.length === 0 ? (
            <div className="p-4 text-xs leading-5 text-slate-500">
              Belum ada data pelanggan listrik, atau data tidak dapat diakses.
            </div>
          ) : (
            <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-2 md:divide-y-0">
              {electricityCustomers.map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => openElectricityModal(customer)}
                  className="group flex w-full items-center justify-between gap-3 border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 md:border-b"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">
                      {customer.customer_name || "-"}
                    </p>

                    <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                      {customer.customer_id || "-"}
                    </p>
                  </div>

                  <Pencil
                    size={15}
                    className="shrink-0 text-slate-300 group-hover:text-blue-700"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="mt-3 text-[11px] text-slate-400">
          Pilih pelanggan untuk mengubah nama atau IDPEL.
        </p>
      </section>

      {/* MY WORK */}

      <section>
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">My Work</h2>

          <p className="mt-1 text-xs leading-5 text-slate-500">
            Akses cepat ke pekerjaan operasional yang memerlukan perhatian.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {works.map((item) => {
            const Icon = item.icon;
            const pendingValue = pendingByLabel[item.label] ?? null;
            const hasBadge = item.label in pendingByLabel;

            return (
              <Link
                key={item.label}
                href={item.href}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition group-hover:bg-emerald-50 group-hover:text-emerald-700">
                    <Icon size={21} />
                  </div>

                  {hasBadge ? (
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                      {statsLoading ? "..." : formatAngka(pendingValue)}
                    </span>
                  ) : (
                    <ArrowUpRight
                      size={18}
                      className="text-slate-300 transition group-hover:text-emerald-700"
                    />
                  )}
                </div>

                <h3 className="mt-4 text-sm font-bold text-slate-800">
                  {item.label}
                </h3>

                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                  {item.description}
                </p>

                <p className="mt-4 text-xs font-semibold text-emerald-700">
                  Buka halaman
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* DATA PK TERBARU */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Data PK Terbaru
            </h2>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Lima data PK terakhir pada unit aktif.
            </p>
          </div>

          <Link
            href="/admin/pk"
            className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Lihat semua PK
            <ArrowUpRight size={15} />
          </Link>
        </div>

        {statsLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-14 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : latestPK.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <FileText size={23} />
            </div>

            <h3 className="mt-4 text-sm font-bold text-slate-800">
              Belum ada data PK
            </h3>

            <p className="mt-2 max-w-md text-xs leading-5 text-slate-500">
              Belum terdapat data PK pada unit ini.
            </p>

            <Link
              href="/admin/pk"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-900"
            >
              Buka Data PK
              <ArrowUpRight size={15} />
            </Link>
          </div>
        ) : (
          <>
            {/* Desktop: tabel tanpa geser */}
            <div className="hidden md:block">
              <table className="w-full table-fixed text-left">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="w-[24%] px-5 py-3">Debitur</th>
                    <th className="w-[20%] px-5 py-3">Nomor PK</th>
                    <th className="w-[13%] px-5 py-3">Tanggal PK</th>
                    <th className="w-[13%] px-5 py-3">Jenis Kredit</th>
                    <th className="w-[16%] px-5 py-3">Limit Kredit</th>
                    <th className="w-[14%] px-5 py-3">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {latestPK.map((pk) => (
                    <tr key={pk.id} className="transition hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <p className="break-words text-xs font-semibold text-slate-800">
                          {pk.nama_debitur || "-"}
                        </p>
                      </td>
                      <td className="break-words px-5 py-4 font-mono text-xs text-slate-600">
                        {pk.nomor_pk || "-"}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        {formatTanggalPK(pk.tanggal_pk)}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-slate-600">
                        {pk.jenis_pengajuan_kredit || "-"}
                      </td>
                      <td className="px-5 py-4 text-xs font-semibold text-slate-700">
                        {formatRupiah(pk.limit_kredit)}
                      </td>
                      <td className="px-5 py-4">
                        <StatusPK value={pk.status_pk} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* HP: kartu */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {latestPK.map((pk) => (
                <li key={pk.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-words text-sm font-bold text-slate-800">
                      {pk.nama_debitur || "-"}
                    </p>
                    <StatusPK value={pk.status_pk} />
                  </div>

                  <p className="break-words font-mono text-xs text-slate-500">
                    {pk.nomor_pk || "Nomor PK belum ada"}
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>{formatTanggalPK(pk.tanggal_pk)}</span>
                    <span>{pk.jenis_pengajuan_kredit || "-"}</span>
                    <span className="font-semibold text-slate-700">
                      {formatRupiah(pk.limit_kredit)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* FOOTER */}

      <footer className="flex flex-col gap-2 border-t border-slate-200 pt-4 text-center text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:text-left">
        <span>JOSJIS · Sistem Informasi Operasional Mikro</span>

        <span>
          {now ? `Diperbarui ${formatWaktu(now)} WIB` : "Memuat waktu..."}
        </span>
      </footer>

      {/* MODAL LISTRIK */}

      {electricityModalOpen && selectedElectricity && (
        <Modal
          title="Edit Pelanggan Listrik"
          onClose={closeElectricityModal}
          width="max-w-md"
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Nama Pelanggan
              </label>

              <input
                type="text"
                value={electricityDraftName}
                onChange={(event) =>
                  setElectricityDraftName(event.target.value)
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Nomor IDPEL
              </label>

              <input
                type="text"
                inputMode="numeric"
                value={electricityDraftId}
                onChange={(event) => setElectricityDraftId(event.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
              Pengingat pembayaran listrik setiap tanggal 5.
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => copyElectricityId(electricityDraftId)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <Copy size={14} />
                Salin IDPEL
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={electricitySaving}
                  onClick={closeElectricityModal}
                  className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:flex-none"
                >
                  Batal
                </button>

                <button
                  type="button"
                  disabled={electricitySaving}
                  onClick={saveElectricity}
                  className="flex-1 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 sm:flex-none"
                >
                  {electricitySaving ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function StatusPK({ value }) {
  const cls =
    value === "LUNAS"
      ? "bg-emerald-50 text-emerald-700"
      : value === "AKTIF"
        ? "bg-blue-50 text-blue-700"
        : "bg-slate-100 text-slate-600";
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${cls}`}
    >
      {value || "BELUM DITENTUKAN"}
    </span>
  );
}
