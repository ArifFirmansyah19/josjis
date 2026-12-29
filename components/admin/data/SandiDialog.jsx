"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, LockKeyhole, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";

/**
 * Minta sandi login sebelum aksi sensitif (export, unduh backup, restore, reset).
 * onKonfirmasi(sandi) dijalankan; galat ditampilkan di dialog, dialog tertutup bila berhasil.
 */
export default function SandiDialog({ judul, keterangan, tombol = "Lanjutkan", bahaya = false, tambahan = null, siap = true, onKonfirmasi, onClose }) {
  const [sandi, setSandi] = useState("");
  const [lihat, setLihat] = useState(false);
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState("");

  async function kirim(e) {
    e.preventDefault();
    if (!sandi || !siap) return;
    setProses(true);
    setGalat("");
    try {
      await onKonfirmasi(sandi);
      onClose();
    } catch (err) {
      setGalat(err.message || "Gagal.");
      setProses(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-zinc-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !proses) onClose();
      }}
    >
      <LapisKembali tutup={() => !proses && onClose()} />
      <form onSubmit={kirim} className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-start gap-3">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${bahaya ? "bg-red-100 text-red-700" : "bg-zinc-900 text-white"}`}>
            <LockKeyhole size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-zinc-900">{judul}</h2>
            {keterangan ? <p className="mt-0.5 text-sm text-zinc-600">{keterangan}</p> : null}
          </div>
          <button type="button" onClick={onClose} disabled={proses} aria-label="Tutup" className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>

        {tambahan}

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-zinc-700">Sandi login Anda</span>
          <span className="relative block">
            <input
              type={lihat ? "text" : "password"}
              autoComplete="current-password"
              autoFocus
              value={sandi}
              onChange={(e) => setSandi(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 pr-12 text-base outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setLihat((v) => !v)}
              aria-label={lihat ? "Sembunyikan sandi" : "Tampilkan sandi"}
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100"
            >
              {lihat ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>

        {galat ? <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}

        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} disabled={proses} className="min-h-12 flex-1 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
            Batal
          </button>
          <button
            type="submit"
            disabled={!sandi || proses || !siap}
            className={`inline-flex min-h-12 flex-[2] items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white disabled:bg-zinc-300 ${
              bahaya ? "bg-red-600 hover:bg-red-700" : "bg-teal-700 hover:bg-teal-800"
            }`}
          >
            {proses ? <Loader2 size={16} className="animate-spin" /> : null}
            {proses ? "Memproses..." : tombol}
          </button>
        </div>
      </form>
    </div>
  );
}
