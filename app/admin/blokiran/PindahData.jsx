"use client";

import { useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Tombol kiri/kanan untuk pindah ke data sebelumnya / berikutnya (juga tombol panah keyboard). */
export default function PindahData({ posisi, jumlah, onSebelum, onBerikut, nonaktif = false }) {
  const adaSebelum = posisi > 0;
  const adaBerikut = posisi < jumlah - 1;

  useEffect(() => {
    function tekan(e) {
      if (nonaktif) return;
      const tag = String(e.target?.tagName || "").toUpperCase();
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
      if (e.key === "ArrowLeft" && adaSebelum) onSebelum();
      if (e.key === "ArrowRight" && adaBerikut) onBerikut();
    }
    window.addEventListener("keydown", tekan);
    return () => window.removeEventListener("keydown", tekan);
  }, [adaSebelum, adaBerikut, onSebelum, onBerikut, nonaktif]);

  if (jumlah < 2 || posisi < 0) return null;
  const tombol =
    "inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ring-1 ring-zinc-200 transition active:scale-95 disabled:opacity-35";
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onSebelum} disabled={!adaSebelum || nonaktif} aria-label="Data sebelumnya" className={`${tombol} text-zinc-700 hover:bg-zinc-50`}>
        <ChevronLeft size={18} /> Sebelumnya
      </button>
      <span className="shrink-0 px-1 text-xs tabular-nums text-zinc-500">
        {posisi + 1} / {jumlah}
      </span>
      <button type="button" onClick={onBerikut} disabled={!adaBerikut || nonaktif} aria-label="Data berikutnya" className={`${tombol} text-zinc-700 hover:bg-zinc-50`}>
        Berikutnya <ChevronRight size={18} />
      </button>
    </div>
  );
}
