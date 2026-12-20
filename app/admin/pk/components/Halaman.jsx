"use client";

import { btnGhost } from "./ui";

/** Nomor yang ditampilkan: halaman 1, terakhir, dan sekitar halaman aktif. null = titik-titik. */
export function nomorHalaman(aktif, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (aktif <= 4) return [1, 2, 3, 4, 5, null, total];
  if (aktif >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, aktif - 1, aktif, aktif + 1, null, total];
}

/** Pindah halaman: Sebelumnya, nomor, Berikutnya, dan pilihan ke halaman mana pun. */
export default function Halaman({ aktif, total, onPindah, disabled, label = "Halaman data PK" }) {
  if (total <= 1) return null;
  const panah = `${btnGhost} flex-1 !px-3 sm:flex-none`;
  return (
    <nav aria-label={label} className="flex w-full flex-wrap items-center justify-center gap-2 xl:w-auto xl:flex-nowrap">
      <button type="button" onClick={() => onPindah(aktif - 1)} disabled={aktif <= 1 || disabled} className={panah}>
        Sebelumnya
      </button>

      <ol className="order-first flex w-full gap-1 sm:order-none sm:w-auto">
        {nomorHalaman(aktif, total).map((n, i) => (
          <li key={n ?? `jeda-${i}`} className="min-w-0 flex-1 sm:w-11 sm:flex-none">
            {n === null ? (
              <span aria-hidden="true" className="flex h-11 items-center justify-center text-sm text-zinc-400">
                …
              </span>
            ) : (
              <button
                type="button"
                onClick={() => n !== aktif && onPindah(n)}
                disabled={disabled}
                aria-label={`Halaman ${n}`}
                aria-current={n === aktif ? "page" : undefined}
                className={`h-11 w-full rounded-lg text-sm font-semibold tabular-nums transition-colors ${
                  n === aktif ? "bg-emerald-800 text-white" : "text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {n}
              </button>
            )}
          </li>
        ))}
      </ol>

      <button type="button" onClick={() => onPindah(aktif + 1)} disabled={aktif >= total || disabled} className={panah}>
        Berikutnya
      </button>

      {total > 7 ? (
        <label className="flex w-full items-center justify-center gap-2 text-xs text-zinc-600 sm:w-auto">
          <span className="whitespace-nowrap">Ke halaman</span>
          <select
            value={aktif}
            onChange={(e) => onPindah(Number(e.target.value))}
            disabled={disabled}
            className="h-11 rounded-lg border border-zinc-300 bg-white px-2 text-sm font-semibold tabular-nums text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          >
            {Array.from({ length: total }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </nav>
  );
}
