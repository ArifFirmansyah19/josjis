"use client";

import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import GantiPassword from "@/components/akun/GantiPassword";
import KartuAkun from "@/components/akun/KartuAkun";

/* Pengaturan akun MKS dan Pengawas: foto profil, data akun, dan ganti password (wajib memasukkan password lama). */

export default function PengaturanMks({ unitNama, email }) {
  const [keluar, setKeluar] = useState(false);

  async function logout() {
    if (keluar) return;
    setKeluar(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      const hasil = await res.json().catch(() => null);
      if (!res.ok || !hasil?.success) {
        alert(hasil?.error || "Logout gagal. Silakan coba lagi.");
        setKeluar(false);
        return;
      }
      window.location.replace("/login");
    } catch {
      alert("Tidak dapat terhubung ke server. Silakan coba lagi.");
      setKeluar(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-3 py-5 sm:px-6">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Pengaturan</h1>
        <p className="mt-0.5 text-xs text-zinc-500">Foto profil, data akun, dan password.</p>
      </div>

      <KartuAkun>
        <dl className="mt-4 grid grid-cols-[110px_1fr] gap-y-2 border-t border-zinc-100 pt-4 text-sm">
          <dt className="text-zinc-500">Unit</dt>
          <dd className="text-zinc-900">{unitNama}</dd>
          {email ? (
            <>
              <dt className="text-zinc-500">Email login</dt>
              <dd className="break-all text-zinc-900">{email}</dd>
            </>
          ) : null}
        </dl>
        <p className="mt-3 text-xs text-zinc-500">Perubahan nama atau unit dilakukan oleh Admin.</p>
      </KartuAkun>

      <GantiPassword />

      <button
        type="button"
        onClick={logout}
        disabled={keluar}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 sm:w-auto"
      >
        {keluar ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
        Keluar dari akun
      </button>
    </div>
  );
}
