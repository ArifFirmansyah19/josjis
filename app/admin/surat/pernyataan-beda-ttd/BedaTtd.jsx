"use client";

import { useEffect, useState } from "react";
import { Download, Eraser, FileText, Loader2, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { btnGhost, btnPrimary, useToast } from "../../pk/components/ui";
import { Kertas } from "../../preview-migrasi/Previews";
import {
  DATA_KOSONG,
  JENIS_KREDIT,
  TEKS_PEMBUKA,
  TEKS_PENUTUP,
  buatDocxBedaTtd,
  buatPdfBedaTtd,
  dataDariPk,
  namaFile,
  paragrafPk,
  paragrafTuntutan,
  tanggalPanjang,
} from "./bedaTtdDocs";
import { cariUnit, labelUnit, warnaUnit } from "@/lib/unit";

/* Surat Pernyataan Beda Tanda Tangan: data dari Database PK unit aktif, tidak disimpan. */

// label & warna lencana unit dari Master Data > Unit
const UNIT_GAYA = new Proxy(
  {},
  { get: (_, kode) => (cariUnit(kode) ? { label: labelUnit(kode), tone: warnaUnit(kode) } : undefined) },
);

function UnitBadge({ kode }) {
  const g = UNIT_GAYA[kode] || { label: kode || "-", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" };
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${g.tone}`}>{g.label}</span>;
}

const inputCls =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:h-10 sm:text-sm";

const pesan = (err, cadangan) => {
  const m = String(err?.message || "");
  if (/row-level security|permission denied|42501/i.test(m + String(err?.code || ""))) return "Akses ditolak.";
  return m || cadangan;
};

function Isian({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
    </label>
  );
}

function Rich({ segmen }) {
  return segmen.map((s, i) => (s.b ? <b key={i}>{s.t}</b> : <span key={i}>{s.t}</span>));
}

/* ---------------- pratinjau ---------------- */

function SuratPreview({ d, mode }) {
  return (
    <Kertas width={794} height={1123} mode={mode}>
      <div style={{ padding: "92px 113px 64px 91px", fontFamily: "Arial, Helvetica, sans-serif" }} className="text-[13.3px] leading-[1.55] text-black">
        <p className="text-center text-[17px] font-bold">SURAT PERNYATAAN</p>
        <p className="mt-7 text-[12.7px]">Saya yang bertandatangan di bawah ini:</p>
        <table className="mt-2 text-[12.7px]">
          <tbody>
            {[
              ["Nama Lengkap", d.nama],
              ["Tempat dan Tanggal Lahir", d.ttl],
              ["Nomor KTP", d.ktp],
              ["Alamat", d.alamat],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="w-[189px] py-[9px] align-top">{k}</td>
                <td className="py-[9px]">: {v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-justify">{TEKS_PEMBUKA}</p>
        <div className="mt-3 flex h-[163px] w-[356px] flex-col items-center border border-black py-1 text-center">
          <p>Menjadi</p>
          <p className="mt-2">Tanda Tangan Dalam Dokumen</p>
          <p className="mt-auto">(_________________)</p>
        </div>
        <p className="mt-10 text-justify leading-[1.9]">
          <Rich segmen={paragrafPk(d)} />
        </p>
        <p className="mt-1 text-justify leading-[1.9]">
          <Rich segmen={paragrafTuntutan()} />
        </p>
        <p className="mt-1 text-justify leading-[1.9]">{TEKS_PENUTUP}</p>
        <p className="mt-1">Kuamang Kuning, {tanggalPanjang(d.tanggal_pk) || "................"}</p>
        <p className="mt-1 text-[7px]">Materai 10.000</p>
        <p className="mt-20 font-bold">( {d.nama || "................"} )</p>
      </div>
    </Kertas>
  );
}

/* ---------------- pemilih PK ---------------- */

function PilihPk({ unit, mksId, terpilih, onPilih }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      let query = supabase
        .from("pk")
        .select(
          "id, nama_debitur, tempat_lahir, tanggal_lahir, nomor_ktp, alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, nomor_pk, tanggal_pk, jenis_pengajuan_kredit, status_pk",
        )
        .eq("unit_id", unit.id)
        .order("tanggal_pk", { ascending: false, nullsFirst: false })
        .limit(40);
      if (mksId) query = query.eq("mks_id", mksId);
      const s = q.trim().replace(/[,()%*\\]/g, " ");
      if (s) query = query.or(`nama_debitur.ilike.%${s}%,nomor_pk.ilike.%${s}%,nomor_ktp.ilike.%${s}%,rekening_kredit.ilike.%${s}%`);
      const { data, error: e } = await query;
      if (!alive) return;
      if (e) setError(pesan(e, "Database PK gagal dimuat."));
      else setRows(data || []);
      setLoading(false);
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [q, unit.id, mksId]);

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
      <p className="text-sm font-bold text-zinc-800">Pilih dari Database PK</p>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, nomor PK, KTP, rekening" className={`${inputCls} pl-9`} />
      </div>
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      <div className="max-h-64 space-y-1.5 overflow-y-auto lg:max-h-[20rem]">
        {loading && !rows.length ? (
          <p className="flex items-center gap-2 py-4 text-sm text-zinc-500">
            <Loader2 size={15} className="animate-spin" /> Memuat...
          </p>
        ) : !rows.length ? (
          <p className="py-4 text-center text-xs text-zinc-400">Tidak ada PK yang cocok di unit ini.</p>
        ) : (
          rows.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPilih(p)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                terpilih === p.id ? "border-emerald-400 bg-emerald-50" : "border-zinc-200 hover:border-emerald-300 hover:bg-emerald-50"
              }`}
            >
              <span className="block text-sm font-semibold text-zinc-900">{p.nama_debitur}</span>
              <span className="block break-all font-mono text-[11px] text-zinc-500">{p.nomor_pk || "Nomor PK belum ada"}</span>
              <span className="block text-[11px] text-zinc-500">
                {p.jenis_pengajuan_kredit || "-"} · Tgl PK {tanggalPanjang(p.tanggal_pk) || "-"}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/* ---------------- halaman ---------------- */

// Dipakai juga di Assesoir PK. mksId: diisi untuk akun MKS agar hanya debitur miliknya yang muncul.
export default function BedaTtd({ mksId = null }) {
  const { activeUnit } = useUnit();
  const kode = activeUnit?.value || "";
  const [toastNode, toast] = useToast();
  const [unit, setUnit] = useState(null);
  const [error, setError] = useState("");
  const [d, setD] = useState({ ...DATA_KOSONG });
  const [tab, setTab] = useState("isi");
  const [mode, setMode] = useState("pas");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: u, error: e } = await supabase.from("unit").select("id, kode_unit, nama_unit").eq("kode_unit", kode).maybeSingle();
      if (!alive) return;
      if (e || !u) {
        setError(e ? pesan(e, "Unit gagal dimuat.") : "Unit kerja tidak ditemukan.");
        return;
      }
      setError("");
      setUnit(u);
      setD({ ...DATA_KOSONG });
    })();
    return () => {
      alive = false;
    };
  }, [kode]);

  const set = (k) => (e) => setD((c) => ({ ...c, [k]: e.target.value }));

  function pilih(p) {
    const data = dataDariPk(p);
    setD(data);
    const kurang = [
      !data.ttl && "tempat/tanggal lahir",
      !data.ktp && "nomor KTP",
      !data.alamat && "alamat",
      !data.nomor_pk && "nomor PK",
      !data.tanggal_pk && "tanggal PK",
      !data.jenis && "jenis pinjaman",
    ].filter(Boolean);
    if (kurang.length) toast(`Data PK belum lengkap: ${kurang.join(", ")}. Lengkapi di isian.`);
  }

  async function unduh(jenis) {
    if (!String(d.nama).trim()) {
      toast("Pilih debitur atau isi nama dulu.", "error");
      return;
    }
    setBusy(jenis);
    try {
      const blob = jenis === "pdf" ? await buatPdfBedaTtd(d) : await buatDocxBedaTtd(d);
      const { saveAs } = await import("file-saver");
      saveAs(blob, namaFile(d, jenis === "pdf" ? "pdf" : "docx"));
    } catch (err) {
      toast(err?.message || "File gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  const tombolWord = (cls = "") => (
    <button type="button" onClick={() => unduh("word")} disabled={Boolean(busy) || !unit} className={`${btnGhost} ${cls}`}>
      {busy === "word" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
      Word
    </button>
  );
  const tombolPdf = (cls = "") => (
    <button type="button" onClick={() => unduh("pdf")} disabled={Boolean(busy) || !unit} className={`${btnPrimary} ${cls}`}>
      {busy === "pdf" ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
      Unduh PDF
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-28 sm:pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
            Surat Pernyataan Beda TTD
            {unit ? <UnitBadge kode={unit.kode_unit} /> : null}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">Isian tidak disimpan.</p>
        </div>
        <div className="hidden gap-2 sm:flex">
          <button type="button" onClick={() => setD({ ...DATA_KOSONG })} disabled={Boolean(busy)} className={btnGhost}>
            <Eraser size={15} />
            Kosongkan
          </button>
          {tombolWord()}
          {tombolPdf()}
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</div> : null}

      <div className="flex border-b border-zinc-200 lg:hidden">
        {[
          ["isi", "Isian"],
          ["pratinjau", "Pratinjau"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex-1 border-b-2 py-2.5 text-sm font-semibold ${tab === k ? "border-emerald-700 text-emerald-800" : "border-transparent text-zinc-500"}`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        <div className={`space-y-3 ${tab === "isi" ? "" : "hidden lg:block"}`}>
          {unit ? <PilihPk unit={unit} mksId={mksId} terpilih={d.pkId} onPilih={pilih} /> : null}
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-sm font-bold text-zinc-800">Isi surat</p>
            <Isian label="Nama lengkap">
              <input value={d.nama} onChange={(e) => setD((c) => ({ ...c, nama: e.target.value.toUpperCase() }))} className={inputCls} />
            </Isian>
            <Isian label="Tempat dan tanggal lahir">
              <input value={d.ttl} onChange={set("ttl")} placeholder="BANGUN HARJO, 13-03-1994" className={inputCls} />
            </Isian>
            <Isian label="Nomor KTP">
              <input value={d.ktp} onChange={set("ktp")} inputMode="numeric" className={inputCls} />
            </Isian>
            <Isian label="Alamat">
              <textarea value={d.alamat} onChange={set("alamat")} rows={2} className={`${inputCls} h-auto py-2`} />
            </Isian>
            <div className="grid gap-3 sm:grid-cols-3">
              <Isian label="Jenis pinjaman">
                <select value={d.jenis} onChange={set("jenis")} className={inputCls}>
                  <option value="">Pilih...</option>
                  {JENIS_KREDIT.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </Isian>
              <Isian label="Nomor PK">
                <input value={d.nomor_pk} onChange={set("nomor_pk")} className={inputCls} />
              </Isian>
              <Isian label="Tanggal PK">
                <input type="date" value={d.tanggal_pk || ""} onChange={set("tanggal_pk")} className={inputCls} />
              </Isian>
            </div>
            <p className="text-[11px] text-zinc-500">Tanggal PK juga dipakai untuk tanggal surat (Kuamang Kuning, …).</p>
          </div>
        </div>

        <div className={`min-w-0 space-y-3 ${tab === "pratinjau" ? "" : "hidden lg:block"}`}>
          <div className="flex justify-end">
            <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1 text-xs font-semibold">
              {[
                ["pas", "Sesuai layar"],
                ["asli", "Ukuran asli"],
              ].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setMode(k)} className={`rounded-md px-3 py-1.5 ${mode === k ? "bg-white shadow-sm" : "text-zinc-500"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-zinc-100 p-1.5 sm:p-4">
            <SuratPreview d={d} mode={mode} />
          </div>
        </div>
      </div>

      {/* tombol di bawah layar untuk HP */}
      <div className="fixed inset-x-0 bottom-0 z-[120] grid grid-cols-[auto_auto_1fr] gap-2 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden">
        <button type="button" onClick={() => setD({ ...DATA_KOSONG })} disabled={Boolean(busy)} aria-label="Kosongkan isian" className={`${btnGhost} !h-11 !px-3`}>
          <Eraser size={16} />
        </button>
        {tombolWord("!h-11 !px-3")}
        {tombolPdf("!h-11")}
      </div>

      {toastNode}
    </div>
  );
}
