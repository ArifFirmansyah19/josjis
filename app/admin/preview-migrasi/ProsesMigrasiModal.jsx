"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Dialog, btnGhost, btnPrimary } from "../pk/components/ui";
import { STATUS_AGUNAN } from "./migrasiDocs";

export const JENIS_MIGRASI = { MANUAL: "Manual", DMS: "DMS" };

const PILIHAN = [
  { id: "MANUAL", judul: "Manual", ket: "Masuk Siatomic Manual. Nanti diisi nomor notasi (label)." },
  { id: "DMS", judul: "DMS", ket: "Masuk Siatomic DMS. Nanti diisi nomor folder dan rak." },
];

const daftarAgunan = (row) => (Array.isArray(row.agunan_detail) ? row.agunan_detail : []);

/** Semua data yang dicentang memakai satu jenis migrasi. */
export default function ProsesMigrasiModal({ rows, unit, onClose, onSelesai }) {
  const [jenis, setJenis] = useState("");
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState("");
  const [hasil, setHasil] = useState(null);

  const belum = rows
    .map((row) => ({ row, agunan: daftarAgunan(row).filter((a) => a.status !== "SIAP_MIGRASI") }))
    .filter((x) => x.agunan.length);

  async function jalankan() {
    setProses(true);
    setGalat("");
    const { data, error } = await supabase.rpc("proses_migrasi", { p_ids: rows.map((r) => r.id), p_jenis: jenis });
    setProses(false);
    if (error) {
      setGalat(error.message || "Migrasi gagal diproses. Tidak ada data yang berubah.");
      return;
    }
    setHasil(data);
    onSelesai();
  }

  if (hasil) {
    const masuk = hasil.lengkap + hasil.belum_lengkap;
    return (
      <Dialog
        title={masuk ? `${masuk} data masuk Siatomic ${JENIS_MIGRASI[jenis]}` : "Tidak ada data yang masuk"}
        onClose={onClose}
        footer={
          <>
            {hasil.legal ? (
              <Link href="/admin/daftar-migrasi-legal" className={btnGhost}>
                Buka Migrasi Legal
              </Link>
            ) : null}
            {masuk ? (
              <Link href={jenis === "DMS" ? "/admin/order-migrasi-dms" : "/admin/order-agunan"} className={btnPrimary}>
                Isi nomor di Siatomic
              </Link>
            ) : (
              <button type="button" onClick={onClose} className={btnPrimary}>
                Tutup
              </button>
            )}
          </>
        }
      >
        <div className="space-y-3 text-sm text-zinc-700">
          {hasil.lengkap ? (
            <p className="flex gap-2">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" />
              {hasil.lengkap} data lengkap, semua agunannya ikut dimigrasi.
            </p>
          ) : null}
          {hasil.belum_lengkap ? (
            <p className="flex gap-2">
              <TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber-600" />
              {hasil.belum_lengkap} data belum lengkap. {hasil.legal} agunan menunggu di Migrasi Legal.
            </p>
          ) : null}
          {hasil.dilewati?.length ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="font-semibold text-red-800">{hasil.dilewati.length} data dilewati</p>
              <ul className="mt-1.5 space-y-1 text-red-800">
                {hasil.dilewati.map((d) => (
                  <li key={d.id}>
                    {d.nama || "Tanpa nama"}: {d.alasan}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={`Proses migrasi ${rows.length} data`}
      subtitle={unit ? `Unit ${unit.kode_unit}. Jenis migrasi berlaku untuk semua data yang dicentang.` : ""}
      onClose={onClose}
      busy={proses}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={proses} className={btnGhost}>
            Batal
          </button>
          <button type="button" onClick={jalankan} disabled={!jenis || proses} className={btnPrimary}>
            {proses ? <Loader2 size={15} className="animate-spin" /> : null}
            {proses ? "Memproses..." : jenis ? `Migrasikan ke ${JENIS_MIGRASI[jenis]}` : "Pilih jenis migrasi"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {galat ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</p> : null}
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-800">Migrasi pakai apa?</legend>
          {PILIHAN.map((p) => (
            <label
              key={p.id}
              className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${
                jenis === p.id ? "border-emerald-700 bg-emerald-50 ring-1 ring-emerald-700" : "border-zinc-300 bg-white hover:bg-zinc-50"
              }`}
            >
              <input
                type="radio"
                name="jenis-migrasi"
                checked={jenis === p.id}
                onChange={() => setJenis(p.id)}
                className="mt-0.5 size-5 shrink-0 accent-emerald-700"
              />
              <span>
                <span className="block text-base font-bold text-zinc-900">{p.judul}</span>
                <span className="mt-0.5 block text-xs leading-5 text-zinc-600">{p.ket}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {belum.length ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-amber-900">{belum.length} data masih punya agunan yang belum siap</p>
            <p className="mt-0.5 text-xs leading-5 text-amber-900">
              Datanya tetap masuk Siatomic dengan tanda belum lengkap. Agunan di bawah ini menunggu di Migrasi Legal.
            </p>
            <ul className="mt-2 divide-y divide-amber-200">
              {belum.map(({ row, agunan }) => (
                <li key={row.id} className="py-2 text-sm">
                  <p className="font-semibold text-zinc-900">{row.nama_debitur}</p>
                  {agunan.map((a, i) => (
                    <p key={i} className="text-xs leading-5 text-zinc-700">
                      {a.teks}: {(STATUS_AGUNAN[a.status]?.label || a.status || "belum siap").toLowerCase()}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex gap-2 text-sm text-zinc-700">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-700" />
            Semua agunan sudah siap dimigrasi.
          </p>
        )}
      </div>
    </Dialog>
  );
}
