"use client";

import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";
import { LABEL_UNIT, angka } from "./DetailPinjaman";

/*
 * Target booking per bulan, dalam juta rupiah: target unit (nama_sgp kosong) dan tiap SGP/MKS.
 * Admin mengatur; Pengawas melihat unitnya; MKS melihat target unit dan targetnya sendiri (RLS).
 */

const kunci = (unit, nama = "") => `${unit}|${nama}`;
const bulanLalu = (bulan) => new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);

/** { "JKK1|": 5000, "JKK1|ARIS SETIAWAN": 1200 } untuk satu bulan ("2026-12"). */
export async function ambilTarget(bulan) {
  const { data, error } = await supabase.from("target_booking").select("unit_kode, nama_sgp, target_juta").eq("bulan", `${bulan}-01`);
  if (error) throw error;
  return Object.fromEntries(data.map((t) => [kunci(t.unit_kode, t.nama_sgp), Number(t.target_juta)]));
}

export const persen = (real, target) =>
  target > 0 ? `${((real / target) * 100).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : "-";

/** Realisasi dibanding target, dengan garis capaian. */
export function Capaian({ label, real, target, onAtur }) {
  const ada = target > 0;
  const tercapai = ada && real >= target;
  return (
    <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm text-zinc-600">{label}</p>
        {ada ? <p className={`shrink-0 text-xl font-bold tabular-nums ${tercapai ? "text-emerald-700" : "text-amber-700"}`}>{persen(real, target)}</p> : null}
      </div>
      {ada ? (
        <>
          <p className="mt-0.5 text-sm tabular-nums text-zinc-700">
            <b className="text-zinc-900">Rp {angka(real)} jt</b> dari target Rp {angka(target)} jt
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200" aria-hidden="true">
            <div className={`h-full rounded-full ${tercapai ? "bg-emerald-600" : "bg-amber-500"}`} style={{ width: `${Math.min(100, (real / target) * 100)}%` }} />
          </div>
          {!tercapai ? <p className="mt-1 text-xs tabular-nums text-zinc-600">Kurang Rp {angka(target - real)} jt</p> : null}
        </>
      ) : (
        <p className="mt-0.5 text-sm text-zinc-600">
          Target belum diatur.
          {onAtur ? (
            <button type="button" onClick={onAtur} className="ml-1 min-h-11 font-semibold text-emerald-800 underline underline-offset-2">
              Atur target
            </button>
          ) : null}
        </p>
      )}
    </div>
  );
}

const keAngka = (teks) => {
  const s = String(teks).replace(/\./g, "").replace(",", ".").trim();
  return s === "" ? null : Number(s);
};
const keTeks = (n) => (n === undefined || n === null ? "" : String(n).replace(".", ","));

/** Atur target satu unit untuk satu bulan. daftarSgp: nama SGP/MKS unit itu. */
export function AturTarget({ bulan, judulBulan, unit, daftarSgp, target, onClose, onTersimpan }) {
  const nama = ["", ...daftarSgp];
  const [isi, setIsi] = useState(() => Object.fromEntries(nama.map((n) => [n, keTeks(target[kunci(unit, n)])])));
  const [dariLalu, setDariLalu] = useState(false);
  const [simpan, setSimpan] = useState(false);
  const [gagal, setGagal] = useState("");

  // bulan baru tanpa target: diisi dari target bulan lalu, tetap bisa diubah
  useEffect(() => {
    if (Object.values(isi).some(Boolean)) return undefined;
    let aktif = true;
    ambilTarget(bulanLalu(bulan))
      .then((lalu) => {
        if (!aktif) return;
        const awal = Object.fromEntries(nama.map((n) => [n, keTeks(lalu[kunci(unit, n)])]));
        if (Object.values(awal).some(Boolean)) {
          setIsi(awal);
          setDariLalu(true);
        }
      })
      .catch(() => {});
    return () => {
      aktif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const salah = nama.filter((n) => {
    const v = keAngka(isi[n]);
    return v !== null && !(Number.isFinite(v) && v >= 0 && v <= 1000000);
  });
  const jumlahSgp = nama.slice(1).reduce((t, n) => t + (keAngka(isi[n]) || 0), 0);

  async function kirim(e) {
    e.preventDefault();
    if (salah.length) return setGagal("Periksa isian yang ditandai. Isi angka dalam juta, misalnya 1200 atau 1200,5.");
    setSimpan(true);
    setGagal("");
    const tanggal = `${bulan}-01`;
    const isiBaru = nama.filter((n) => keAngka(isi[n]) !== null).map((n) => ({ bulan: tanggal, unit_kode: unit, nama_sgp: n, target_juta: keAngka(isi[n]) }));
    const hapus = nama.filter((n) => keAngka(isi[n]) === null && target[kunci(unit, n)] !== undefined);
    try {
      if (isiBaru.length) {
        const { error } = await supabase.from("target_booking").upsert(isiBaru, { onConflict: "bulan,unit_kode,nama_sgp" });
        if (error) throw error;
      }
      if (hapus.length) {
        const { error } = await supabase.from("target_booking").delete().eq("bulan", tanggal).eq("unit_kode", unit).in("nama_sgp", hapus);
        if (error) throw error;
      }
      onTersimpan(await ambilTarget(bulan));
    } catch (err) {
      console.error("Target booking:", err);
      setGagal("Target gagal disimpan. Periksa koneksi internet, lalu coba lagi.");
      setSimpan(false);
    }
  }

  const tutup = () => !simpan && onClose();
  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && tutup()}>
      <LapisKembali tutup={tutup} />
      <form
        onSubmit={kirim}
        noValidate
        role="dialog"
        aria-modal="true"
        aria-label="Atur target booking"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">Target booking {judulBulan}</h2>
            <p className="mt-0.5 text-sm text-zinc-600">{LABEL_UNIT[unit]}, dalam juta rupiah. Kosongkan bila tidak ada target.</p>
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {dariLalu ? <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">Diisi dari target bulan lalu. Ubah bila perlu, lalu simpan.</p> : null}
          {nama.map((n) => (
            <label key={n || "unit"} className={`grid grid-cols-[1fr_8.5rem] items-center gap-3 ${n ? "" : "border-b border-zinc-200 pb-3"}`}>
              <span className="min-w-0 break-words text-sm font-semibold text-zinc-800">{n || `Target unit ${LABEL_UNIT[unit]}`}</span>
              <span className="relative">
                <input
                  value={isi[n]}
                  inputMode="decimal"
                  autoComplete="off"
                  onChange={(e) => setIsi((cur) => ({ ...cur, [n]: e.target.value.replace(/[^\d,]/g, "") }))}
                  aria-invalid={salah.includes(n)}
                  className={`h-11 w-full rounded-lg border bg-white pl-3 pr-9 text-right text-base tabular-nums outline-none focus:ring-2 focus:ring-emerald-100 sm:text-sm ${
                    salah.includes(n) ? "border-red-500" : "border-zinc-300 focus:border-emerald-600"
                  }`}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">jt</span>
              </span>
            </label>
          ))}
          {daftarSgp.length ? <p className="text-sm tabular-nums text-zinc-600">Jumlah target SGP/MKS: Rp {angka(jumlahSgp)} jt</p> : null}
        </div>
        <div className="border-t border-zinc-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {gagal ? (
            <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {gagal}
            </p>
          ) : null}
          <button type="submit" disabled={simpan} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] text-sm font-bold text-white hover:bg-[#123d33] disabled:opacity-60">
            {simpan ? <Loader2 size={17} className="animate-spin" /> : null} Simpan target
          </button>
        </div>
      </form>
    </div>
  );
}
