"use client";

import Link from "next/link";
import { CheckCircle2, Loader2, Send } from "lucide-react";

const dasar = "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold";

/**
 * Tombol Admin untuk mengirim PK ke Preview Migrasi. Setelah dikirim, tombolnya berganti
 * menjadi tautan ke Preview. status: baris preview_migrasi, atau kosong bila belum dikirim.
 */
export default function KirimPreview({ pk, status, proses, onKirim, className = "h-9" }) {
  if (status) {
    return (
      <Link
        href="/admin/preview-migrasi"
        onClick={(e) => e.stopPropagation()}
        className={`${dasar} bg-emerald-50 text-emerald-800 hover:bg-emerald-100 ${className}`}
      >
        <CheckCircle2 size={15} className="shrink-0" />
        {status.dimigrasi_at ? `Sudah dimigrasi ${status.jenis_migrasi === "DMS" ? "DMS" : "manual"}` : "Sudah di Preview"}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onKirim(pk);
      }}
      disabled={proses}
      aria-label={`Kirim ${pk.nama_debitur} ke Preview Migrasi`}
      className={`${dasar} border border-emerald-700 bg-white text-emerald-800 hover:bg-emerald-50 disabled:opacity-60 ${className}`}
    >
      {proses ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} className="shrink-0" />}
      {proses ? "Mengirim..." : "Kirim ke Preview"}
    </button>
  );
}
