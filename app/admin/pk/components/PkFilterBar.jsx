"use client";

import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { JENIS_KREDIT, STATUS_PK, label } from "./pkData";

const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const selectCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-zinc-50 disabled:text-zinc-400 sm:text-sm";

export default function PkFilterBar({ search, onSearch, filters, onFilter, onReset, mksOptions, showMks }) {
  const [open, setOpen] = useState(false);
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 7 }, (_, i) => String(thisYear - i));
  const active = ["status", "jenis", "mks", "tahun", "bulan"].filter((k) => filters[k]).length;
  const any = active > 0 || search;

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Cari nama, nomor PK, aplikasi, rekening, CIF, KTP"
            aria-label="Cari PK"
            className="h-10 w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-9 text-base outline-none placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearch("")}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700"
            >
              <X size={15} />
            </button>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 md:hidden"
        >
          <SlidersHorizontal size={15} />
          Filter
          {active ? (
            <span className="rounded-full bg-emerald-700 px-1.5 text-[11px] font-bold text-white">{active}</span>
          ) : null}
        </button>
      </div>

      <div className={`${open ? "grid" : "hidden"} mt-3 grid-cols-2 gap-2 md:grid md:grid-cols-6`}>
        <select value={filters.status} onChange={(e) => onFilter("status", e.target.value)} aria-label="Status PK" className={selectCls}>
          <option value="">Semua status</option>
          {STATUS_PK.map((s) => (
            <option key={s} value={s}>{label(s)}</option>
          ))}
        </select>

        <select value={filters.jenis} onChange={(e) => onFilter("jenis", e.target.value)} aria-label="Jenis kredit" className={selectCls}>
          <option value="">Semua jenis</option>
          {JENIS_KREDIT.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        {showMks ? (
          <select value={filters.mks} onChange={(e) => onFilter("mks", e.target.value)} aria-label="MKS" className={selectCls}>
            <option value="">Semua MKS</option>
            {mksOptions.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        ) : (
          <div className="hidden md:block" />
        )}

        <select value={filters.tahun} onChange={(e) => onFilter("tahun", e.target.value)} aria-label="Tahun PK" className={selectCls}>
          <option value="">Semua tahun</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>

        <select
          value={filters.bulan}
          onChange={(e) => onFilter("bulan", e.target.value)}
          disabled={!filters.tahun}
          aria-label="Bulan PK"
          className={selectCls}
        >
          <option value="">{filters.tahun ? "Semua bulan" : "Pilih tahun dulu"}</option>
          {BULAN.map((b, i) => (
            <option key={b} value={String(i + 1)}>{b}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={onReset}
          disabled={!any}
          className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Atur ulang
        </button>
      </div>
    </div>
  );
}
