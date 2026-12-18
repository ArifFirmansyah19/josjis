"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Database, Loader2, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { LapisKembali } from "@/lib/kembali";

/* Pilih data dari Database PK per unit, lalu diubah ke bentuk booking harian. */

export const PK_UNITS = [
  { value: "JKK1", label: "Kuamang Kuning 1" },
  { value: "JKK2", label: "Kuamang Kuning 2" },
];

// Nama panggilan MKS di Booking Harian
export const MKS_BY_UNIT = {
  JKK1: ["Sutrisno", "Efran", "Galih", "Deni"],
  JKK2: ["Andri", "Aris", "Fadil", "Syech"],
};

const titleCase = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

// "M ANDRI SAPUTRA" -> "Andri", "ANUGRAH BAGUS FRANATA" -> "Efran"; selain itu nama lengkap
export function namaPanggilanMks(unit, namaLengkap) {
  const kata = String(namaLengkap || "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1);
  const cocok = (MKS_BY_UNIT[unit] || []).find((s) => {
    const k = s.toLowerCase();
    return kata.some((w) => w.startsWith(k.slice(0, 3)) || (k.length > 4 && w.startsWith(k.slice(1, 4))));
  });
  return cocok || titleCase(namaLengkap);
}

function hariIni() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const rp = (v) => `Rp ${new Intl.NumberFormat("id-ID").format(Number(v) || 0)}`;

const tgl = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "-";
};

// baris PK -> data booking harian
export function pkKeBooking(pk, unit) {
  const limit = String(Math.round(Number(pk.limit_kredit) || 0));
  const produk = String(pk.jenis_pengajuan_kredit || "").toUpperCase();
  const penjamin = String(pk.penjamin || "").toUpperCase();
  const jiwa = String(pk.jiwa || "").toUpperCase();
  return {
    pkId: pk.id,
    unit,
    debtorName: titleCase(pk.nama_debitur),
    applicationNo: String(pk.nomor_aplikasi || "").trim().toUpperCase(),
    microUnit: PK_UNITS.find((u) => u.value === unit)?.label || "",
    limit,
    product: ["KUR", "KUM", "KPP", "KSM"].includes(produk) ? produk : "KUR",
    mksName: pk.mks_nama ? namaPanggilanMks(unit, pk.mks_nama) : "",
    insurance: produk === "KUR" ? (penjamin === "JAMKRINDO" ? "Jamkrindo" : penjamin === "ASKRINDO" ? "Askrindo" : "") : "",
    // pilihan di Booking Harian tertulis "AMFS"
    lifeInsurance: jiwa === "MAGI" ? "MAGI" : jiwa === "AFMS" || jiwa === "AMFS" ? "AMFS" : "",
    notarisName: Number(limit) > 100000000 ? pk.notaris_nama || "" : "",
  };
}

export default function PkPicker({ defaultUnit = "JKK1", title, actionLabel, existing = [], onClose, onPick }) {
  const [unit, setUnit] = useState(PK_UNITS.some((u) => u.value === defaultUnit) ? defaultUnit : "JKK1");
  const [tanggal, setTanggal] = useState(hariIni());
  const [semuaTanggal, setSemuaTanggal] = useState(false);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pilih, setPilih] = useState(() => new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: u, error: uErr } = await supabase.from("unit").select("id").eq("kode_unit", unit).maybeSingle();
      if (uErr) throw uErr;
      if (!u) throw new Error(`Unit ${unit} tidak ditemukan.`);

      let query = supabase
        .from("pk")
        .select("id, nama_debitur, nomor_aplikasi, limit_kredit, jenis_pengajuan_kredit, mks_id, notaris_id, tanggal_pk, tanggal_aplikasi, status_pk")
        .eq("unit_id", u.id)
        .neq("status_pk", "LUNAS")
        .order("tanggal_pk", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false })
        .limit(200);
      if (!semuaTanggal && tanggal) query = query.eq("tanggal_pk", tanggal);
      const { data: pk, error: pkErr } = await query;
      if (pkErr) throw pkErr;
      const list = pk || [];

      const ids = list.map((p) => p.id);
      const mksIds = [...new Set(list.map((p) => p.mks_id).filter(Boolean))];
      const notIds = [...new Set(list.map((p) => p.notaris_id).filter(Boolean))];
      const [asRes, mksRes, notRes] = await Promise.all([
        ids.length
          ? supabase.from("pk_asuransi").select("pk_id, jenis_asuransi, provider").in("pk_id", ids)
          : Promise.resolve({ data: [] }),
        mksIds.length
          ? supabase.from("mks").select("id, pegawai:pegawai_id(nama)").in("id", mksIds)
          : Promise.resolve({ data: [] }),
        notIds.length
          ? supabase.from("notaris").select("id, nama_notaris").in("id", notIds)
          : Promise.resolve({ data: [] }),
      ]);
      const asuransi = asRes.data || [];
      setRows(
        list.map((p) => {
          const mine = asuransi.filter((a) => a.pk_id === p.id);
          return {
            ...p,
            penjamin: mine.find((a) => a.jenis_asuransi === "PENJAMINAN")?.provider || "",
            jiwa: mine.find((a) => ["MAGI", "AFMS"].includes(a.jenis_asuransi))?.jenis_asuransi || "",
            mks_nama: (mksRes.data || []).find((m) => m.id === p.mks_id)?.pegawai?.nama || "",
            notaris_nama: (notRes.data || []).find((n) => n.id === p.notaris_id)?.nama_notaris || "",
          };
        }),
      );
      setPilih(new Set());
    } catch (err) {
      setError(err?.message || "Data PK gagal dimuat.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [unit, tanggal, semuaTanggal]);

  useEffect(() => {
    load();
  }, [load]);

  const sudahAda = useCallback(
    (p) =>
      existing.some(
        (b) =>
          (b.pkId && b.pkId === p.id) ||
          (p.nomor_aplikasi && String(b.applicationNo || "").toUpperCase() === String(p.nomor_aplikasi).trim().toUpperCase()),
      ),
    [existing],
  );

  const tampil = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) => [r.nama_debitur, r.nomor_aplikasi, r.mks_nama].some((v) => String(v || "").toLowerCase().includes(s)));
  }, [rows, q]);

  const bisaDipilih = tampil.filter((r) => !sudahAda(r));
  const semua = bisaDipilih.length > 0 && bisaDipilih.every((r) => pilih.has(r.id));

  function toggle(id) {
    setPilih((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function ambil() {
    const dipilih = rows.filter((r) => pilih.has(r.id)).map((r) => pkKeBooking(r, unit));
    if (!dipilih.length) return;
    onPick(dipilih);
  }

  const input = "h-10 rounded-xl border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100";

  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        style={{ maxHeight: "92dvh" }}
        className="flex w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-w-3xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900">
              <Database className="h-4 w-4" />
              {title}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500">Data diambil dari Database PK unit yang dipilih.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-zinc-100 px-4 py-3 sm:grid-cols-4 sm:px-5">
          <select value={unit} onChange={(e) => setUnit(e.target.value)} className={input} aria-label="Unit">
            {PK_UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
          <input type="date" value={tanggal} disabled={semuaTanggal} onChange={(e) => setTanggal(e.target.value)} className={`${input} disabled:bg-zinc-50 disabled:text-zinc-400`} aria-label="Tanggal PK" />
          <label className="col-span-2 flex items-center gap-2 text-sm text-zinc-600 sm:col-span-1">
            <input type="checkbox" checked={semuaTanggal} onChange={(e) => setSemuaTanggal(e.target.checked)} className="h-4 w-4" />
            Semua tanggal
          </label>
          <div className="relative col-span-2 sm:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari..." className={`${input} w-full pl-9`} />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat Database PK...
            </div>
          ) : error ? (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          ) : !tampil.length ? (
            <p className="rounded-xl border border-dashed border-zinc-200 px-3 py-8 text-center text-sm text-zinc-400">
              {semuaTanggal ? "Tidak ada PK di unit ini." : `Tidak ada PK bertanggal ${tgl(tanggal)}. Coba centang "Semua tanggal".`}
            </p>
          ) : (
            <div className="space-y-2">
              <label className="flex items-center gap-2 px-1 text-xs font-semibold text-zinc-500">
                <input
                  type="checkbox"
                  checked={semua}
                  onChange={() =>
                    setPilih((cur) => {
                      const n = new Set(cur);
                      bisaDipilih.forEach((r) => (semua ? n.delete(r.id) : n.add(r.id)));
                      return n;
                    })
                  }
                  className="h-4 w-4"
                />
                Pilih semua ({bisaDipilih.length})
              </label>
              {tampil.map((r) => {
                const ada = sudahAda(r);
                return (
                  <label
                    key={r.id}
                    className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 ${
                      ada ? "border-zinc-100 bg-zinc-50 opacity-60" : pilih.has(r.id) ? "border-emerald-300 bg-emerald-50" : "border-zinc-200"
                    }`}
                  >
                    <input type="checkbox" disabled={ada} checked={pilih.has(r.id)} onChange={() => toggle(r.id)} className="mt-1 h-4 w-4" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-zinc-900">
                        {titleCase(r.nama_debitur)}
                        {ada ? <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">Sudah ada</span> : null}
                        {!r.nomor_aplikasi ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">No. aplikasi kosong</span> : null}
                      </span>
                      <span className="mt-0.5 block break-all font-mono text-xs text-zinc-500">{r.nomor_aplikasi || "-"}</span>
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-zinc-600">
                        <span className="font-semibold">{rp(r.limit_kredit)}</span>
                        <span>{r.jenis_pengajuan_kredit || "-"}</span>
                        <span>Tgl PK {tgl(r.tanggal_pk)}</span>
                        {r.mks_nama ? <span>MKS {namaPanggilanMks(unit, r.mks_nama)}</span> : null}
                        {r.penjamin ? <span>{titleCase(r.penjamin)}</span> : null}
                        {r.jiwa ? <span>{r.jiwa}</span> : null}
                        {Number(r.limit_kredit) > 100000000 && r.notaris_nama ? <span>{r.notaris_nama}</span> : null}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-zinc-100 px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
          <button type="button" onClick={onClose} className="h-10 rounded-xl border border-zinc-200 px-4 text-sm">
            Batal
          </button>
          <button
            type="button"
            onClick={ambil}
            disabled={!pilih.size}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {actionLabel} ({pilih.size})
          </button>
        </div>
      </div>
    </div>
  );
}
