"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Landmark, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import { daftarRinci, normAgunan, teksAgunan } from "@/components/agunan-lunas/rincian";

const PER_HALAMAN = 10;
const inputClass =
  "h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm";

const agunanHt = (row) =>
  daftarRinci(row.agunan_rinci)
    .map((a, i) => ({ ...normAgunan(a), kunci: `${row.id}-${i}` }))
    .filter((a) => a.ht);

/**
 * Cari debitur Agunan Lunas yang punya HT, lalu pilih agunan yang akan di-roya.
 * onAdd({ row, agunan: [...] }) dipanggil saat menekan "Isi ke surat".
 */
export default function PickerAgunanLunas({ unitId, onAdd, onClose }) {
  const [q, setQ] = useState("");
  const [qAktif, setQAktif] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [pilih, setPilih] = useState(null); // { row, kunci: Set }
  const [menambah, setMenambah] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQAktif(q.trim().replace(/[%,()]/g, " "));
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!unitId) return;
    let alive = true;
    (async () => {
      setLoading(true);
      setErr("");
      let query = supabase
        .from("agunan_lunas_data")
        .select("id, nama_debitur, nomor_rekening_pinjaman, nomor_pk, agunan_rinci", { count: "exact" })
        .eq("unit_id", unitId)
        .eq("ada_ht", true);
      if (qAktif) query = query.or(`nama_debitur.ilike.%${qAktif}%,nomor_rekening_pinjaman.ilike.%${qAktif}%`);
      const dari = (page - 1) * PER_HALAMAN;
      const { data, count, error } = await query
        .order("nama_debitur", { ascending: true })
        .range(dari, dari + PER_HALAMAN - 1);
      if (!alive) return;
      if (error) {
        setErr(error.message);
        setRows([]);
        setTotal(0);
      } else {
        setRows(data || []);
        setTotal(count || 0);
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [unitId, qAktif, page]);

  const jumlahHalaman = Math.max(1, Math.ceil(total / PER_HALAMAN));

  function pilihDebitur(row) {
    if (pilih?.row.id === row.id) return setPilih(null);
    setPilih({ row, kunci: new Set(agunanHt(row).map((a) => a.kunci)) });
  }

  function ubahAgunan(row, kunci) {
    setPilih((cur) => {
      const set = new Set(cur?.row.id === row.id ? cur.kunci : []);
      if (set.has(kunci)) set.delete(kunci);
      else set.add(kunci);
      return set.size ? { row, kunci: set } : null;
    });
  }

  const jumlahDipilih = pilih?.kunci.size || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-w-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 p-4">
          <div>
            <h3 className="font-semibold text-zinc-900">Ambil dari Agunan Lunas (ada HT)</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              Hanya debitur Agunan Lunas yang ditandai &quot;Ada HT&quot;. Semua data sertifikat dan HT terisi otomatis.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-zinc-200 p-3">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              className={`${inputClass} pl-9`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama debitur atau nomor rekening"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {err && <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</div>}
          {loading && !rows.length ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
              <Loader2 size={18} className="animate-spin" />
              Memuat data...
            </div>
          ) : !rows.length ? (
            <p className="py-10 text-center text-sm text-zinc-500">
              Belum ada debitur Agunan Lunas dengan HT{qAktif ? " yang cocok" : ""}. Tandai &quot;Ada HT&quot; di data Agunan Lunas dulu.
            </p>
          ) : (
            <ul className={`space-y-2 ${loading ? "opacity-60" : ""}`}>
              {rows.map((row) => {
                const daftar = agunanHt(row);
                const aktif = pilih?.row.id === row.id;
                const terkunci = pilih && !aktif;
                return (
                  <li
                    key={row.id}
                    className={`rounded-xl border p-3 ${aktif ? "border-blue-300 bg-blue-50/40" : terkunci ? "border-zinc-100 bg-zinc-50 opacity-60" : "border-zinc-200 bg-white"}`}
                  >
                    <label className="flex min-h-10 cursor-pointer items-start gap-3">
                      <input
                        type="radio"
                        name="debitur-ht"
                        className="mt-1 h-5 w-5 shrink-0"
                        checked={aktif}
                        onChange={() => pilihDebitur(row)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-zinc-900">{row.nama_debitur}</span>
                        <span className="block text-xs text-zinc-500">{row.nomor_rekening_pinjaman || "-"}</span>
                      </span>
                    </label>
                    {daftar.length > 0 ? (
                      <ul className="mt-2 space-y-1.5 pl-8">
                        {daftar.map((a) => (
                          <li key={a.kunci}>
                            <label className={`flex items-start gap-2 text-xs ${terkunci ? "text-zinc-400" : "cursor-pointer text-zinc-700"}`}>
                              <input
                                type="checkbox"
                                className="mt-0.5 h-4 w-4 shrink-0"
                                checked={Boolean(aktif && pilih.kunci.has(a.kunci))}
                                disabled={Boolean(terkunci)}
                                onChange={() => ubahAgunan(row, a.kunci)}
                              />
                              <span className="min-w-0 break-words">
                                {teksAgunan(a)}
                                <span className="ml-1 inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 text-[11px] font-semibold text-blue-800">
                                  <Landmark size={11} /> HT {a.peringkat || "I"}
                                  {a.nomor_ht ? ` · ${a.nomor_ht}` : ""}
                                </span>
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 pl-8 text-xs text-amber-700">Belum ada agunan yang ditandai masuk HT.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-3 border-t border-zinc-200 p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
            <span>
              {total} debitur · halaman {page} dari {jumlahHalaman}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Halaman sebelumnya"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled={page >= jumlahHalaman || loading}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Halaman berikutnya"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-zinc-700">{jumlahDipilih} agunan dipilih</span>
            <button
              type="button"
              disabled={!jumlahDipilih || menambah}
              onClick={async () => {
                setMenambah(true);
                await onAdd({
                  row: pilih.row,
                  agunan: agunanHt(pilih.row).filter((a) => pilih.kunci.has(a.kunci)),
                });
                setMenambah(false);
              }}
              className="min-h-11 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {menambah ? "Mengisi..." : "Isi ke surat"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
