"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import KelolaPdfPage from "../../admin/kelola-pdf/page";

// Kelola PDF untuk MKS: topbar dan sidebar sudah dari layout /mks
export default function MksKelolaPdfPage() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] px-3 pb-10 pt-4 sm:px-6 lg:px-8">
      <Link
        href="/mks/dashboard"
        className="inline-flex items-center gap-1.5 rounded-lg py-1.5 pr-2 text-[13px] font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft size={16} />
        Kembali ke dashboard
      </Link>
      <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">Kelola PDF</h1>
      <p className="mt-0.5 text-[13px] text-slate-500">Pilih alat, unggah dokumen, lalu proses.</p>

      <section className="mt-4 min-w-0 overflow-hidden rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:p-5 lg:p-6">
        <KelolaPdfPage />
      </section>
    </main>
  );
}
