"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, RefreshCw, Search } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { useCariUrl } from "@/lib/cari-url";
import { fetchMksOptions, friendlyError, resolveUnit, tanggal } from "../pk/components/pkData";
import CeklisDebitur from "./components/CeklisDebitur";
import Progres from "./components/Progres";
import { ambilDaftarDokumen, ambilPk, ambilProgres } from "./components/data";

const PER_HALAMAN = 20;
const pilihan =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const namaBulan = (kunci) =>
  new Date(`${kunci}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });

const KOSONG = { unit: null, mks: [], grup: [], pk: [], progres: {} };

export default function KelengkapanDokumenPage() {
  const { activeUnit } = useUnit();
  // ganti unit = mulai dari awal, supaya data unit lama tidak tersisa
  return <DaftarKelengkapan key={activeUnit.value} activeUnit={activeUnit} />;
}

function DaftarKelengkapan({ activeUnit }) {
  const [data, setData] = useState(KOSONG);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState("");
  const [cari, setCari] = useState("");
  const [bulan, setBulan] = useState("");
  const [mks, setMks] = useState("");
  const [kondisi, setKondisi] = useState("");
  const [tampil, setTampil] = useState(PER_HALAMAN);
  const [dibuka, setDibuka] = useState(null);
  useCariUrl((teks) => setCari(teks));

  const muat = useCallback(async () => {
    setMemuat(true);
    setError("");
    try {
      const unit = await resolveUnit(activeUnit);
      if (!unit) throw new Error("Unit kerja belum ditentukan.");
      const [daftarMks, grup, pk, progres] = await Promise.all([
        fetchMksOptions(unit.id),
        ambilDaftarDokumen(),
        ambilPk(unit.id),
        ambilProgres(unit.id),
      ]);
      setData({ unit, mks: daftarMks, grup, pk, progres });
      if (!grup.length) setError("Daftar dokumen tidak bisa dibaca. Muat ulang halaman ini.");
    } catch (err) {
      setError(friendlyError(err, "Data kelengkapan gagal dimuat."));
    } finally {
      setMemuat(false);
    }
  }, [activeUnit]);

  useEffect(() => {
    muat();
  }, [muat]);

  const idDokumen = useMemo(() => data.grup.flatMap((g) => g.dokumen.map((d) => d.id)), [data.grup]);
  const total = idDokumen.length;
  const namaMks = useMemo(() => Object.fromEntries(data.mks.map((m) => [m.value, m.label])), [data.mks]);
  const daftarBulan = useMemo(
    () => [...new Set(data.pk.map((p) => p.tanggal_pk?.slice(0, 7)).filter(Boolean))].sort().reverse(),
    [data.pk],
  );

  // bulan, MKS, dan nama lebih dulu; jumlah lengkap dihitung dari hasil ini
  const dasar = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return data.pk
      .filter(
        (p) =>
          (!bulan || p.tanggal_pk?.startsWith(bulan)) &&
          (!mks || p.mks_id === mks) &&
          (!kata || [p.nama_debitur, p.nomor_pk, p.nomor_aplikasi, p.nomor_ktp].some((v) => v?.toLowerCase().includes(kata))),
      )
      .map((p) => ({ ...p, jumlah: idDokumen.filter((id) => data.progres[p.id]?.has(id)).length }));
  }, [data.pk, data.progres, idDokumen, cari, bulan, mks]);

  const lengkap = (p) => total > 0 && p.jumlah >= total;
  const jumlahLengkap = dasar.filter(lengkap).length;
  const hasil = kondisi ? dasar.filter((p) => lengkap(p) === (kondisi === "lengkap")) : dasar;
  const disaring = Boolean(cari.trim() || bulan || mks || kondisi);

  const ubahProgres = useCallback(
    (pkId, ids) => setData((d) => ({ ...d, progres: { ...d.progres, [pkId]: ids } })),
    [],
  );

  function ganti(setter) {
    return (e) => {
      setter(e.target.value);
      setTampil(PER_HALAMAN);
    };
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Kelengkapan Dokumen PK</h1>
          <p className="mt-0.5 text-sm text-zinc-500">{activeUnit.name}</p>
        </div>
        <button
          type="button"
          onClick={muat}
          disabled={memuat}
          aria-label="Muat ulang"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 sm:h-10 sm:w-10"
        >
          <RefreshCw size={16} className={memuat ? "animate-spin" : ""} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-white p-3 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr_1fr]">
        <div className="relative col-span-2 sm:col-span-3 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={ganti(setCari)}
            placeholder="Cari nama, nomor PK, NIK"
            aria-label="Cari debitur"
            className={`${pilihan} pl-9`}
          />
        </div>
        <select value={bulan} onChange={ganti(setBulan)} aria-label="Bulan PK" className={pilihan}>
          <option value="">Semua bulan</option>
          {daftarBulan.map((b) => (
            <option key={b} value={b}>
              {namaBulan(b)}
            </option>
          ))}
        </select>
        <select value={mks} onChange={ganti(setMks)} aria-label="MKS" className={pilihan}>
          <option value="">Semua MKS</option>
          {data.mks.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          value={kondisi}
          onChange={ganti(setKondisi)}
          aria-label="Kelengkapan"
          className={`${pilihan} col-span-2 sm:col-span-1`}
        >
          <option value="">Lengkap dan belum</option>
          <option value="belum">Belum lengkap</option>
          <option value="lengkap">Sudah lengkap</option>
        </select>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

      {memuat && !data.pk.length ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-zinc-200/70" />
          ))}
        </div>
      ) : error && !data.pk.length ? null : (
        <>
          <p className="text-sm text-zinc-600">
            <b className="text-zinc-900">{dasar.length}</b> debitur, {jumlahLengkap} lengkap, {dasar.length - jumlahLengkap} belum
          </p>
          {hasil.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center text-sm text-zinc-500">
              {disaring ? "Tidak ada debitur yang cocok dengan pilihan ini." : "Belum ada data PK di unit ini."}
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
              {hasil.slice(0, tampil).map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setDibuka(p)}
                    disabled={!total}
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none"
                  >
                    <span className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center sm:gap-6">
                      <span className="block min-w-0">
                        <span className="block truncate text-sm font-semibold text-zinc-900">{p.nama_debitur}</span>
                        <span className="block truncate text-xs text-zinc-500">{p.nomor_pk || "Nomor PK belum ada"}</span>
                        <span className="block truncate text-xs text-zinc-500">
                          {[namaMks[p.mks_id], p.tanggal_pk && tanggal(p.tanggal_pk)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="mt-2 block sm:mt-0">
                        <Progres jumlah={p.jumlah} total={total} />
                      </span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-zinc-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hasil.length > tampil ? (
            <button
              type="button"
              onClick={() => setTampil((n) => n + PER_HALAMAN)}
              className="h-11 w-full rounded-lg border border-zinc-300 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Tampilkan lagi ({hasil.length - tampil} debitur)
            </button>
          ) : null}
        </>
      )}

      {dibuka ? (
        <CeklisDebitur
          key={dibuka.id}
          pk={dibuka}
          namaMks={namaMks[dibuka.mks_id]}
          unit={data.unit}
          grup={data.grup}
          onProgres={ubahProgres}
          onClose={() => setDibuka(null)}
        />
      ) : null}
    </div>
  );
}
