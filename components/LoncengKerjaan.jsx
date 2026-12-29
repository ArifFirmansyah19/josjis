"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, Bell, CheckCircle2, ChevronRight, Loader2, RefreshCw, X } from "lucide-react";
import { useKerjaan } from "@/lib/kerjaan";
import { useUnit } from "./UnitContext";
import { cariHalaman } from "./Sidebar";

const teksUmur = (hari) => (hari === null || hari === undefined ? "" : hari <= 0 ? "hari ini" : `${hari.toLocaleString("id-ID")} hari`);

/**
 * Lonceng notifikasi: pekerjaan mendesak di unit aktif, per jenis, langsung bisa diklik.
 * Data diperbarui paling sering tiap 10 menit; ditunda 10 detik supaya halaman yang dibuka didahulukan.
 */
export default function LoncengKerjaan() {
  const { activeUnit } = useUnit();
  const { data, memuat, galat, ulang } = useKerjaan(activeUnit.value, 600_000, 10_000);
  const [buka, setBuka] = useState(false);
  const kotak = useRef(null);
  const pathname = usePathname();
  const merah = data?.merah || 0;
  const namaUnit = activeUnit.label || activeUnit.name || activeUnit.value;

  useEffect(() => setBuka(false), [pathname]);
  useEffect(() => {
    if (!buka) return undefined;
    const luar = (e) => {
      if (kotak.current && !kotak.current.contains(e.target)) setBuka(false);
    };
    const esc = (e) => {
      if (e.key === "Escape") setBuka(false);
    };
    document.addEventListener("pointerdown", luar);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", luar);
      window.removeEventListener("keydown", esc);
    };
  }, [buka]);

  const kategori = (data?.kategori || [])
    .map((k) => ({ ...k, mendesak: k.item.filter((i) => i.tingkat === "merah") }))
    .filter((k) => k.mendesak.length)
    .sort((a, b) => b.mendesak.length - a.mendesak.length);

  return (
    <div ref={kotak} className="relative">
      <button
        type="button"
        onClick={() => {
          setBuka((v) => !v);
          if (!data && !memuat) ulang();
        }}
        aria-expanded={buka}
        aria-haspopup="dialog"
        aria-label={merah ? `Notifikasi, ${merah} pekerjaan mendesak` : "Notifikasi"}
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${
          buka ? "bg-zinc-100 text-zinc-900" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
        }`}
      >
        <Bell className="h-5 w-5" />
        {merah ? (
          <span className="absolute right-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none tabular-nums text-white ring-2 ring-white">
            {merah > 99 ? "99+" : merah}
          </span>
        ) : null}
      </button>

      {buka ? (
        <div
          role="dialog"
          aria-label="Notifikasi pekerjaan"
          className="fixed inset-x-2 top-[4.5rem] z-[60] flex max-h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:max-h-[70vh] sm:w-[400px]"
        >
          <div className="flex items-center gap-1 border-b border-zinc-100 py-2 pl-4 pr-2">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-zinc-900">Notifikasi</p>
              <p className="truncate text-xs text-zinc-500">
                {merah ? `${merah.toLocaleString("id-ID")} pekerjaan mendesak · ${namaUnit}` : namaUnit}
              </p>
            </div>
            <button
              type="button"
              onClick={ulang}
              disabled={memuat}
              aria-label="Perbarui notifikasi"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 disabled:opacity-50"
            >
              <RefreshCw size={16} className={memuat ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={() => setBuka(false)}
              aria-label="Tutup notifikasi"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
            >
              <X size={18} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {!data ? (
              <p className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-zinc-500">
                {galat ? (
                  <>
                    <AlertTriangle size={16} className="text-red-600" /> {galat}
                  </>
                ) : (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Memuat pekerjaan...
                  </>
                )}
              </p>
            ) : !kategori.length ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <CheckCircle2 size={28} className="text-emerald-600" />
                <p className="text-sm font-semibold text-zinc-800">Tidak ada pekerjaan mendesak</p>
                <p className="text-xs text-zinc-500">Semua pekerjaan di unit ini masih dalam batas waktu.</p>
              </div>
            ) : (
              kategori.map((k) => {
                const h = cariHalaman(k.halaman);
                const warna = h?.section?.warna || "#2DD4BF";
                const Ikon = h?.item?.icon || Bell;
                return (
                  <section key={k.id} className="border-b border-zinc-100 last:border-0">
                    <div className="flex items-center gap-2.5 px-4 pb-1 pt-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-800" style={{ backgroundColor: `${warna}40` }} aria-hidden>
                        <Ikon size={15} strokeWidth={2.2} />
                      </span>
                      <p className="min-w-0 flex-1 truncate text-sm font-bold text-zinc-900">{k.judul}</p>
                      <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold tabular-nums text-red-800">{k.mendesak.length}</span>
                    </div>
                    <ul>
                      {k.mendesak.slice(0, 3).map((i) => (
                        <li key={i.id}>
                          <Link href={i.href || k.halaman} className="flex min-h-11 items-center gap-2.5 py-2 pl-[52px] pr-4 hover:bg-zinc-50 active:bg-zinc-100">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-zinc-900">{i.nama || "Tanpa nama"}</span>
                              {i.info ? <span className="block truncate text-xs text-zinc-500">{i.info}</span> : null}
                            </span>
                            {teksUmur(i.umur) ? <span className="shrink-0 text-xs font-semibold tabular-nums text-red-700">{teksUmur(i.umur)}</span> : null}
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {k.mendesak.length > 3 ? (
                      <Link href={k.halaman} className="flex min-h-10 items-center gap-1 pb-2 pl-[52px] pr-4 text-xs font-semibold text-teal-700 hover:underline">
                        Lihat {k.mendesak.length - 3} lainnya <ChevronRight size={13} />
                      </Link>
                    ) : null}
                  </section>
                );
              })
            )}
          </div>

          <Link
            href="/admin/my-work"
            className="flex min-h-12 shrink-0 items-center justify-center gap-1 border-t border-zinc-100 bg-zinc-50 text-sm font-semibold text-teal-700 hover:bg-zinc-100"
          >
            Buka semua di My Work <ChevronRight size={15} />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
