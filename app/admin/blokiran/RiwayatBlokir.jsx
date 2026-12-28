"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, ChevronRight, History, Loader2, RefreshCw, Search, X } from "lucide-react";
import { rp } from "@/components/admin/BukaBlokir";
import { LapisKembali } from "@/lib/kembali";
import PindahData from "./PindahData";

const KEADAAN = [
  ["", "Semua"],
  ["aktif", "Masih di list"],
  ["selesai", "Sudah selesai"],
  ["ditutup", "Sudah ditutup"],
  ["belumtutup", "Belum ditutup"],
];

const tgl = (v) => {
  if (!v) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
  if (!m) return "-";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(+m[1], +m[2] - 1, +m[3]),
  );
};
const waktu = (v) =>
  v
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(v))
    : "-";

function Lencana({ r }) {
  if (r.dihapus_at)
    return <span className="rounded-full bg-zinc-200 px-2.5 py-1 text-[11px] font-bold text-zinc-700">Selesai</span>;
  if (r.status_pengembalian === "DONE")
    return <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">Ditutup</span>;
  if (r.status_dibuka === "DONE")
    return <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">Dibuka</span>;
  return <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-600">Pengajuan</span>;
}

export default function RiwayatBlokir({ unit }) {
  const [cariKetik, setCariKetik] = useState("");
  const [cari, setCari] = useState("");
  const [keadaan, setKeadaan] = useState("");
  const [dari, setDari] = useState("");
  const [sampai, setSampai] = useState("");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [halaman, setHalaman] = useState(1);
  const [perHalaman, setPerHalaman] = useState(30);
  const [memuat, setMemuat] = useState(true);
  const [error, setError] = useState("");
  const [dibuka, setDibuka] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setCari(cariKetik.trim()), 350);
    return () => clearTimeout(t);
  }, [cariKetik]);

  const muat = useCallback(
    async (hal = 1) => {
      setMemuat(true);
      setError("");
      try {
        const res = await fetch(
          `/api/request-buka-blokir?${new URLSearchParams({
            riwayat: "1",
            unit_kode: unit.code,
            halaman: String(hal),
            q: cari,
            keadaan,
            dari,
            sampai,
          })}`,
          { cache: "no-store", credentials: "same-origin" },
        );
        const hasil = await res.json().catch(() => null);
        if (!res.ok) throw new Error(hasil?.error || "Riwayat gagal dimuat.");
        setRows((cur) => (hal === 1 ? hasil.rows || [] : [...cur, ...(hasil.rows || [])]));
        setTotal(hasil.total || 0);
        setHalaman(hal);
        setPerHalaman(hasil.perHalaman || 30);
      } catch (err) {
        setError(err.message || "Riwayat gagal dimuat.");
      } finally {
        setMemuat(false);
      }
    },
    [unit.code, cari, keadaan, dari, sampai],
  );

  useEffect(() => {
    muat(1);
  }, [muat]);

  const masihAda = rows.length < total;
  const input =
    "h-11 w-full min-w-0 rounded-full border-0 bg-white px-4 text-base shadow-sm ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-emerald-600 sm:text-sm";

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={cariKetik}
              onChange={(e) => setCariKetik(e.target.value)}
              placeholder="Cari nama, rekening, atau MKS"
              aria-label="Cari riwayat blokir"
              className={`${input} h-12 pl-11`}
            />
          </div>
          <button
            type="button"
            onClick={() => muat(1)}
            disabled={memuat}
            aria-label="Muat ulang riwayat"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-zinc-600 shadow-sm ring-1 ring-zinc-200 disabled:opacity-50"
          >
            <RefreshCw size={18} className={memuat ? "animate-spin" : ""} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0">
            <span className="mb-1 block px-2 text-[11px] font-semibold text-zinc-500">Tanggal dari</span>
            <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} className={input} />
          </label>
          <label className="min-w-0">
            <span className="mb-1 block px-2 text-[11px] font-semibold text-zinc-500">Sampai</span>
            <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} className={input} />
          </label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Keadaan">
          {KEADAAN.map(([k, l]) => (
            <button
              key={k || "semua"}
              type="button"
              role="tab"
              aria-selected={keadaan === k}
              onClick={() => setKeadaan(k)}
              className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition active:scale-95 ${
                keadaan === k ? "bg-[#174C40] text-white shadow-sm" : "bg-white text-zinc-700 ring-1 ring-zinc-200"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <p className="px-1 text-xs text-zinc-500">
          {memuat && !rows.length ? "Memuat..." : `${total} catatan`} · tersimpan permanen, tidak ikut terhapus dari list
        </p>
      </div>

      {error ? <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</p> : null}

      {memuat && !rows.length ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-zinc-200/70" />
          ))}
        </div>
      ) : !rows.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center text-sm text-zinc-500">
          Tidak ada riwayat yang cocok.
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setDibuka(r)}
                className="w-full rounded-2xl bg-white p-3.5 text-left shadow-sm ring-1 ring-zinc-200/80 transition hover:ring-zinc-300 active:scale-[0.98]"
              >
                <span className="flex items-start gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-zinc-900">{r.nama_debitur}</span>
                    <span className="block truncate text-xs text-zinc-500">
                      {r.nama_mks || "-"} · {r.nomor_rekening_pinjaman || "-"}
                    </span>
                  </span>
                  <Lencana r={r} />
                  <ChevronRight size={18} className="hidden shrink-0 text-zinc-300 sm:block" />
                </span>
                <span className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-zinc-50 p-2.5 text-xs">
                  {[
                    ["Dicatat", tgl(r.tanggal)],
                    ["Dibuka", r.dibuka_at ? tgl(r.dibuka_at) : "-"],
                    ["Ditutup", r.ditutup_at ? tgl(r.ditutup_at) : "-"],
                  ].map(([k, v], i) => (
                    <span key={k} className={`min-w-0 ${i ? "border-l border-zinc-200 pl-2" : ""}`}>
                      <span className="block text-[11px] text-zinc-500">{k}</span>
                      <span className="block font-semibold text-zinc-900">{v}</span>
                    </span>
                  ))}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                  <span>
                    Dibuka <b className="tabular-nums text-zinc-900">{rp(r.blokiran_dibuka)}</b>
                  </span>
                  <span className={r.sudah_bayar ? "font-semibold text-emerald-700" : "text-zinc-500"}>
                    {r.sudah_bayar ? "Sudah bayar" : "Belum bayar"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {masihAda ? (
        <button
          type="button"
          onClick={() => muat(halaman + 1)}
          disabled={memuat}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-semibold text-zinc-700 ring-1 ring-zinc-200 disabled:opacity-60"
        >
          {memuat ? <Loader2 size={16} className="animate-spin" /> : null}
          Muat {Math.min(perHalaman, total - rows.length)} lagi
        </button>
      ) : null}

      {dibuka ? (
        <DetailRiwayat
          key={dibuka.id}
          r={dibuka}
          onClose={() => setDibuka(null)}
          navigasi={{
            posisi: rows.findIndex((x) => x.id === dibuka.id),
            jumlah: rows.length,
            onSebelum: () => {
              const i = rows.findIndex((x) => x.id === dibuka.id);
              if (i > 0) setDibuka(rows[i - 1]);
            },
            onBerikut: () => {
              const i = rows.findIndex((x) => x.id === dibuka.id);
              if (i >= 0 && i < rows.length - 1) setDibuka(rows[i + 1]);
            },
          }}
        />
      ) : null}
    </div>
  );
}

function DetailRiwayat({ r, onClose, navigasi }) {
  const kejadian = [...(Array.isArray(r.kejadian) ? r.kejadian : [])].sort((a, b) =>
    String(a.waktu || "").localeCompare(String(b.waktu || "")),
  );
  const sekarang = Number(r.blokiran_awal || 0) - (r.status_dibuka === "DONE" && r.status_pengembalian !== "DONE" ? Number(r.blokiran_dibuka || 0) : 0);
  const baris = [
    ["Tanggal dicatat", tgl(r.tanggal)],
    ["Dicatat oleh", r.pemohon_nama],
    ["MKS / SGP", r.nama_mks],
    ["Rek. pinjaman", r.nomor_rekening_pinjaman],
    ["Rek. tabungan", r.nomor_rekening_tabungan],
    ["Keterangan", r.tujuan_bb],
    ["Blokiran awal", rp(r.blokiran_awal)],
    ["Nominal dibuka", rp(r.blokiran_dibuka)],
    ["Blokiran sekarang", r.dihapus_at || r.status_pengembalian === "DONE" ? rp(r.blokiran_awal) : rp(sekarang)],
    ["Dibuka", r.dibuka_at ? `${waktu(r.dibuka_at)}${r.dibuka_oleh_nama ? ` · ${r.dibuka_oleh_nama}` : ""}` : "Belum"],
    ["Ditutup", r.ditutup_at ? `${waktu(r.ditutup_at)}${r.ditutup_oleh_nama ? ` · ${r.ditutup_oleh_nama}` : ""}` : "Belum"],
    ["Bayar", r.sudah_bayar ? `Sudah · ${waktu(r.bayar_at)}${r.bayar_oleh_nama ? ` · ${r.bayar_oleh_nama}` : ""}` : "Belum"],
    ["Keluar dari list", r.dihapus_at ? waktu(r.dihapus_at) : "Masih di list"],
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Riwayat blokir ${r.nama_debitur}`}
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl ${navigasi?.jumlah > 1 ? "" : "pb-[max(1rem,env(safe-area-inset-bottom))]"}`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              <History size={13} /> Riwayat pembukaan blokir
            </p>
            <h2 className="mt-0.5 break-words text-base font-bold text-zinc-900">{r.nama_debitur}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Lencana r={r} />
            <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="space-y-4 px-4 pt-4">
          <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-2 text-sm">
            {baris.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-zinc-500">{k}</dt>
                <dd className="break-words text-zinc-900">{v || "-"}</dd>
              </div>
            ))}
          </dl>
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-zinc-800">
              <CalendarClock size={16} /> Jejak perubahan
            </h3>
            {kejadian.length ? (
              <ol className="relative space-y-3 border-l-2 border-zinc-200 pl-4">
                {kejadian.map((e, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full bg-[#174C40] ring-2 ring-white" />
                    <p className="text-sm font-semibold text-zinc-900">{e.aksi}</p>
                    <p className="text-xs text-zinc-500">
                      {waktu(e.waktu)}
                      {e.oleh ? ` · ${e.oleh}` : ""}
                    </p>
                    {e.ket ? (
                      <p className="mt-0.5 text-xs text-zinc-600">
                        {String(e.ket).replace(/\d{4,}(?:\.\d+)?/g, (n) => Math.round(Number(n)).toLocaleString("id-ID"))}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-zinc-400">Belum ada catatan perubahan.</p>
            )}
          </section>
        </div>
        {navigasi ? (
          <div className="sticky bottom-0 mt-4 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            <PindahData {...navigasi} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
