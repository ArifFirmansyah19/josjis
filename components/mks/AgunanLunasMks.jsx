"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Check, Copy, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

/*
 * Data Agunan Lunas untuk MKS (hanya baca).
 * Yang tampil dibatasi database (RLS): data atas nama MKS yang login
 * dan data yang belum memiliki nama MKS, di unit MKS tersebut.
 */

const PER_HAL = 10;
const KOLOM =
  "id, nomor_urut, bundel_agunan, nama_debitur, nik_debitur, nama_pasangan, nik_pasangan, nomor_pk, nomor_rekening_pinjaman, jaminan_utama, moral_obligasi, nama_mks, nomor_bast, jenis_pinjaman, limit_pinjaman, status_pinjaman, keterangan_warning";

const ada = (v) => String(v ?? "").trim() !== "";
const bersih = (s) => String(s || "").replace(/[,()%*\\]/g, " ").trim();

// limit diisi dalam juta (25 = Rp25.000.000); nilai yang sudah penuh (>= 100.000) dipakai apa adanya
const limitRupiah = (n) => {
  if (!ada(n)) return "";
  const x = Number(n);
  if (!Number.isFinite(x)) return "";
  return `Rp${(Math.abs(x) < 100000 ? Math.round(x * 1000000) : x).toLocaleString("id-ID")}`;
};

const FILTER = [
  ["SEMUA", "Semua"],
  ["SAYA", "Milik saya"],
  ["KOSONG", "Belum ada MKS"],
];

/* ---------------- kartu ---------------- */

function Kartu({ r, onBuka }) {
  return (
    <button
      type="button"
      onClick={() => onBuka(r)}
      className="flex w-full min-w-0 items-stretch gap-3 rounded-2xl bg-white p-2.5 text-left ring-1 ring-zinc-200/80 transition-colors hover:ring-[#174C40]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174C40]"
    >
      <span className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#174C40] text-white">
        <span className="text-[10px] font-medium text-white/70">Bundel</span>
        <span className="text-[22px] font-bold leading-tight tabular-nums">{ada(r.bundel_agunan) ? r.bundel_agunan : "–"}</span>
      </span>

      <span className="min-w-0 flex-1 py-0.5">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold text-[#1c2321]">{r.nama_debitur || "Tanpa nama"}</span>
          {ada(r.keterangan_warning) ? <AlertTriangle size={14} className="shrink-0 text-amber-500" aria-label="Ada catatan" /> : null}
        </span>
        <span className="mt-0.5 block truncate text-[13px] tabular-nums text-[#6b7370]">{r.nomor_rekening_pinjaman || "Rekening belum diisi"}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[#1c2321]/80">{r.jaminan_utama || "Jaminan belum diisi"}</span>
        {!ada(r.nama_mks) ? (
          <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Belum ada MKS
          </span>
        ) : null}
      </span>
    </button>
  );
}

function KartuKerangka() {
  return (
    <div className="flex gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-zinc-200/80">
      <div className="h-[68px] w-14 shrink-0 animate-pulse rounded-xl bg-zinc-100" />
      <div className="flex-1 space-y-2 py-1">
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-zinc-100" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100" />
        <div className="h-3 w-4/5 animate-pulse rounded bg-zinc-100" />
      </div>
    </div>
  );
}

/* ---------------- detail ---------------- */

function Salin({ teks }) {
  const [ok, setOk] = useState(false);
  if (!ada(teks)) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(String(teks));
          setOk(true);
          window.setTimeout(() => setOk(false), 1500);
        } catch {
          /* clipboard tidak tersedia */
        }
      }}
      className="ml-1 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[#174C40] hover:bg-[#174C40]/[0.07]"
      aria-label="Salin"
    >
      {ok ? <Check size={13} /> : <Copy size={13} />}
      {ok ? "Tersalin" : "Salin"}
    </button>
  );
}

function Isi({ label, nilai, salin = false }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="w-[38%] shrink-0 text-[13px] text-[#6b7370] sm:w-[34%]">{label}</dt>
      <dd className="flex min-w-0 flex-1 items-center justify-end text-right text-[14px] font-medium text-[#1c2321]">
        <span className="min-w-0 [overflow-wrap:anywhere]">{ada(nilai) ? nilai : "–"}</span>
        {salin ? <Salin teks={nilai} /> : null}
      </dd>
    </div>
  );
}

function Bagian({ judul, children }) {
  return (
    <section>
      <h3 className="px-1 pb-1 text-[13px] font-semibold text-[#174C40]">{judul}</h3>
      <dl className="divide-y divide-zinc-100 rounded-2xl bg-white px-4 ring-1 ring-zinc-200/80">{children}</dl>
    </section>
  );
}

function Detail({ r, onTutup }) {
  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onTutup();
    window.addEventListener("keydown", esc);
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = lama;
    };
  }, [onTutup]);

  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Detail ${r.nama_debitur || ""}`}>
      <LapisKembali tutup={onTutup} />
      <button type="button" aria-label="Tutup" onClick={onTutup} className="absolute inset-0 bg-zinc-950/40" />
      <div className="relative flex max-h-[90dvh] w-full min-w-0 max-w-lg flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-xl sm:rounded-3xl">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-300 sm:hidden" />

        <div className="flex items-start gap-3 px-5 pb-3 pt-3 sm:pt-5">
          <span className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#174C40] py-2 text-white">
            <span className="text-[10px] font-medium text-white/70">Bundel</span>
            <span className="text-[22px] font-bold leading-tight tabular-nums">{ada(r.bundel_agunan) ? r.bundel_agunan : "–"}</span>
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[17px] font-bold leading-snug text-[#1c2321] [overflow-wrap:anywhere]">{r.nama_debitur || "Tanpa nama"}</p>
            <p className="mt-0.5 text-[13px] text-[#6b7370]">{ada(r.nama_mks) ? `MKS ${r.nama_mks}` : "Belum ada MKS"}</p>
          </div>
          <button type="button" onClick={onTutup} aria-label="Tutup detail" className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200/60">
            <X size={20} />
          </button>
        </div>

        <div className="min-w-0 space-y-4 overflow-y-auto overflow-x-hidden px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {ada(r.keterangan_warning) ? (
            <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900 ring-1 ring-amber-200">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span className="whitespace-pre-line">{r.keterangan_warning}</span>
            </p>
          ) : null}

          <Bagian judul="Agunan">
            <Isi label="Jaminan utama" nilai={r.jaminan_utama} />
            {ada(r.moral_obligasi) ? <Isi label="Moral obligasi" nilai={r.moral_obligasi} /> : null}
            <Isi label="Nomor BAST" nilai={r.nomor_bast} />
          </Bagian>

          <Bagian judul="Pinjaman">
            <Isi label="Rekening pinjaman" nilai={r.nomor_rekening_pinjaman} salin />
            <Isi label="Nomor PK" nilai={r.nomor_pk} salin />
            <Isi label="Jenis" nilai={r.jenis_pinjaman} />
            <Isi label="Limit" nilai={limitRupiah(r.limit_pinjaman)} />
            <Isi label="Status" nilai="Lunas" />
          </Bagian>

          <Bagian judul="Debitur">
            <Isi label="NIK" nilai={r.nik_debitur} />
            <Isi label="Pasangan" nilai={r.nama_pasangan} />
            {ada(r.nama_pasangan) ? <Isi label="NIK pasangan" nilai={r.nik_pasangan} /> : null}
          </Bagian>
        </div>
      </div>
    </div>
  );
}

/* ---------------- halaman ---------------- */

export default function AgunanLunasMks({ namaMks }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("SEMUA");
  const [hal, setHal] = useState(1);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dipilih, setDipilih] = useState(null);
  const req = useRef(0);
  const atas = useRef(null);
  const tutup = useCallback(() => setDipilih(null), []);

  useEffect(() => {
    setHal(1);
  }, [q, filter]);

  useEffect(() => {
    const id = ++req.current;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("agunan_lunas_data")
        .select(KOLOM, { count: "exact" })
        // hanya pinjaman yang sudah lunas; yang masih aktif (OUTSTANDING) tidak ditampilkan
        .eq("status_pinjaman", "PAID_OFF")
        .order("bundel_agunan", { ascending: true, nullsFirst: false })
        .order("nomor_urut", { ascending: true, nullsFirst: false })
        .range((hal - 1) * PER_HAL, hal * PER_HAL - 1);
      const s = bersih(q);
      if (s) {
        const bundel = /^\d+$/.test(s) ? `,bundel_agunan.eq.${s}` : "";
        query = query.or(
          `nama_debitur.ilike.%${s}%,nomor_pk.ilike.%${s}%,nomor_rekening_pinjaman.ilike.%${s}%,jaminan_utama.ilike.%${s}%,nomor_bast.ilike.%${s}%${bundel}`,
        );
      }
      if (filter === "KOSONG") query = query.or("nama_mks.is.null,nama_mks.eq.");
      if (filter === "SAYA") query = query.not("nama_mks", "is", null).neq("nama_mks", "");
      const { data, error: e, count } = await query;
      if (id !== req.current) return;
      if (e) setError("Data belum bisa dimuat. Periksa koneksi lalu muat ulang halaman.");
      else {
        setRows(data || []);
        setTotal(count || 0);
      }
      setLoading(false);
    }, 250);
    return () => window.clearTimeout(t);
  }, [q, filter, hal]);

  const halMaks = Math.max(1, Math.ceil(total / PER_HAL));
  const dari = total ? (hal - 1) * PER_HAL + 1 : 0;
  const sampai = Math.min(hal * PER_HAL, total);
  const keHal = (n) => {
    setHal(n);
    atas.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div ref={atas} className="mx-auto w-full min-w-0 max-w-4xl overflow-x-clip px-3 pb-10 pt-4 sm:px-6">
      <Link href="/mks/dashboard" className="inline-flex items-center gap-1.5 rounded-lg py-1.5 pr-2 text-[13px] font-medium text-[#6b7370] hover:text-[#1c2321]">
        <ArrowLeft size={16} />
        Kembali ke dashboard
      </Link>

      <h1 className="mt-2 text-xl font-bold tracking-tight text-[#1c2321]">Data agunan lunas</h1>
      <p className="mt-0.5 text-[13px] text-[#6b7370]">Milik {namaMks} dan data yang belum ada MKS-nya.</p>

      {/* pencarian & filter, menempel di atas saat digulir */}
      <div className="sticky top-16 z-20 -mx-3 mt-4 space-y-2 bg-slate-50/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, rekening, SHM, atau nomor bundel"
            className="h-12 w-full rounded-2xl bg-white pl-10 pr-11 text-[15px] text-[#1c2321] outline-none ring-1 ring-zinc-200 placeholder:text-zinc-400 focus:ring-2 focus:ring-[#174C40]"
          />
          {q ? (
            <button type="button" onClick={() => setQ("")} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100">
              <X size={16} />
            </button>
          ) : null}
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {FILTER.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              aria-pressed={filter === k}
              className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-medium transition-colors ${
                filter === k ? "bg-[#174C40] text-white" : "bg-white text-[#1c2321]/75 ring-1 ring-zinc-200 hover:ring-zinc-300"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2">
        {error ? (
          <p className="rounded-2xl bg-red-50 px-4 py-3 text-[13px] text-red-700 ring-1 ring-red-200">{error}</p>
        ) : loading && !rows.length ? (
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <KartuKerangka key={i} />
            ))}
          </div>
        ) : !rows.length ? (
          <div className="rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-zinc-200/80">
            <p className="text-[15px] font-semibold text-[#1c2321]">{q || filter !== "SEMUA" ? "Tidak ada yang cocok" : "Belum ada data agunan lunas"}</p>
            {q || filter !== "SEMUA" ? (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setFilter("SEMUA");
                }}
                className="mt-3 h-10 rounded-full bg-[#174C40] px-5 text-[13px] font-semibold text-white"
              >
                Tampilkan semua data
              </button>
            ) : null}
          </div>
        ) : (
          <div className={`grid grid-cols-1 gap-2.5 lg:grid-cols-2 [&>*]:min-w-0 ${loading ? "opacity-60" : ""}`}>
            {rows.map((r) => (
              <Kartu key={r.id} r={r} onBuka={setDipilih} />
            ))}
          </div>
        )}
      </div>

      {total > 0 ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="text-[13px] text-[#6b7370]">
            {dari}–{sampai} dari {total.toLocaleString("id-ID")}
          </p>
          {halMaks > 1 ? (
            <div className="flex flex-1 justify-end gap-2 sm:flex-none">
              <button
                type="button"
                onClick={() => keHal(hal - 1)}
                disabled={hal <= 1}
                className="h-10 min-w-0 flex-1 rounded-full bg-white px-4 text-[13px] font-medium text-[#1c2321] ring-1 ring-zinc-200 disabled:opacity-40 sm:flex-none"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => keHal(hal + 1)}
                disabled={hal >= halMaks}
                className="h-10 min-w-0 flex-1 rounded-full bg-[#174C40] px-4 text-[13px] font-medium text-white disabled:opacity-40 sm:flex-none"
              >
                Berikutnya
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {dipilih ? <Detail r={dipilih} onTutup={tutup} /> : null}
    </div>
  );
}
