"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2, Search, X } from "lucide-react";
import { useUnit } from "./UnitContext";
import { ambilPetaUnit, cariGlobal } from "@/lib/cari-global";
import { kabariCari } from "@/lib/cari-url";
import { labelUnit } from "@/lib/unit";

const PER_GRUP = 5;

export default function PencarianGlobal({ autoFocus = false, onPilih }) {
  const router = useRouter();
  const { selectedUnit, setSelectedUnit, units } = useUnit();
  const [teks, setTeks] = useState("");
  const [hasil, setHasil] = useState(null); // { teks, grup, unit } | { teks, error }
  const [buka, setBuka] = useState(false);
  const wadah = useRef(null);

  const kata = teks.trim();
  const cukup = kata.length >= 2;
  const memuat = cukup && hasil?.teks !== kata;

  useEffect(() => {
    if (!cukup) return undefined;
    let aktif = true;
    const t = window.setTimeout(async () => {
      try {
        const [grup, unit] = await Promise.all([cariGlobal(kata), ambilPetaUnit()]);
        if (aktif) setHasil({ teks: kata, grup, unit });
      } catch (err) {
        console.error("Pencarian gagal:", err);
        if (aktif) setHasil({ teks: kata, error: true });
      }
    }, 300);
    return () => {
      aktif = false;
      window.clearTimeout(t);
    };
  }, [kata, cukup]);

  useEffect(() => {
    if (!buka) return undefined;
    const diLuar = (event) => {
      if (!wadah.current?.contains(event.target)) setBuka(false);
    };
    document.addEventListener("pointerdown", diLuar);
    return () => document.removeEventListener("pointerdown", diLuar);
  }, [buka]);

  // data unit aktif ditampilkan lebih dulu
  const grup = (hasil?.grup || []).map((g) => {
    const baris = g.baris.map((b) => ({ ...b, unit: hasil.unit[b.unitId] }));
    return { ...g, baris: [...baris.filter((b) => b.unit === selectedUnit), ...baris.filter((b) => b.unit !== selectedUnit)] };
  });

  function pilih(b) {
    setBuka(false);
    if (b.unit && b.unit !== selectedUnit && units.some((u) => u.value === b.unit)) setSelectedUnit(b.unit);
    router.push(b.href);
    kabariCari(b.href);
    onPilih?.();
  }

  return (
    <div ref={wadah} className="relative w-full" onKeyDown={(e) => e.key === "Escape" && setBuka(false)}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!memuat && grup[0]) pilih(grup[0].baris[0]);
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-[22px] h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          autoFocus={autoFocus}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={teks}
          onFocus={() => setBuka(true)}
          onChange={(event) => {
            setTeks(event.target.value);
            setBuka(true);
          }}
          placeholder="Cari nomor PK, nama, SHM, NIK..."
          aria-label="Cari data JOSJIS"
          className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50 pl-10 pr-10 text-base outline-none transition placeholder:text-zinc-400 focus:border-[#174C40] focus:bg-white focus:ring-2 focus:ring-[#174C40]/10 sm:text-sm"
        />
        {memuat ? (
          <Loader2 className="absolute right-3 top-3.5 h-4 w-4 animate-spin text-zinc-400" />
        ) : teks ? (
          <button
            type="button"
            onClick={() => setTeks("")}
            aria-label="Kosongkan pencarian"
            className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {buka && cukup && !memuat ? (
        <div
          role="region"
          aria-label="Hasil pencarian"
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70dvh] overflow-y-auto rounded-xl border border-zinc-200 bg-white py-2 shadow-xl"
        >
          {hasil.error ? (
            <p className="px-4 py-3 text-sm text-red-700">Pencarian gagal. Periksa koneksi lalu coba lagi.</p>
          ) : grup.length === 0 ? (
            <p className="px-4 py-3 text-sm text-zinc-500">Tidak ada data yang cocok dengan “{kata}”.</p>
          ) : (
            grup.map((g) => (
              <section key={g.id} className="border-b border-zinc-100 pb-2 pt-1 last:border-0 last:pb-0">
                <h3 className="px-4 pb-1 pt-1.5 text-xs font-semibold text-[#174C40]">{g.judul}</h3>
                {g.baris.slice(0, PER_GRUP).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => pilih(b)}
                    className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left hover:bg-zinc-50 focus:bg-zinc-50 focus:outline-none"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-zinc-900">{b.nama || "Tanpa nama"}</span>
                      {b.info ? <span className="block truncate text-xs text-zinc-500">{b.info}</span> : null}
                    </span>
                    {b.unit ? (
                      <span
                        className={`shrink-0 text-xs font-medium ${b.unit === selectedUnit ? "text-zinc-500" : "text-amber-700"}`}
                      >
                        {labelUnit(b.unit)}
                      </span>
                    ) : null}
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300" />
                  </button>
                ))}
                {g.baris.length > PER_GRUP ? (
                  <p className="px-4 pt-1 text-xs text-zinc-500">Masih ada data lain. Ketik lebih lengkap untuk mempersempit.</p>
                ) : null}
              </section>
            ))
          )}
          {grup.some((g) => g.baris.slice(0, PER_GRUP).some((b) => b.unit && b.unit !== selectedUnit)) ? (
            <p className="border-t border-zinc-100 px-4 pt-2 text-xs text-amber-700">
              Membuka data unit lain akan mengganti unit aktif.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
