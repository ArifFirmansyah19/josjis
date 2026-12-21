"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarDays, ChevronRight, Coins, Loader2, ShieldCheck, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { ambilPipeline, bulanKini, hitungPipeline, juta, namaBulan } from "@/components/pipeline/pipelineData";

const MENU = [
  { href: "/pengawas/pipeline", nama: "Rencana Pipeline", icon: CalendarDays },
  { href: "/pengawas/raportmu/kol", nama: "Kol > 1", icon: TrendingDown },
  { href: "/pengawas/raportmu/booking", nama: "Booking", icon: Wallet },
  { href: "/pengawas/laporan-upgrade", nama: "Laporan Upgrade", icon: TrendingUp },
  { href: "/pengawas/agf-kurang", nama: "AGF Kurang", icon: Coins },
  { href: "/pengawas/komitmen-dg2a", nama: "Komitmen DG to 2A", icon: TrendingDown },
  { href: "/pengawas/cover-ajk", nama: "Cover AJK", icon: ShieldCheck },
  { href: "/pengawas/rekap", nama: "Rekap Produktivitas Mikro", icon: BarChart3 },
];

/** Ringkasan rencana pipeline bulan berjalan per SGP, dan jalan ke menu lainnya. */
export default function DashboardPengawas({ nama, unit }) {
  const [baris, setBaris] = useState(null);
  const [galat, setGalat] = useState("");
  const bulan = bulanKini();

  useEffect(() => {
    let aktif = true;
    ambilPipeline(unit.id, bulan)
      .then((data) => aktif && setBaris(data))
      .catch((err) => aktif && setGalat(err.message));
    return () => {
      aktif = false;
    };
  }, [unit.id, bulan]);

  const semua = hitungPipeline(baris || []);
  const perSgp = [...new Set((baris || []).map((b) => b.nama_sgp))]
    .map((sgp) => ({ sgp, ...hitungPipeline(baris.filter((b) => b.nama_sgp === sgp)) }))
    .sort((a, b) => b.total.limit - a.total.limit);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5 sm:px-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">Selamat datang, {nama}</h1>
        <p className="mt-0.5 text-sm text-zinc-600">{unit.nama_unit}</p>
      </div>

      <section aria-label="Rencana pipeline" className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 py-1.5 pl-4 pr-2">
          <h2 className="text-sm font-bold text-zinc-900">Rencana Pipeline {namaBulan(bulan)}</h2>
          <Link href="/pengawas/pipeline" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-[#174C40] hover:bg-zinc-50">
            Buka
          </Link>
        </div>
        {galat ? (
          <p role="alert" className="px-4 py-6 text-sm text-red-700">
            {galat}
          </p>
        ) : !baris ? (
          <p className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-600">
            <Loader2 size={18} className="animate-spin" /> Memuat data...
          </p>
        ) : !perSgp.length ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-600">Belum ada rencana pipeline bulan ini.</p>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-zinc-600">
              <tr>
                <th className="px-4 py-2 text-left font-semibold">SGP</th>
                <th className="px-2 py-2 text-right font-semibold">KUM</th>
                <th className="px-2 py-2 text-right font-semibold">KUR</th>
                <th className="px-4 py-2 text-right font-semibold">Total (juta)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {[...perSgp, { sgp: "Total unit", ...semua }].map((r) => (
                <tr key={r.sgp} className={r.sgp === "Total unit" ? "bg-emerald-50 font-bold" : ""}>
                  <td className="px-4 py-2.5">
                    <span className="break-words font-semibold text-zinc-900">{r.sgp}</span>
                    <span className="block text-xs font-normal text-zinc-600">{r.total.noa} calon debitur</span>
                  </td>
                  <td className="px-2 py-2.5 text-right text-zinc-700">{juta(r.KUM.limit)}</td>
                  <td className="px-2 py-2.5 text-right text-zinc-700">{juta(r.KUR.limit)}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-zinc-900">{juta(r.total.limit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <nav aria-label="Menu Pengawas">
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {MENU.map(({ href, nama: teks, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-zinc-50">
                <Icon size={20} className="shrink-0 text-[#174C40]" />
                <span className="min-w-0 flex-1 text-sm font-bold text-zinc-900">{teks}</span>
                <ChevronRight size={18} className="shrink-0 text-zinc-400" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
