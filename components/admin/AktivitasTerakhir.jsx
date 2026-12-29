"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Globe, ShieldAlert } from "lucide-react";
import { supabase } from "@/lib/supabase";

const WARNA_PERAN = {
  ADMIN: "bg-zinc-900 text-white",
  MKS: "bg-teal-100 text-teal-800",
  PENGAWAS: "bg-indigo-100 text-indigo-800",
};

function waktuLalu(v) {
  const menit = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 60000));
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} mnt`;
  const jam = Math.round(menit / 60);
  if (jam < 24) return `${jam} jam`;
  return `${Math.round(jam / 24)} hari`;
}

const inisial = (n) =>
  String(n || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** Aktivitas terbaru semua pengguna + peringatan akses tidak wajar 7 hari terakhir. */
export default function AktivitasTerakhir() {
  const [daftar, setDaftar] = useState(null);
  const [curiga, setCuriga] = useState(0);

  useEffect(() => {
    let batal = false;
    (async () => {
      const [{ data }, { count }] = await Promise.all([
        supabase
          .from("audit_log")
          .select("id, aksi, deskripsi, status, created_at, nama_pengguna, peran, modul")
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("audit_log")
          .select("id", { count: "exact", head: true })
          .or("status.eq.DITOLAK,aksi.eq.LOGIN MENCURIGAKAN")
          .gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
      ]);
      if (batal) return;
      setDaftar(data || []);
      setCuriga(count || 0);
    })();
    return () => {
      batal = true;
    };
  }, []);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
        <h2 className="text-sm font-bold text-zinc-900">Aktivitas terakhir</h2>
        <Link href="/admin/audit-log" className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
          Lihat semua <ChevronRight size={14} />
        </Link>
      </div>

      {curiga ? (
        <Link
          href="/admin/audit-log"
          className="flex items-center gap-3 border-b border-red-100 bg-red-50 px-4 py-3 text-sm text-red-800 hover:bg-red-100"
        >
          <ShieldAlert size={18} className="shrink-0" />
          <span className="flex-1">
            <b>{curiga} akses tidak wajar</b> dalam 7 hari terakhir (salah sandi berulang atau membuka halaman yang bukan haknya).
          </span>
          <ChevronRight size={16} className="shrink-0" />
        </Link>
      ) : null}

      {daftar === null ? (
        <p className="px-4 py-6 text-center text-sm text-zinc-500">Memuat...</p>
      ) : !daftar.length ? (
        <p className="px-4 py-6 text-center text-sm text-zinc-500">Belum ada aktivitas tercatat.</p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {daftar.map((l) => {
            const p = String(l.peran || "").toUpperCase().replace("SUPERADMIN", "ADMIN");
            const tolak = l.status === "DITOLAK" || l.status === "GAGAL";
            return (
              <li key={l.id} className="flex items-start gap-3 px-4 py-2.5">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${WARNA_PERAN[p] || "bg-zinc-100 text-zinc-500"}`} aria-hidden>
                  {p ? inisial(l.nama_pengguna) : <Globe size={14} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-semibold text-zinc-900">{l.nama_pengguna || "Sistem"}</span>
                    <span className="ml-auto shrink-0 text-xs text-zinc-400">{waktuLalu(l.created_at)}</span>
                  </span>
                  <span className={`block truncate text-xs ${tolak ? "font-semibold text-red-700" : "text-zinc-600"}`}>{l.deskripsi || l.aksi}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
