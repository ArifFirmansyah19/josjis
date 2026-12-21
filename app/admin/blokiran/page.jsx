"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, Plus, RefreshCw, Search, X } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { FormBukaBlokir, kirimBlokir, rp } from "@/components/admin/BukaBlokir";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";

const pilihan =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const sudahDitutup = (r) => r.status_pengembalian === "DONE";
// pengajuan dari MKS yang blokirannya belum dibuka Admin
const belumDibuka = (r) => r.status_dibuka !== "DONE";
const blokiranSekarang = (r) =>
  sudahDitutup(r) || belumDibuka(r) ? Number(r.blokiran_awal) : Number(r.blokiran_awal) - Number(r.blokiran_dibuka);

const tanggal = (v) =>
  v ? new Date(v.length === 10 ? `${v}T00:00:00+07:00` : v).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }) : "-";
const waktu = (v) =>
  v
    ? new Date(v).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })
    : "-";

function Status({ row }) {
  const [teks, warna] = sudahDitutup(row)
    ? ["Sudah ditutup", "bg-emerald-100 text-emerald-800"]
    : belumDibuka(row)
      ? ["Pengajuan MKS", "bg-zinc-200 text-zinc-700"]
      : ["Belum ditutup", "bg-amber-100 text-amber-900"];
  return <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${warna}`}>{teks}</span>;
}

export default function ListPembukaanBlokirPage() {
  const { activeUnit } = useUnit();
  return <DaftarBlokir key={activeUnit.code} unit={activeUnit} />;
}

function DaftarBlokir({ unit }) {
  const [rows, setRows] = useState([]);
  const [admin, setAdmin] = useState(false);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState("");
  const [cari, setCari] = useState("");
  const [mks, setMks] = useState("");
  const [status, setStatus] = useState("");
  const [dibukaId, setDibukaId] = useState(null);
  const [manual, setManual] = useState(false);
  const [pesan, setPesan] = useState("");
  useCariUrl((teks) => {
    setCari(teks);
    setMks("");
    setStatus("");
  });

  const muat = useCallback(async () => {
    setMemuat(true);
    setError("");
    try {
      const res = await fetch(`/api/request-buka-blokir?${new URLSearchParams({ bulan: "semua", unit_kode: unit.code })}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const hasil = await res.json().catch(() => null);
      if (!res.ok) throw new Error(hasil?.error || "Data blokir gagal dimuat.");
      setRows(hasil.rows || []);
      setAdmin(hasil.role === "ADMIN");
    } catch (err) {
      setError(err.message || "Data blokir gagal dimuat.");
    } finally {
      setMemuat(false);
    }
  }, [unit.code]);

  useEffect(() => {
    muat();
  }, [muat]);

  const daftarMks = useMemo(
    () =>
      [...new Map(rows.map((r) => [r.mks_id, r.nama_mks])).entries()].sort((a, b) => a[1].localeCompare(b[1], "id")),
    [rows],
  );

  const hasil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!mks || r.mks_id === mks) &&
        (!status || sudahDitutup(r) === (status === "sudah")) &&
        (!kata ||
          [r.nama_debitur, r.nomor_rekening_pinjaman, r.nomor_rekening_tabungan, r.nama_mks, r.tujuan_bb].some((v) =>
            String(v || "").toLowerCase().includes(kata),
          )),
    );
  }, [rows, cari, mks, status]);

  const masihBuka = hasil.filter((r) => !sudahDitutup(r) && !belumDibuka(r));
  const dibuka = rows.find((r) => r.id === dibukaId);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">List Pembukaan Blokir</h1>
          <p className="mt-0.5 text-sm text-zinc-500">{unit.name}</p>
        </div>
        <div className="flex shrink-0 gap-2">
        {admin ? (
          <button
            type="button"
            onClick={() => setManual(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#174C40] px-3.5 text-sm font-semibold text-white hover:bg-[#123d33] sm:h-10"
          >
            <Plus size={16} /> Tambah manual
          </button>
        ) : null}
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
      </div>

      {pesan ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {pesan}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-white p-3 lg:grid-cols-[minmax(0,1.6fr)_1fr_1fr]">
        <div className="relative col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama atau rekening"
            aria-label="Cari data blokir"
            className={`${pilihan} pl-9`}
          />
        </div>
        <select value={mks} onChange={(e) => setMks(e.target.value)} aria-label="MKS" className={pilihan}>
          <option value="">Semua MKS</option>
          {daftarMks.map(([id, nama]) => (
            <option key={id} value={id}>
              {nama}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className={pilihan}>
          <option value="">Semua status</option>
          <option value="belum">Belum ditutup</option>
          <option value="sudah">Sudah ditutup</option>
        </select>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

      {memuat && !rows.length ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-zinc-200/70" />
          ))}
        </div>
      ) : error && !rows.length ? null : (
        <>
          <p className="text-sm text-zinc-600">
            <b className="text-zinc-900">{hasil.length}</b> data, {masihBuka.length} belum ditutup senilai{" "}
            <b className="text-zinc-900">{rp(masihBuka.reduce((s, r) => s + Number(r.blokiran_dibuka), 0))}</b>
          </p>
          {hasil.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center text-sm text-zinc-500">
              {rows.length
                ? "Tidak ada data yang cocok dengan pilihan ini."
                : "Belum ada blokiran yang dibuka. Tambahkan lewat tombol Buka blokir di data AGF, Kol > 1, Easy Call, Pinjaman Aktif, atau Tambah manual."}
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
              {hasil.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setDibukaId(r.id)}
                    className="w-full px-4 py-3.5 text-left hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)_7.5rem] lg:items-center lg:gap-6"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-zinc-900">{r.nama_debitur}</span>
                        <span className="block truncate text-xs text-zinc-500">
                          {r.nama_mks} · {tanggal(r.tanggal)}
                        </span>
                      </span>
                      <span className="lg:hidden">
                        <Status row={r} />
                      </span>
                    </span>
                    <span className="mt-2.5 grid grid-cols-3 gap-2 lg:mt-0">
                      {[
                        ["Awal", r.blokiran_awal],
                        ["Dibuka", r.blokiran_dibuka],
                        ["Sekarang", blokiranSekarang(r)],
                      ].map(([k, v]) => (
                        <span key={k} className="min-w-0">
                          <span className="block text-xs text-zinc-500">{k}</span>
                          <span className="block break-words text-sm font-semibold tabular-nums text-zinc-900">{rp(v)}</span>
                        </span>
                      ))}
                    </span>
                    <span className="hidden justify-self-end lg:block">
                      <Status row={r} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {manual ? (
        <FormBukaBlokir
          data={{ unit: unit.value, sumber: "" }}
          onClose={() => setManual(false)}
          onTersimpan={(row) => {
            setManual(false);
            setRows((cur) => [row, ...cur.filter((r) => r.id !== row.id)]);
            setPesan(`Blokiran ${row.nama_debitur} ditambahkan.`);
            muat();
          }}
        />
      ) : null}

      {dibuka ? (
        <Detail
          key={dibuka.id}
          row={dibuka}
          admin={admin}
          unitKode={unit.code}
          onClose={() => setDibukaId(null)}
          onBerubah={(baru) => setRows((cur) => cur.map((r) => (r.id === baru.id ? { ...r, ...baru } : r)))}
        />
      ) : null}
    </div>
  );
}

function Detail({ row, admin, unitKode, onClose, onBerubah }) {
  const [sibuk, setSibuk] = useState("");
  const [gagal, setGagal] = useState("");
  const [ubah, setUbah] = useState(false);
  const ditutup = sudahDitutup(row);
  const pengajuan = belumDibuka(row);

  async function kirim(id, isi) {
    setGagal("");
    setSibuk(id);
    try {
      onBerubah(await kirimBlokir("PATCH", { id: row.id, unit_kode: unitKode, ...isi }));
    } catch (err) {
      setGagal(err.message);
    } finally {
      setSibuk("");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail blokir ${row.nama_debitur}`}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5">
          <div className="min-w-0">
            <h2 className="break-words text-base font-bold text-zinc-900">{row.nama_debitur}</h2>
            <p className="mt-0.5 text-xs text-zinc-500">{row.nama_mks}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Status row={row} />
            <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="space-y-4 px-4 pt-4">
          <dl className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 px-3 text-sm">
            {[
              ["Blokiran awal", row.blokiran_awal],
              ["Nominal buka blokir", row.blokiran_dibuka],
              ["Blokiran sekarang", blokiranSekarang(row)],
            ].map(([k, v], i) => (
              <div key={k} className="flex items-center justify-between gap-3 py-2.5">
                <dt className={i === 2 ? "font-semibold text-zinc-900" : "text-zinc-600"}>{k}</dt>
                <dd className={`tabular-nums ${i === 2 ? "text-base font-bold text-[#174C40]" : "font-semibold text-zinc-900"}`}>{rp(v)}</dd>
              </div>
            ))}
          </dl>

          {admin ? (
            <fieldset disabled={Boolean(sibuk)}>
              <legend className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-zinc-800">
                Blokiran sudah ditutup? {sibuk === "tutup" ? <Loader2 size={14} className="animate-spin text-zinc-500" /> : null}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  [false, "Belum", "border-amber-500 bg-amber-50 text-amber-900"],
                  [true, "Sudah", "border-emerald-600 bg-emerald-50 text-emerald-900"],
                ].map(([nilai, teks, warna]) => (
                  <button
                    key={teks}
                    type="button"
                    aria-pressed={ditutup === nilai}
                    onClick={() => ditutup !== nilai && kirim("tutup", { action: "tutup", ditutup: nilai })}
                    className={`h-12 rounded-lg border text-sm font-bold ${ditutup === nilai ? warna : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50"}`}
                  >
                    {teks}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                {ditutup
                  ? "Blokiran sudah kembali ke nilai awal. Data ini terhapus otomatis pukul 00.00."
                  : pengajuan
                    ? "Blokiran belum dibuka, masih pengajuan dari MKS."
                    : "Blokiran masih berkurang sebesar nominal yang dibuka."}
              </p>
            </fieldset>
          ) : null}

          {admin && pengajuan ? (
            <button
              type="button"
              onClick={() => kirim("buka", { field: "status_dibuka", value: "DONE" })}
              disabled={Boolean(sibuk)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60"
            >
              {sibuk === "buka" ? <Loader2 size={16} className="animate-spin" /> : null} Tandai blokiran sudah dibuka
            </button>
          ) : null}

          {gagal ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {gagal}
            </p>
          ) : null}

          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 text-sm">
            {[
              ["Rek. pinjaman", row.nomor_rekening_pinjaman],
              ["Rek. tabungan", row.nomor_rekening_tabungan],
              ["Tanggal", tanggal(row.tanggal)],
              ["Keterangan", row.tujuan_bb],
              ["Dicatat oleh", row.pemohon_nama],
              ...(pengajuan ? [] : [["Dibuka", waktu(row.status_dibuka_at)]]),
              ...(ditutup ? [["Ditutup", waktu(row.status_pengembalian_at)]] : []),
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-zinc-500">{k}</dt>
                <dd className="break-words text-zinc-900">{v || "-"}</dd>
              </div>
            ))}
          </dl>

          {admin && !ditutup && !row.is_locked ? (
            <button
              type="button"
              onClick={() => setUbah(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Pencil size={15} /> Ubah nominal
            </button>
          ) : null}
        </div>
      </div>

      {ubah ? (
        <FormBukaBlokir
          row={row}
          unitKode={unitKode}
          onClose={() => setUbah(false)}
          onTersimpan={(baru) => {
            onBerubah(baru);
            setUbah(false);
          }}
        />
      ) : null}
    </div>
  );
}
