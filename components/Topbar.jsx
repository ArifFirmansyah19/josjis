"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight, Menu, Search, X } from "lucide-react";
import { cariHalaman } from "./Sidebar";
import MenuAkun from "./akun/MenuAkun";
import LoncengKerjaan from "./LoncengKerjaan";
import PencarianGlobal from "./PencarianGlobal";
import { useUnit } from "./UnitContext";

export default function Topbar({ onMenuClick }) {
  const { selectedUnit, setSelectedUnit, units } = useUnit();

  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();
  const halaman = cariHalaman(pathname);
  const warna = halaman?.section?.warna || "#6EE7B7";
  const IkonHalaman = halaman?.item?.icon;

  const unitSelector = (
    <div className="relative min-w-0">
      <select
        value={selectedUnit}
        onChange={(event) => setSelectedUnit(event.target.value)}
        aria-label="Pilih unit kerja"
        className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-zinc-200 bg-zinc-50 pl-3 pr-9 text-sm font-medium text-zinc-800 outline-none transition hover:bg-white focus:border-[#174C40] focus:ring-2 focus:ring-[#174C40]/10"
      >
        {units.map((unit) => (
          <option key={unit.value} value={unit.value}>
            {unit.label}{unit.code ? ` · ${unit.code}` : ""}
          </option>
        ))}
      </select>

      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
    </div>
  );

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-zinc-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      {/* Baris utama */}
      <div className="flex h-16 items-center gap-2 px-3 sm:h-20 sm:gap-3 sm:px-6 lg:px-8">
        {/* Hamburger: di HP menu dibuka dari tab Menu di navigasi bawah */}
        <button
          type="button"
          onClick={onMenuClick}
          className="hidden"
          aria-label="Buka menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Posisi halaman di laptop: modul dan nama halaman, warna sama dengan menu */}
        {halaman ? (
          <div className="hidden min-w-0 shrink items-center gap-3 lg:flex">
            {IkonHalaman ? (
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#123B32]"
                style={{ backgroundColor: `${warna}40` }}
              >
                <IkonHalaman size={19} strokeWidth={2.1} />
              </span>
            ) : null}
            <div className="min-w-0">
              {halaman.section ? (
                <p className="flex items-center gap-1 text-xs font-medium text-zinc-500">
                  {halaman.section.label} <ChevronRight size={12} aria-hidden />
                </p>
              ) : null}
              <p className="truncate text-[15px] font-bold text-zinc-900">{halaman.item.label}</p>
            </div>
          </div>
        ) : null}

        {/* Pemilih unit HP (di baris utama) */}
        <div className="min-w-0 flex-1 sm:hidden">{unitSelector}</div>

        {/* Pencarian desktop dan tablet */}
        <div className="hidden max-w-md flex-1 md:block lg:ml-auto">
          <PencarianGlobal />
        </div>

        {/* Aksi kanan */}
        <div className="flex shrink-0 items-center gap-0.5 sm:ml-auto sm:gap-2 lg:ml-0">
          {/* Tombol pencarian mobile */}
          <button
            type="button"
            onClick={() => setSearchOpen((previous) => !previous)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 md:hidden"
            aria-label={searchOpen ? "Tutup pencarian" : "Buka pencarian"}
            aria-expanded={searchOpen}
          >
            {searchOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Search className="h-5 w-5" />
            )}
          </button>

          {/* Pemilih unit desktop */}
          <div className="hidden w-[205px] sm:block">{unitSelector}</div>

          <LoncengKerjaan />

          <MenuAkun />
        </div>
      </div>

      {/* Pencarian mobile yang bisa dibuka */}
      {searchOpen && (
        <div className="border-t border-zinc-100 px-3 py-3 md:hidden">
          <PencarianGlobal autoFocus onPilih={() => setSearchOpen(false)} />
        </div>
      )}
    </header>
  );
}
