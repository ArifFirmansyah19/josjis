"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  Globe,
  Laptop,
  Loader2,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  X,
} from "lucide-react";

import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

const HALAMAN = 60;
const HARI = 24 * 60 * 60 * 1000;

const PERAN = [
  { id: "", label: "Semua" },
  { id: "ADMIN", label: "Admin" },
  { id: "MKS", label: "MKS" },
  { id: "PENGAWAS", label: "Pengawas" },
  { id: "SISTEM", label: "Sistem" },
  { id: "KEAMANAN", label: "Keamanan" },
];

const MODUL = ["Keamanan", "Akun", "Pengguna", "Backup & Export", "Pindah Cabang", "Data PK", "Agunan", "Agunan Lunas", "Order Agunan", "Blokiran", "RaportMU", "Migrasi & Notaris", "Surat", "Master Data", "Operasional", "Lainnya"];

const WARNA_AKSI = {
  TAMBAH: "bg-emerald-50 text-emerald-800",
  IMPOR: "bg-emerald-50 text-emerald-800",
  UBAH: "bg-sky-50 text-sky-800",
  HAPUS: "bg-red-50 text-red-700",
  LOGIN: "bg-zinc-100 text-zinc-700",
  LOGOUT: "bg-zinc-100 text-zinc-700",
};
const WARNA_PERAN = {
  ADMIN: "bg-zinc-900 text-white",
  SUPERADMIN: "bg-zinc-900 text-white",
  MKS: "bg-teal-100 text-teal-800",
  PENGAWAS: "bg-indigo-100 text-indigo-800",
  SISTEM: "bg-zinc-100 text-zinc-500",
};
const IKON_PERANGKAT = { MOBILE: Smartphone, TABLET: Tablet, LAPTOP: Laptop, DESKTOP: Laptop };

const jam = (v) => new Date(v).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
const tanggalPanjang = (v) =>
  new Date(v).toLocaleString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

function judulHari(v) {
  const d = new Date(v);
  const awal = new Date();
  awal.setHours(0, 0, 0, 0);
  const selisih = Math.floor((awal.getTime() - new Date(d).setHours(0, 0, 0, 0)) / HARI);
  if (selisih <= 0) return "Hari ini";
  if (selisih === 1) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
}

function inisial(nama) {
  return String(nama || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

const labelKolom = (k) => k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
function nilaiTampil(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Ya" : "Tidak";
  if (typeof v === "object") {
    const s = JSON.stringify(v);
    return s.length > 160 ? `${s.slice(0, 160)}…` : s;
  }
  const s = String(v);
  return s.length > 200 ? `${s.slice(0, 200)}…` : s;
}

export default function AuditLogPage() {
  const { activeUnit } = useUnit();

  const [logs, setLogs] = useState([]);
  const [unitId, setUnitId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [habis, setHabis] = useState(false);
  const [error, setError] = useState("");

  const [cari, setCari] = useState("");
  const [cariAktif, setCariAktif] = useState("");
  const [peran, setPeran] = useState("");
  const [modul, setModul] = useState("");
  const [hanyaGagal, setHanyaGagal] = useState(false);
  const [semuaUnit, setSemuaUnit] = useState(true); // Admin melihat semua unit, bisa dipersempit ke unit aktif
  const [arsip, setArsip] = useState(false);
  const [filterBuka, setFilterBuka] = useState(false);
  const [dilihat, setDilihat] = useState(null);
  const permintaan = useRef(0);

  // kata kunci diterapkan setelah berhenti mengetik
  useEffect(() => {
    const t = window.setTimeout(() => setCariAktif(cari.trim()), 350);
    return () => window.clearTimeout(t);
  }, [cari]);

  useEffect(() => {
    let batal = false;
    if (!activeUnit?.value) return undefined;
    supabase
      .from("unit")
      .select("id")
      .or(`kode_unit.eq.${activeUnit.value},kode_legacy.eq.${activeUnit.value}`)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!batal) setUnitId(data?.id || activeUnit.id || null);
      });
    return () => {
      batal = true;
    };
  }, [activeUnit?.value, activeUnit?.id]);

  const muat = useCallback(
    async (lanjut = false, dariAwal = 0) => {
      if (!semuaUnit && !unitId) return;
      const nomor = ++permintaan.current;
      lanjut ? setLoadingMore(true) : setLoading(true);
      setError("");

      const kini = Date.now();
      const batasBaru = new Date(kini - 30 * HARI).toISOString();
      const batasLama = new Date(kini - 92 * HARI).toISOString();

      let q = supabase
        .from("audit_log")
        .select(
          "id, aksi, modul, deskripsi, status, created_at, nama_pengguna, peran, tabel, jumlah, ip_address, user_agent, data_sebelum, data_sesudah, unit_id, perangkat:perangkat_id(nama_perangkat, platform, browser, jenis_perangkat)",
        )
        .order("created_at", { ascending: false })
        .range(dariAwal, dariAwal + HALAMAN - 1);

      q = arsip ? q.lt("created_at", batasBaru).gte("created_at", batasLama) : q.gte("created_at", batasBaru);
      if (!semuaUnit) q = q.eq("unit_id", unitId);
      if (peran === "ADMIN") q = q.in("peran", ["ADMIN", "SUPERADMIN"]);
      else if (peran === "KEAMANAN") q = q.or("modul.eq.Keamanan,status.eq.DITOLAK");
      else if (peran) q = q.eq("peran", peran);
      if (modul) q = q.eq("modul", modul);
      if (hanyaGagal) q = q.eq("status", "GAGAL");
      if (cariAktif) {
        const k = cariAktif.replace(/[%,()]/g, " ");
        q = q.or(`deskripsi.ilike.%${k}%,nama_pengguna.ilike.%${k}%,aksi.ilike.%${k}%`);
      }

      const { data, error: err } = await q;
      if (nomor !== permintaan.current) return;
      if (err) {
        setError(err.message || "Audit log gagal dimuat.");
        if (!lanjut) setLogs([]);
      } else {
        setLogs((lama) => (lanjut ? [...lama, ...(data || [])] : data || []));
        setHabis((data || []).length < HALAMAN);
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [unitId, semuaUnit, arsip, peran, modul, hanyaGagal, cariAktif],
  );

  useEffect(() => {
    muat(false, 0);
  }, [muat]);

  const kelompok = useMemo(() => {
    const peta = new Map();
    logs.forEach((l) => {
      const k = judulHari(l.created_at);
      if (!peta.has(k)) peta.set(k, []);
      peta.get(k).push(l);
    });
    return [...peta.entries()];
  }, [logs]);

  const ringkas = useMemo(
    () => ({
      orang: new Set(logs.map((l) => l.nama_pengguna).filter(Boolean)).size,
      gagal: logs.filter((l) => l.status === "GAGAL").length,
    }),
    [logs],
  );

  const jumlahFilter = [modul, hanyaGagal, !semuaUnit].filter(Boolean).length;
  const pilihKelas =
    "w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-base outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm";

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl space-y-3 pb-24 md:pb-6">
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-zinc-900 sm:text-2xl">Audit Log</h1>
          <p className="text-sm text-zinc-500">
            {semuaUnit ? "Semua unit" : activeUnit?.label || "Unit aktif"} · {arsip ? "arsip 1–3 bulan lalu" : "30 hari terakhir"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => muat(false, 0)}
          disabled={loading}
          aria-label="Muat ulang"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-600 shadow-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
        </button>
      </header>

      <div className="flex rounded-xl border border-zinc-200 bg-white p-1 shadow-sm" role="tablist" aria-label="Periode">
        {[
          [false, "30 hari terakhir"],
          [true, "Arsip 1–3 bulan"],
        ].map(([nilai, label]) => (
          <button
            key={label}
            type="button"
            role="tab"
            aria-selected={arsip === nilai}
            onClick={() => setArsip(nilai)}
            className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold ${
              arsip === nilai ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            {nilai ? <Archive size={15} /> : null}
            {label}
          </button>
        ))}
      </div>

      <div className="sticky top-0 z-20 -mx-1 space-y-2 bg-[#eef3f0]/90 px-1 py-2 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari nama, debitur, atau aktivitas"
              aria-label="Cari aktivitas"
              className="w-full rounded-xl border border-zinc-200 bg-white py-3 pl-10 pr-4 text-base shadow-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 sm:text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setFilterBuka((v) => !v)}
            aria-expanded={filterBuka}
            className={`relative inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold shadow-sm ${
              filterBuka || jumlahFilter ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-700"
            }`}
          >
            Filter
            {jumlahFilter ? <span className="rounded-full bg-white px-1.5 text-xs text-zinc-900">{jumlahFilter}</span> : <ChevronDown size={15} />}
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-0.5" role="tablist" aria-label="Saring peran">
          {PERAN.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={peran === p.id}
              onClick={() => setPeran(p.id)}
              className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold ${
                peran === p.id ? "border-teal-700 bg-teal-700 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {filterBuka ? (
          <div className="grid gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm sm:grid-cols-3">
            <select value={modul} onChange={(e) => setModul(e.target.value)} aria-label="Modul" className={pilihKelas}>
              <option value="">Semua modul</option>
              {MODUL.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-200 px-3 text-sm">
              <input type="checkbox" checked={hanyaGagal} onChange={(e) => setHanyaGagal(e.target.checked)} className="h-5 w-5 accent-red-600" />
              Hanya yang gagal
            </label>
            <label className="flex min-h-11 items-center gap-2 rounded-xl border border-zinc-200 px-3 text-sm">
              <input type="checkbox" checked={!semuaUnit} onChange={(e) => setSemuaUnit(!e.target.checked)} className="h-5 w-5 accent-teal-700" />
              Hanya unit aktif ({activeUnit?.label || "-"})
            </label>
          </div>
        ) : null}
      </div>

      {!loading && logs.length ? (
        <p className="px-1 text-xs text-zinc-500">
          {logs.length.toLocaleString("id-ID")}
          {habis ? "" : "+"} aktivitas · {ringkas.orang} orang
          {ringkas.gagal ? <span className="font-semibold text-red-700"> · {ringkas.gagal} gagal</span> : null}
        </p>
      ) : null}

      {error ? (
        <p className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertTriangle size={17} className="mt-0.5 shrink-0" /> {error}
        </p>
      ) : null}

      {loading ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
          <Loader2 size={17} className="animate-spin" /> Memuat aktivitas...
        </p>
      ) : !logs.length ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-4 py-12 text-center">
          <p className="font-semibold text-zinc-800">Belum ada aktivitas</p>
          <p className="mt-1 text-sm text-zinc-500">
            {cariAktif || peran || jumlahFilter ? "Coba ubah pencarian atau filter." : "Aktivitas tercatat otomatis saat ada yang login atau mengubah data."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {kelompok.map(([hari, isi]) => (
            <section key={hari}>
              <h2 className="mb-1.5 px-1 text-xs font-bold text-zinc-500">{hari}</h2>
              <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                {isi.map((l) => {
                  const p = String(l.peran || (l.nama_pengguna ? "" : "SISTEM")).toUpperCase();
                  const kataAksi = String(l.aksi || "").split(" ")[0];
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => setDilihat(l)} className="flex w-full items-start gap-3 px-3 py-3 text-left hover:bg-zinc-50 active:bg-zinc-100">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${WARNA_PERAN[p] || "bg-zinc-100 text-zinc-600"}`} aria-hidden>
                          {p === "SISTEM" ? <Globe size={15} /> : inisial(l.nama_pengguna)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2">
                            <span className="truncate text-sm font-semibold text-zinc-900">{l.nama_pengguna || "Tidak diketahui"}</span>
                            <span className="shrink-0 text-[11px] font-semibold text-zinc-400">{p === "SUPERADMIN" ? "ADMIN" : p}</span>
                            <span className="ml-auto shrink-0 text-xs tabular-nums text-zinc-400">{jam(l.created_at)}</span>
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-sm text-zinc-700">{l.deskripsi || l.aksi}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                                l.status === "GAGAL" || l.status === "DITOLAK" ? "bg-red-600 text-white" : WARNA_AKSI[kataAksi] || "bg-amber-50 text-amber-800"
                              }`}
                            >
                              {l.status === "GAGAL" && !/GAGAL/.test(l.aksi) ? `${l.aksi} GAGAL` : l.aksi}
                            </span>
                            {l.modul ? <span className="text-[11px] text-zinc-500">{l.modul}</span> : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {!habis ? (
            <button
              type="button"
              onClick={() => muat(true, logs.length)}
              disabled={loadingMore}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 shadow-sm hover:bg-zinc-50 disabled:opacity-60"
            >
              {loadingMore ? <Loader2 size={16} className="animate-spin" /> : null}
              Muat lebih banyak
            </button>
          ) : null}
        </div>
      )}

      <p className="px-1 pt-2 text-xs leading-5 text-zinc-500">
        Riwayat 30 hari terakhir tampil di atas. Riwayat yang lebih lama masih tersimpan sampai 3 bulan di Arsip, lalu terhapus otomatis.
      </p>

      {dilihat ? <DetailLog log={dilihat} onClose={() => setDilihat(null)} /> : null}
    </main>
  );
}

function DetailLog({ log, onClose }) {
  const objek = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const sebelum = objek(log.data_sebelum);
  const sesudah = objek(log.data_sesudah);
  const kunci = [...new Set([...Object.keys(sebelum), ...Object.keys(sesudah)])].filter((k) => !["id", "created_at", "updated_at"].includes(k) || log.aksi !== "UBAH");
  const dev = log.perangkat;
  const IkonDev = IKON_PERANGKAT[dev?.jenis_perangkat] || Laptop;
  const p = String(log.peran || (log.nama_pengguna ? "" : "SISTEM")).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-zinc-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-start gap-3 border-b border-zinc-100 py-3 pl-5 pr-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-zinc-900">{log.deskripsi || log.aksi}</p>
            <p className="text-xs text-zinc-500">{tanggalPanjang(log.created_at)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100">
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <Info label="Oleh" nilai={`${log.nama_pengguna || "Tidak diketahui"}${p ? ` (${p === "SUPERADMIN" ? "ADMIN" : p})` : ""}`} penuh />
            <Info label="Aktivitas" nilai={log.status === "GAGAL" ? `${log.aksi} (gagal)` : log.aksi} />
            <Info label="Modul" nilai={log.modul || "-"} />
            {log.jumlah > 1 ? <Info label="Jumlah baris" nilai={Number(log.jumlah).toLocaleString("id-ID")} /> : null}
            {log.ip_address ? <Info label="IP" nilai={String(log.ip_address)} /> : null}
          </dl>

          {dev ? (
            <div className="flex items-center gap-3 rounded-xl bg-zinc-50 p-3">
              <IkonDev size={18} className="shrink-0 text-zinc-500" />
              <span className="min-w-0 text-sm">
                <span className="block truncate font-semibold text-zinc-900">{dev.nama_perangkat || "Perangkat"}</span>
                <span className="block truncate text-xs text-zinc-500">{[dev.platform, dev.browser].filter(Boolean).join(" · ")}</span>
              </span>
            </div>
          ) : log.user_agent ? (
            <p className="break-words rounded-xl bg-zinc-50 p-3 text-xs text-zinc-500">{log.user_agent}</p>
          ) : null}

          {kunci.length ? (
            <section>
              <h3 className="mb-2 text-sm font-bold text-zinc-900">{log.aksi === "UBAH" ? "Yang diubah" : "Data"}</h3>
              <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {kunci.map((k) => (
                  <li key={k} className="px-3 py-2">
                    <p className="text-xs font-semibold text-zinc-500">{labelKolom(k)}</p>
                    {log.aksi === "UBAH" ? (
                      <p className="mt-0.5 break-words text-sm">
                        <span className="text-zinc-400 line-through">{nilaiTampil(sebelum[k])}</span>
                        <span className="mx-1.5 text-zinc-400">→</span>
                        <span className="font-medium text-zinc-900">{nilaiTampil(sesudah[k])}</span>
                      </p>
                    ) : (
                      <p className="mt-0.5 break-words text-sm text-zinc-800">{nilaiTampil(k in sesudah ? sesudah[k] : sebelum[k])}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : log.jumlah > 1 ? (
            <p className="rounded-xl bg-zinc-50 p-3 text-sm text-zinc-600">Perubahan banyak baris sekaligus (misalnya unggah atau impor), rincian per baris tidak disimpan.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Info({ label, nilai, penuh = false }) {
  return (
    <div className={`min-w-0 rounded-xl bg-zinc-50 px-3 py-2 ${penuh ? "col-span-2" : ""}`}>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-0.5 break-words font-semibold text-zinc-900">{nilai}</dd>
    </div>
  );
}
