"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, CircleDollarSign, History, LockKeyhole, Download, FileSpreadsheet, FileText, Loader2, MessageCircle, Pencil, Plus, RefreshCw, Search, X } from "lucide-react";
import { kirimGambarWa, namaFileSgp, TANPA_GAMBAR } from "@/app/admin/raportmu/components/kirimGambar";
import { useUnit } from "@/components/UnitContext";
import { FormBukaBlokir, kirimBlokir, rp } from "@/components/admin/BukaBlokir";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";
import { supabase } from "@/lib/supabase";
import RiwayatBlokir from "./RiwayatBlokir";
import PindahData from "./PindahData";
import { belumDibuka, blokiranSekarang, sudahDitutup, teksStatus, unduhBlokir } from "./unduhBlokir";

const pilihan =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const STATUS = [
  ["", "Semua"],
  ["tutupbayar", "Ditutup & sudah bayar"],
  ["tutupbelumbayar", "Ditutup, belum bayar"],
  ["belum", "Belum ditutup"],
  ["sudah", "Sudah ditutup"],
];
const cocokStatus = (r, s) => {
  if (!s) return true;
  if (s === "sudah") return sudahDitutup(r);
  if (s === "tutupbayar") return sudahDitutup(r) && Boolean(r.sudah_bayar);
  if (s === "tutupbelumbayar") return sudahDitutup(r) && !r.sudah_bayar;
  return !sudahDitutup(r);
};
const inisial = (nama) =>
  String(nama || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((k) => k[0])
    .join("")
    .toUpperCase();

const tanggal = (v) =>
  v ? new Date(v.length === 10 ? `${v}T00:00:00+07:00` : v).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }) : "-";
const waktu = (v) =>
  v
    ? new Date(v).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })
    : "-";

function TandaBayar({ sudah }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
        sudah ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-600"
      }`}
    >
      <CircleDollarSign size={13} />
      {sudah ? "Sudah bayar" : "Belum bayar"}
    </span>
  );
}

function Status({ row }) {
  const [teks, warna] = sudahDitutup(row)
    ? ["Sudah ditutup", "bg-emerald-100 text-emerald-800"]
    : ["Belum ditutup", "bg-amber-100 text-amber-900"];
  return <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${warna}`}>{teks}</span>;
}

export default function ListPembukaanBlokirPage() {
  const { activeUnit } = useUnit();
  const [tab, setTab] = useState("daftar");
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-zinc-200/70 p-1 sm:mb-4" role="tablist" aria-label="Tampilan">
        {[
          ["daftar", "Daftar blokiran", LockKeyhole],
          ["riwayat", "Riwayat", History],
        ].map(([k, l, Ikon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
              tab === k ? "bg-white text-[#174C40] shadow-sm" : "text-zinc-600"
            }`}
          >
            <Ikon size={16} /> {l}
          </button>
        ))}
      </div>
      {tab === "daftar" ? (
        <DaftarBlokir key={activeUnit.code} unit={activeUnit} />
      ) : (
        <div className="pb-24 lg:pb-6">
          <RiwayatBlokir key={activeUnit.code} unit={activeUnit} />
        </div>
      )}
    </div>
  );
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
  const [menuUnduh, setMenuUnduh] = useState(false);
  const [mengunduh, setMengunduh] = useState(false);
  const [dipilih, setDipilih] = useState(() => new Set());
  const [bukaKirim, setBukaKirim] = useState(false);
  const [kirimSemua, setKirimSemua] = useState(false);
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
        cocokStatus(r, status) &&
        (!kata ||
          [r.nama_debitur, r.nomor_rekening_pinjaman, r.nomor_rekening_tabungan, r.nama_mks, r.tujuan_bb].some((v) =>
            String(v || "").toLowerCase().includes(kata),
          )),
    );
  }, [rows, cari, mks, status]);

  // jumlah per status mengikuti MKS dan pencarian yang dipilih
  const jumlahStatus = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    const dasar = rows.filter(
      (r) =>
        (!mks || r.mks_id === mks) &&
        (!kata ||
          [r.nama_debitur, r.nomor_rekening_pinjaman, r.nomor_rekening_tabungan, r.nama_mks, r.tujuan_bb].some((v) =>
            String(v || "").toLowerCase().includes(kata),
          )),
    );
    return Object.fromEntries(STATUS.map(([k]) => [k, dasar.filter((r) => cocokStatus(r, k)).length]));
  }, [rows, cari, mks]);

  const terpilih = useMemo(() => rows.filter((r) => dipilih.has(r.id)), [rows, dipilih]);
  const [bayarSibuk, setBayarSibuk] = useState("");
  async function ubahBayar(r) {
    if (bayarSibuk) return;
    setBayarSibuk(r.id);
    setPesan("");
    try {
      const baru = await kirimBlokir("PATCH", { id: r.id, unit_kode: unit.code, action: "bayar", sudah_bayar: !r.sudah_bayar });
      setRows((cur) => cur.map((x) => (x.id === baru.id ? { ...x, ...baru } : x)));
    } catch (err) {
      setError(err.message || "Status bayar gagal disimpan.");
    } finally {
      setBayarSibuk("");
    }
  }
  const semuaDipilih = hasil.length > 0 && hasil.every((r) => dipilih.has(r.id));
  const ubahPilih = (id) =>
    setDipilih((cur) => {
      const baru = new Set(cur);
      if (baru.has(id)) baru.delete(id);
      else baru.add(id);
      return baru;
    });
  const pilihSemua = () =>
    setDipilih((cur) => {
      const baru = new Set(cur);
      hasil.forEach((r) => (semuaDipilih ? baru.delete(r.id) : baru.add(r.id)));
      return baru;
    });

  const masihBuka = hasil.filter((r) => !sudahDitutup(r) && !belumDibuka(r));
  const nilaiBuka = masihBuka.reduce((s, r) => s + Number(r.blokiran_dibuka), 0);
  const dibuka = rows.find((r) => r.id === dibukaId);
  const posisiDibuka = hasil.findIndex((r) => r.id === dibukaId);

  async function unduh(format) {
    setMenuUnduh(false);
    setMengunduh(true);
    try {
      await unduhBlokir(format, hasil, unit.name, {
        status: STATUS.find(([k]) => k === status && k)?.[1] || "",
        mks: daftarMks.find(([id]) => id === mks)?.[1] || "",
        cari: cari.trim(),
      });
      setPesan(`${format === "pdf" ? "PDF" : "Excel"} ${hasil.length} data diunduh.`);
    } catch (err) {
      console.error("Unduh blokir:", err);
      setError("File gagal dibuat. Coba lagi.");
    } finally {
      setMengunduh(false);
    }
  }

  const ikonBtn =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition active:scale-95 disabled:opacity-50 sm:rounded-xl";

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 pb-24 sm:space-y-4 lg:pb-6">
      {/* kepala gaya aplikasi */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#174C40] to-[#0f3a30] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-emerald-100/80">{unit.name}</p>
            <h1 className="text-xl font-bold tracking-tight">Blokiran Pinjaman</h1>
          </div>
          <button
            type="button"
            onClick={() => setKirimSemua(true)}
            disabled={!hasil.length}
            aria-label="Kirim foto ke WhatsApp per SGP"
            title="Kirim foto per SGP"
            className={ikonBtn}
          >
            <MessageCircle size={18} />
          </button>
          <button type="button" onClick={() => setMenuUnduh(true)} disabled={!hasil.length || mengunduh} aria-label="Unduh PDF atau Excel" className={ikonBtn}>
            {mengunduh ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
          </button>
          <button type="button" onClick={muat} disabled={memuat} aria-label="Muat ulang" className={ikonBtn}>
            <RefreshCw size={18} className={memuat ? "animate-spin" : ""} />
          </button>
          {admin ? (
            <button
              type="button"
              onClick={() => setManual(true)}
              className="hidden h-11 shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-bold text-[#174C40] transition hover:bg-emerald-50 active:scale-95 lg:inline-flex"
            >
              <Plus size={16} /> Tambah manual
            </button>
          ) : null}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["Data", `${hasil.length}`],
            ["Belum ditutup", `${masihBuka.length}`],
            ["Nilai dibuka", rp(nilaiBuka)],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
              <p className="truncate text-[11px] text-emerald-100/80">{k}</p>
              <p className="break-words text-sm font-bold tabular-nums sm:text-base">{v}</p>
            </div>
          ))}
        </div>
      </section>

      {pesan ? (
        <p role="status" className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
          {pesan}
        </p>
      ) : null}

      {/* cari dan saring */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari nama atau rekening"
              aria-label="Cari data blokir"
              className="h-12 w-full rounded-full border-0 bg-white pl-11 pr-4 text-base shadow-sm ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-emerald-600 sm:text-sm"
            />
          </div>
          <select
            value={mks}
            onChange={(e) => setMks(e.target.value)}
            aria-label="MKS"
            className="h-12 w-32 shrink-0 rounded-full border-0 bg-white px-4 text-sm font-medium shadow-sm ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-emerald-600 sm:w-48"
          >
            <option value="">Semua MKS</option>
            {daftarMks.map(([id, nama]) => (
              <option key={id} value={id}>
                {nama}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Status">
          {STATUS.map(([k, l]) => (
            <button
              key={k || "semua"}
              type="button"
              role="tab"
              aria-selected={status === k}
              onClick={() => setStatus(k)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition active:scale-95 ${
                status === k ? "bg-[#174C40] text-white shadow-sm" : "bg-white text-zinc-700 ring-1 ring-zinc-200"
              }`}
            >
              {l}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${status === k ? "bg-white/20" : "bg-zinc-100 text-zinc-600"}`}>{jumlahStatus[k] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</p> : null}

      {memuat && !rows.length ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-zinc-200/70" />
          ))}
        </div>
      ) : error && !rows.length ? null : hasil.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-10 text-center text-sm text-zinc-500">
          {rows.length
            ? "Tidak ada data yang cocok dengan pilihan ini."
            : "Belum ada blokiran yang dibuka. Tambahkan lewat tombol Buka blokir di data AGF, Kol > 1, Easy Call, Pinjaman Aktif, atau Tambah manual."}
        </div>
      ) : (
        <>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={pilihSemua}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-zinc-700 ring-1 ring-zinc-200 transition active:scale-95"
          >
            <span className={`flex h-5 w-5 items-center justify-center rounded-full ${semuaDipilih ? "bg-emerald-600 text-white" : "ring-2 ring-zinc-300"}`}>
              {semuaDipilih ? <Check size={13} strokeWidth={3} /> : null}
            </span>
            {semuaDipilih ? "Batal pilih semua" : `Pilih semua (${hasil.length})`}
          </button>
          <p className="text-xs text-zinc-500">Ketuk lingkaran nama untuk memilih</p>
        </div>
        <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
          {hasil.map((r) => {
            const tutup = sudahDitutup(r);
            const ajukan = belumDibuka(r);
            const warna = tutup ? "bg-emerald-100 text-emerald-800" : ajukan ? "bg-zinc-200 text-zinc-700" : "bg-amber-100 text-amber-900";
            return (
              <li key={r.id} className={`relative min-w-0 rounded-2xl ${dipilih.has(r.id) ? "ring-2 ring-emerald-600" : ""}`}>
                {/* ketuk lingkaran untuk memilih debitur yang akan dikirim */}
                <button
                  type="button"
                  onClick={() => ubahPilih(r.id)}
                  aria-pressed={dipilih.has(r.id)}
                  aria-label={`Pilih ${r.nama_debitur} untuk dikirim`}
                  className="absolute left-3.5 top-3.5 z-10 flex h-11 w-11 items-center justify-center rounded-full transition active:scale-90"
                >
                  {dipilih.has(r.id) ? (
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600 text-white">
                      <Check size={20} strokeWidth={3} />
                    </span>
                  ) : (
                    <span className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold ${warna}`}>{inisial(r.nama_debitur)}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => (dipilih.size ? ubahPilih(r.id) : setDibukaId(r.id))}
                  className="w-full rounded-2xl bg-white p-3.5 text-left shadow-sm ring-1 ring-zinc-200/80 transition hover:ring-zinc-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <span className="flex items-center gap-3">
                    <span className="h-11 w-11 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-zinc-900">{r.nama_debitur}</span>
                      <span className="block truncate text-xs text-zinc-500">
                        {r.nama_mks} · {tanggal(r.tanggal)}
                      </span>
                    </span>
                    <Status row={r} />
                    <ChevronRight size={18} className="hidden shrink-0 text-zinc-300 sm:block" />
                  </span>
                  <span className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-zinc-50 p-2.5">
                    {[
                      ["Awal", r.blokiran_awal],
                      ["Dibuka", ajukan ? null : r.blokiran_dibuka],
                      ["Sekarang", blokiranSekarang(r)],
                    ].map(([k, v], i) => (
                      <span key={k} className={`min-w-0 ${i ? "border-l border-zinc-200 pl-2" : ""}`}>
                        <span className="block text-[11px] text-zinc-500">{k}</span>
                        <span className={`block break-words text-sm font-semibold tabular-nums ${i === 2 ? "text-[#174C40]" : "text-zinc-900"}`}>
                          {v === null ? "-" : rp(v)}
                        </span>
                      </span>
                    ))}
                  </span>
                  {r.tujuan_bb ? <span className="mt-2 block truncate text-xs text-zinc-500">{r.tujuan_bb}</span> : null}
                  {!admin ? (
                    <span className="mt-2 block">
                      <TandaBayar sudah={r.sudah_bayar} />
                    </span>
                  ) : (
                    <span className="block h-11" aria-hidden="true" />
                  )}
                </button>
                {admin ? (
                  <button
                    type="button"
                    onClick={() => ubahBayar(r)}
                    disabled={bayarSibuk === r.id}
                    aria-pressed={Boolean(r.sudah_bayar)}
                    aria-label={`${r.nama_debitur}: ${r.sudah_bayar ? "sudah bayar, ketuk untuk ubah ke belum bayar" : "belum bayar, ketuk untuk ubah ke sudah bayar"}`}
                    className={`absolute bottom-3 left-3.5 inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition active:scale-95 disabled:opacity-60 ${
                      r.sudah_bayar
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50"
                    }`}
                  >
                    {bayarSibuk === r.id ? <Loader2 size={14} className="animate-spin" /> : <CircleDollarSign size={15} />}
                    {r.sudah_bayar ? "Sudah bayar" : "Belum bayar"}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        </>
      )}

      {/* bilah pilihan: kirim foto tabel per SGP */}
      {dipilih.size ? (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center gap-2 rounded-2xl bg-zinc-900 p-2 pl-4 text-white shadow-2xl lg:sticky lg:inset-x-auto lg:bottom-3">
          <p className="min-w-0 flex-1 text-sm font-semibold">{terpilih.length} dipilih</p>
          <button type="button" onClick={() => setDipilih(new Set())} aria-label="Hapus pilihan" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10">
            <X size={18} />
          </button>
          <button
            type="button"
            onClick={() => setBukaKirim(true)}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-white transition active:scale-95"
          >
            <MessageCircle size={17} /> Kirim foto
          </button>
        </div>
      ) : null}

      {/* tombol tambah mengambang di HP */}
      {admin && !dipilih.size ? (
        <button
          type="button"
          onClick={() => setManual(true)}
          aria-label="Tambah manual"
          className="fixed bottom-5 right-4 z-40 inline-flex h-14 items-center gap-2 rounded-2xl bg-[#174C40] px-5 text-sm font-bold text-white shadow-lg shadow-emerald-900/30 transition active:scale-95 lg:hidden"
        >
          <Plus size={20} /> Tambah
        </button>
      ) : null}

      {menuUnduh ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && setMenuUnduh(false)}>
          <LapisKembali tutup={() => setMenuUnduh(false)} />
          <div role="dialog" aria-modal="true" aria-label="Pilih format unduhan" className="w-full rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-3xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />
            <p className="text-base font-bold text-zinc-900">Unduh {hasil.length} data</p>
            <p className="mt-0.5 text-xs text-zinc-500">Sesuai pencarian dan saringan yang sedang dipakai.</p>
            <div className="mt-3 space-y-2">
              {[
                ["pdf", FileText, "PDF", "A4 mendatar, siap cetak", "text-red-600 bg-red-50"],
                ["excel", FileSpreadsheet, "Excel", "Bisa diolah lagi", "text-emerald-700 bg-emerald-50"],
              ].map(([k, Ikon, l, ket, warna]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => unduh(k)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left ring-1 ring-zinc-200 transition hover:bg-zinc-50 active:scale-[0.98]"
                >
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${warna}`}>
                    <Ikon size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-zinc-900">{l}</span>
                    <span className="block text-xs text-zinc-500">{ket}</span>
                  </span>
                  <ChevronRight size={18} className="text-zinc-300" />
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setMenuUnduh(false)} className="mt-3 h-12 w-full rounded-2xl text-sm font-semibold text-zinc-600 hover:bg-zinc-50">
              Batal
            </button>
          </div>
        </div>
      ) : null}

      {bukaKirim && terpilih.length ? <KirimFoto baris={terpilih} unitNama={unit.name} onClose={() => setBukaKirim(false)} /> : null}
      {kirimSemua && hasil.length ? <KirimFoto baris={hasil} unitNama={unit.name} onClose={() => setKirimSemua(false)} /> : null}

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
          navigasi={{
            posisi: posisiDibuka,
            jumlah: hasil.length,
            onSebelum: () => posisiDibuka > 0 && setDibukaId(hasil[posisiDibuka - 1].id),
            onBerikut: () => posisiDibuka < hasil.length - 1 && setDibukaId(hasil[posisiDibuka + 1].id),
          }}
          onClose={() => setDibukaId(null)}
          onBerubah={(baru) => setRows((cur) => cur.map((r) => (r.id === baru.id ? { ...r, ...baru } : r)))}
        />
      ) : null}
    </div>
  );
}

/* foto tabel per SGP (MKS) untuk dikirim ke WhatsApp, seperti Kol > 1 */
function KirimFoto({ baris, unitNama, onClose }) {
  const tabel = useRef(null);
  const grup = useMemo(() => {
    const peta = new Map();
    [...baris]
      .sort((a, b) => String(a.nama_mks).localeCompare(String(b.nama_mks), "id") || String(a.nama_debitur).localeCompare(String(b.nama_debitur), "id"))
      .forEach((r) => {
        const k = r.nama_mks || "Tanpa MKS";
        if (!peta.has(k)) peta.set(k, []);
        peta.get(k).push(r);
      });
    return [...peta.entries()];
  }, [baris]);
  const [aktif, setAktif] = useState(0);
  const [kirim, setKirim] = useState(false);
  const [galat, setGalat] = useState("");
  const [terkirim, setTerkirim] = useState(() => new Set());
  // aktif = -1: satu foto berisi semua SGP
  const SEMUA = "All MKS";
  const [sgp, isi] = aktif === -1 ? [SEMUA, grup.flatMap(([, d]) => d)] : grup[Math.min(aktif, grup.length - 1)];
  const judulFoto = `Data Debet AGF Cukup (${sgp})`;
  const total = (f) => isi.reduce((n, r) => n + (Number(f(r)) || 0), 0);
  const angka = (n) => Math.round(Number(n) || 0).toLocaleString("id-ID");

  // Saldo AGF diambil dari RaportMU (pinjaman aktif), bisa diganti Admin bila nasabah sudah setor.
  // Jumlah setor diisi Admin. Isian disimpan di perangkat untuk hari ini.
  const kunciIsian = `josjis_blokir_wa_${new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" })}`;
  const [saldoRaport, setSaldoRaport] = useState({});
  const [isian, setIsian] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem(kunciIsian) || "{}");
    } catch {
      return {};
    }
  });
  const [foto, setFoto] = useState(false);

  useEffect(() => {
    const rek = [...new Set(baris.map((r) => String(r.nomor_rekening_pinjaman || "").trim()).filter(Boolean))];
    if (!rek.length) return;
    let batal = false;
    supabase
      .from("raportmu_aktif")
      .select("rekening, data")
      .in("rekening", rek)
      .then(({ data }) => {
        if (batal) return;
        const peta = {};
        (data || []).forEach((d) => {
          const s = Array.isArray(d.data) ? Number(d.data[26]) : NaN;
          if (Number.isFinite(s)) peta[String(d.rekening).trim()] = s;
        });
        setSaldoRaport(peta);
      });
    return () => {
      batal = true;
    };
  }, [baris]);

  useEffect(() => {
    try {
      window.localStorage.setItem(kunciIsian, JSON.stringify(isian));
    } catch {
      // penyimpanan penuh
    }
  }, [isian, kunciIsian]);

  const keAngka = (v) => Number(String(v ?? "").replace(/[^\d-]/g, "")) || 0;
  const saldoAgf = (r) => {
    const ubah = isian[r.id]?.saldo;
    if (ubah !== undefined && ubah !== "") return keAngka(ubah);
    return saldoRaport[String(r.nomor_rekening_pinjaman || "").trim()];
  };
  // Jumlah setor boleh beberapa kali: "500000+250000+100000" langsung dijumlah
  const bagianSetor = (v) => String(v ?? "").split("+").map(keAngka).filter(Boolean);
  const setor = (r) => bagianSetor(isian[r.id]?.setor).reduce((n, x) => n + x, 0);
  const kekurangan = (r) => {
    const s = saldoAgf(r);
    if (s === undefined) return null;
    return Math.max(0, blokiranSekarang(r) - s - setor(r));
  };
  // Selesai hanya bila sudah bayar DAN saldo AGF sudah menutup blokiran
  const statusBayar = (r) => {
    // dianggap sudah bayar bila ditandai bayar ATAU ada jumlah setor bulan ini
    if (!r.sudah_bayar && !setor(r)) return { teks: "Belum bayar sama sekali", warna: "text-red-700" };
    if (kekurangan(r) === 0) return { teks: "Sudah bayar, blokiran tercukupi", warna: "text-emerald-700" };
    return { teks: "Sudah bayar, saldo belum menutupi blokiran", warna: "text-amber-700" };
  };
  const ubahIsian = (id, kolom, nilai) =>
    setIsian((c) => ({
      ...c,
      [id]: { ...c[id], [kolom]: kolom === "setor" ? nilai.replace(/[^\d+]/g, "").replace(/\+{2,}/g, "+").replace(/^\+/, "") : nilai.replace(/[^\d]/g, "") },
    }));
  // tampilan isian setor: tiap angka diberi titik ribuan, tanda + tetap
  const formatSetor = (v) => String(v ?? "").replace(/\d+/g, (d) => Number(d).toLocaleString("id-ID")).replace(/\+/g, " + ");
  const tambahSetoran = (id) =>
    setIsian((c) => {
      const lama = String(c[id]?.setor ?? "");
      return lama && !lama.endsWith("+") ? { ...c, [id]: { ...c[id], setor: `${lama}+` } } : c;
    });
  const formatIsian = (v) => (v === undefined || v === "" ? "" : keAngka(v).toLocaleString("id-ID"));

  async function kirimWa() {
    setKirim(true);
    setGalat("");
    setFoto(true);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const ok = await kirimGambarWa({
        elemen: tabel.current,
        namaFile: `Debet-AGF-Cukup-${namaFileSgp(sgp)}.png`,
        judul: judulFoto,
        teks: "Saldo AGF belum nutup blokiran",
        pesan: [`*DATA DEBET AGF CUKUP (${sgp.toUpperCase()})*`, "Saldo AGF belum nutup blokiran", "", `*Jumlah:* ${isi.length} debitur`].join("\n"),
      });
      if (!ok) setGalat(TANPA_GAMBAR);
      setTerkirim((c) => new Set(c).add(sgp));
    } catch (err) {
      if (err?.name !== "AbortError") setGalat(err?.message || "Gambar gagal dibuat atau dikirim.");
    } finally {
      setKirim(false);
      setFoto(false);
    }
  }

  const th = "whitespace-nowrap border border-zinc-300 bg-zinc-100 px-2.5 py-1.5 text-left font-semibold text-zinc-800";
  const masukan =
    "w-28 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-right text-xs tabular-nums outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const td = "whitespace-nowrap border border-zinc-200 px-2.5 py-1.5 text-zinc-800";
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Kirim foto tabel">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />
        <div className="flex items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900">Kirim foto tabel</h2>
            <p className="text-xs text-zinc-500">
              {baris.length} debitur · {grup.length} SGP{grup.length > 1 ? " · satu foto per SGP atau semua MKS" : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={kirim} aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>
        {grup.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => setAktif(-1)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${
                aktif === -1 ? "bg-[#174C40] text-white" : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {terkirim.has(SEMUA) ? <Check size={14} strokeWidth={3} /> : null}
              {SEMUA} <span className="text-[11px] opacity-80">{baris.length}</span>
            </button>
            {grup.map(([nama, daftar], i) => (
              <button
                key={nama}
                type="button"
                onClick={() => setAktif(i)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${
                  i === aktif ? "bg-[#174C40] text-white" : "bg-zinc-100 text-zinc-700"
                }`}
              >
                {terkirim.has(nama) ? <Check size={14} strokeWidth={3} /> : null}
                {nama} <span className="text-[11px] opacity-80">{daftar.length}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-auto bg-zinc-50 p-3">
          <div ref={tabel} className="inline-block min-w-full bg-white p-3">
            <div className="mb-2 flex items-end justify-between gap-4 border-b border-zinc-200 pb-2">
              <div>
                <div className="text-sm font-semibold text-zinc-900">{judulFoto}</div>
                <div className="text-xs text-zinc-600">Saldo AGF belum nutup blokiran</div>
              </div>
              <div className="text-xs text-zinc-600">{isi.length} debitur</div>
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr>
                  {["No", "Nama", "Rek. Pinjaman", "Rek. Tabungan", "Blokiran Saat Ini", "Saldo AGF Saat Ini", "Jumlah Setor Bulan Ini", "Kekurangan untuk Menutup AGF", "MKS", "Bayar", "Catatan"].map((h) => (
                    <th key={h} className={th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {isi.map((r, i) => (
                  <tr key={r.id}>
                    <td className={`${td} text-center`}>{i + 1}</td>
                    <td className={td}>{r.nama_debitur}</td>
                    <td className={td}>{r.nomor_rekening_pinjaman || "-"}</td>
                    <td className={td}>{r.nomor_rekening_tabungan || "-"}</td>
                    <td className={`${td} text-right font-semibold`}>{angka(blokiranSekarang(r))}</td>
                    <td className={`${td} text-right`}>
                      {foto ? (
                        saldoAgf(r) === undefined ? "-" : angka(saldoAgf(r))
                      ) : (
                        <input
                          inputMode="numeric"
                          aria-label={`Saldo AGF ${r.nama_debitur}`}
                          value={isian[r.id]?.saldo !== undefined ? formatIsian(isian[r.id].saldo) : saldoAgf(r) === undefined ? "" : angka(saldoAgf(r))}
                          placeholder="Isi"
                          onChange={(e) => ubahIsian(r.id, "saldo", e.target.value)}
                          className={masukan}
                        />
                      )}
                    </td>
                    <td className={`${td} text-right`}>
                      {foto ? (
                        setor(r) ? angka(setor(r)) : "-"
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-1">
                            <input
                              id={`setor-${r.id}`}
                              inputMode="numeric"
                              aria-label={`Jumlah setor ${r.nama_debitur}`}
                              value={formatSetor(isian[r.id]?.setor)}
                              placeholder="0"
                              onChange={(e) => ubahIsian(r.id, "setor", e.target.value)}
                              className={`${masukan} !w-40`}
                            />
                            <button
                              type="button"
                              title="Tambah setoran lagi"
                              aria-label={`Tambah setoran ${r.nama_debitur}`}
                              disabled={!setor(r)}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                const el = document.getElementById(`setor-${r.id}`);
                                el?.focus();
                                tambahSetoran(r.id);
                                setTimeout(() => el?.setSelectionRange(el.value.length, el.value.length), 0);
                              }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-300 bg-amber-50 text-base font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                          {bagianSetor(isian[r.id]?.setor).length > 1 ? (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              {bagianSetor(isian[r.id]?.setor).length}x setor = {angka(setor(r))}
                            </span>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className={`${td} text-right font-semibold ${kekurangan(r) ? "text-red-700" : "text-emerald-700"}`}>
                      {kekurangan(r) === null ? "-" : kekurangan(r) ? angka(kekurangan(r)) : "Cukup"}
                    </td>
                    <td className={td}>{r.nama_mks || "-"}</td>
                    <td className={td}>
                      <span className={`font-semibold ${statusBayar(r).warna}`}>{statusBayar(r).teks}</span>
                    </td>
                    <td className={`${td} min-w-[10rem] max-w-[16rem] whitespace-normal`}>
                      {foto ? (
                        isian[r.id]?.catatan || ""
                      ) : (
                        <input
                          aria-label={`Catatan ${r.nama_debitur}`}
                          value={isian[r.id]?.catatan || ""}
                          placeholder="Tulis catatan"
                          onChange={(e) => setIsian((c) => ({ ...c, [r.id]: { ...c[r.id], catatan: e.target.value } }))}
                          className={`${masukan} !w-full !text-left`}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-2 border-t border-zinc-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="text-xs text-zinc-500">
            Saldo AGF dari RaportMU, bisa diganti bila nasabah sudah setor. Kekurangan = blokiran − saldo AGF − jumlah setor. Setor lebih dari sekali? Tekan + lalu isi nominal berikutnya, totalnya dihitung otomatis.
          </p>
          {galat ? (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {galat}
            </p>
          ) : null}
          <button
            type="button"
            onClick={kirimWa}
            disabled={kirim}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#174C40] text-sm font-semibold text-white transition hover:bg-[#123d33] active:scale-[0.98] disabled:opacity-60"
          >
            {kirim ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
            {kirim ? "Membuat gambar..." : `Kirim foto ${sgp === SEMUA ? "semua MKS" : sgp} ke WhatsApp`}
          </button>
        </div>
      </div>
    </div>
  );
}

function Detail({ row, admin, unitKode, onClose, onBerubah, navigasi }) {
  const [sibuk, setSibuk] = useState("");
  const [gagal, setGagal] = useState("");
  const [ubah, setUbah] = useState(false);
  const ditutup = sudahDitutup(row);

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
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl ${navigasi?.jumlah > 1 ? "" : "pb-[max(1rem,env(safe-area-inset-bottom))]"}`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden" />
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
                  ? row.sudah_bayar
                    ? "Blokiran sudah ditutup dan sudah bayar. Data ini terhapus otomatis pukul 00.00."
                    : "Blokiran sudah kembali ke nilai awal. Data baru terhapus otomatis setelah ditandai sudah bayar."
                  : "Blokiran masih berkurang sebesar nominal yang dibuka."}
              </p>
            </fieldset>
          ) : null}

          {admin ? (
            <fieldset disabled={Boolean(sibuk)}>
              <legend className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-zinc-800">
                Sudah bayar? {sibuk === "bayar" ? <Loader2 size={14} className="animate-spin text-zinc-500" /> : null}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  [false, "Belum bayar", "border-zinc-500 bg-zinc-100 text-zinc-900"],
                  [true, "Sudah bayar", "border-emerald-600 bg-emerald-50 text-emerald-900"],
                ].map(([nilai, teks, warna]) => (
                  <button
                    key={teks}
                    type="button"
                    aria-pressed={Boolean(row.sudah_bayar) === nilai}
                    onClick={() => Boolean(row.sudah_bayar) !== nilai && kirim("bayar", { action: "bayar", sudah_bayar: nilai })}
                    className={`h-12 rounded-lg border text-sm font-bold ${Boolean(row.sudah_bayar) === nilai ? warna : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50"}`}
                  >
                    {teks}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-500">Tidak mengubah status blokir. Data terhapus otomatis pukul 00.00 bila sudah ditutup dan sudah bayar.</p>
            </fieldset>
          ) : (
            <TandaBayar sudah={row.sudah_bayar} />
          )}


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
              ["Dibuka", waktu(row.status_dibuka_at)],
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
        {navigasi ? (
          <div className="sticky bottom-0 mt-4 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            <PindahData {...navigasi} nonaktif={Boolean(sibuk) || ubah} />
          </div>
        ) : null}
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
