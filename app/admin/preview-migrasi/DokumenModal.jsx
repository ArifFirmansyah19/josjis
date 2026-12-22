"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileArchive, Loader2 } from "lucide-react";
import { Dialog, btnGhost, btnPrimary } from "../pk/components/ui";
import {
  buatBastDocx,
  buatCoverPdf,
  buatDatabase,
  buatLampiranPdf,
  buatPembantu,
  buatZip,
  buildModel,
  namaFile,
  simpanBlob,
} from "./migrasiDocs";
import { BastPreview, CoverPreview, LampiranPreview } from "./Previews";

const CO_KEY = "preview-migrasi-co";

function bacaCo() {
  try {
    const raw = window.localStorage.getItem(CO_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function simpanCo(co) {
  try {
    window.localStorage.setItem(CO_KEY, JSON.stringify(co));
  } catch {
    /* abaikan */
  }
}

const inputCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

function Isian({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-zinc-400">{hint}</span> : null}
    </label>
  );
}

export default function DokumenModal({ rows, unit, pengawas, mbcm, onClose, toast }) {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [opts, setOpts] = useState(() => {
    const co = typeof window !== "undefined" ? bacaCo() : null;
    return {
      nomorUrut: "",
      nomorManual: false,
      nomorManualText: "",
      tanggal: iso,
      p1Nama: pengawas?.nama || "",
      p1Nip: pengawas?.nip || "",
      p1Jabatan: pengawas?.jabatan || "",
      p2Nama: mbcm?.nama || "",
      p2Nip: mbcm?.nip || "",
      p2Jabatan: mbcm?.jabatan || "MBCM",
      coNama: co?.nama || "Adid Ganda Permana",
      coJabatan: co?.jabatan || "CO Manager",
    };
  });
  const [tab, setTab] = useState("cover");
  const [panel, setPanel] = useState("isian");
  const [mode, setMode] = useState("pas");
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState("");
  const [denganPembantu, setDenganPembantu] = useState(true);

  const set = (k) => (e) => setOpts((o) => ({ ...o, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const tahun = String(opts.tanggal || "").slice(0, 4) || String(today.getFullYear());
  const model = useMemo(() => buildModel(rows, { ...opts, tahun }, unit), [rows, opts, tahun, unit]);
  const nama = namaFile(model);
  const coverIdx = Math.min(idx, Math.max(0, model.items.length - 1));

  const kurang = [];
  if (!opts.nomorManual && !String(opts.nomorUrut).trim()) kurang.push("nomor BAST");
  if (opts.nomorManual && !String(opts.nomorManualText).trim()) kurang.push("nomor surat manual");
  if (!opts.tanggal) kurang.push("tanggal");
  if (!opts.p1Nama.trim()) kurang.push("nama Pihak I");
  if (!opts.p2Nama.trim()) kurang.push("nama Pihak II");

  const pembuat = {
    lampiran: () => buatLampiranPdf(model),
    database: () => buatDatabase(model),
    cover: () => buatCoverPdf(model),
    bast: () => buatBastDocx(model),
    pembantu: () => buatPembantu(rows, model),
  };

  async function unduh(jenis) {
    setBusy(jenis);
    try {
      simpanCo({ nama: opts.coNama, jabatan: opts.coJabatan });
      await simpanBlob(await pembuat[jenis](), nama[jenis]);
    } catch (err) {
      toast(err?.message || "File gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  async function unduhSemua() {
    setBusy("zip");
    try {
      simpanCo({ nama: opts.coNama, jabatan: opts.coJabatan });
      const daftar = ["lampiran", "database", "cover", "bast", ...(denganPembantu ? ["pembantu"] : [])];
      const files = [];
      for (const j of daftar) files.push({ nama: nama[j], blob: await pembuat[j]() });
      await simpanBlob(await buatZip(files), nama.zip);
      toast(`${files.length} file diunduh dalam satu ZIP.`);
    } catch (err) {
      toast(err?.message || "ZIP gagal dibuat.", "error");
    } finally {
      setBusy("");
    }
  }

  const tombolUnduh = (jenis, label) => (
    <button
      key={jenis}
      type="button"
      onClick={() => unduh(jenis)}
      disabled={Boolean(busy) || (jenis !== "pembantu" && kurang.length > 0)}
      className={`${btnGhost} !h-9 justify-start !px-3 !text-xs`}
    >
      {busy === jenis ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
      {label}
    </button>
  );

  return (
    <Dialog
      title="Buat dokumen migrasi"
      subtitle={`${model.unitLabel} · ${rows.length} debitur diceklis`}
      onClose={onClose}
      busy={Boolean(busy)}
      width="sm:max-w-6xl"
    >
      <div className="sticky -top-4 z-10 -mx-4 mb-3 flex border-b border-zinc-200 bg-white px-4 pt-1 lg:hidden">
        {[
          ["isian", "Isian & unduh"],
          ["pratinjau", "Pratinjau"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setPanel(k)}
            className={`flex-1 border-b-2 py-2.5 text-sm font-semibold ${panel === k ? "border-emerald-700 text-emerald-800" : "border-transparent text-zinc-500"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        {/* ---------- isian ---------- */}
        <div className={`space-y-4 ${panel === "isian" ? "" : "hidden lg:block"}`}>
          <section className="space-y-3 rounded-xl border border-zinc-200 p-3">
            <h4 className="text-sm font-bold text-zinc-800">Nomor dan tanggal</h4>
            {!opts.nomorManual ? (
              <Isian label="Nomor BAST" hint={`Hasil: ${model.nomor.tampil}`}>
                <input value={opts.nomorUrut} onChange={set("nomorUrut")} placeholder="mis. 0439" inputMode="numeric" className={inputCls} />
              </Isian>
            ) : (
              <Isian label="Nomor surat lengkap" hint="Dipakai sama di Lampiran BAST dan BAST Word.">
                <input value={opts.nomorManualText} onChange={set("nomorManualText")} placeholder="NRF.R02.JBI.JKK/0439/2026" className={inputCls} />
              </Isian>
            )}
            <label className="flex items-center gap-2 text-xs text-zinc-600">
              <input type="checkbox" checked={opts.nomorManual} onChange={set("nomorManual")} className="h-4 w-4 accent-emerald-700" />
              Ketik nomor surat manual
            </label>
            <Isian label="Tanggal BAST" hint={model.hariTanggal}>
              <input type="date" value={opts.tanggal} onChange={set("tanggal")} className={inputCls} />
            </Isian>
          </section>

          <section className="space-y-3 rounded-xl border border-zinc-200 p-3">
            <h4 className="text-sm font-bold text-zinc-800">Pihak I (yang menyerahkan)</h4>
            <Isian label="Nama"><input value={opts.p1Nama} onChange={set("p1Nama")} className={inputCls} /></Isian>
            <Isian label="NIP"><input value={opts.p1Nip} onChange={set("p1Nip")} className={inputCls} /></Isian>
            <Isian label="Jabatan"><input value={opts.p1Jabatan} onChange={set("p1Jabatan")} className={inputCls} /></Isian>
          </section>

          <section className="space-y-3 rounded-xl border border-zinc-200 p-3">
            <h4 className="text-sm font-bold text-zinc-800">Pihak II (yang menerima)</h4>
            <Isian label="Nama"><input value={opts.p2Nama} onChange={set("p2Nama")} className={inputCls} /></Isian>
            <Isian label="Jabatan" hint="Lampiran BAST memakai bagian depannya saja, mis. MBCM.">
              <input value={opts.p2Jabatan} onChange={set("p2Jabatan")} className={inputCls} />
            </Isian>
          </section>

          <section className="space-y-3 rounded-xl border border-zinc-200 p-3">
            <h4 className="text-sm font-bold text-zinc-800">Credit Operation (Cover)</h4>
            <Isian label="Nama"><input value={opts.coNama} onChange={set("coNama")} className={inputCls} /></Isian>
            <Isian label="Jabatan"><input value={opts.coJabatan} onChange={set("coJabatan")} className={inputCls} /></Isian>
          </section>

          <section className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <h4 className="text-sm font-bold text-zinc-800">Unduh</h4>
            {kurang.length ? (
              <p className="text-xs text-amber-700">Lengkapi dulu: {kurang.join(", ")}.</p>
            ) : null}
            <div className="grid gap-2">
              {tombolUnduh("lampiran", "Lampiran BAST (PDF)")}
              {tombolUnduh("database", "Database Migrasi (Excel)")}
              {tombolUnduh("cover", "Cover semua debitur (PDF)")}
              {tombolUnduh("bast", "BAST ke CO Bungo (Word)")}
              {tombolUnduh("pembantu", "Data pembantu (Excel)")}
            </div>
            <label className="flex items-center gap-2 pt-1 text-xs text-zinc-600">
              <input type="checkbox" checked={denganPembantu} onChange={(e) => setDenganPembantu(e.target.checked)} className="h-4 w-4 accent-emerald-700" />
              Sertakan data pembantu di ZIP
            </label>
            <button type="button" onClick={unduhSemua} disabled={Boolean(busy) || kurang.length > 0} className={`${btnPrimary} w-full`}>
              {busy === "zip" ? <Loader2 size={15} className="animate-spin" /> : <FileArchive size={15} />}
              Unduh semua (ZIP)
            </button>
          </section>
        </div>

        {/* ---------- pratinjau ---------- */}
        <div className={`min-w-0 space-y-3 ${panel === "pratinjau" ? "" : "hidden lg:block"}`}>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="grid grid-cols-3 rounded-lg bg-zinc-100 p-1 text-xs font-semibold sm:flex">
              {[
                ["cover", "Cover"],
                ["lampiran", "Lampiran BAST"],
                ["bast", "BAST"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`rounded-md px-3 py-1.5 ${tab === k ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1 text-xs font-semibold sm:flex">
              {[
                ["pas", "Sesuai layar"],
                ["asli", "Ukuran asli"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMode(k)}
                  className={`rounded-md px-3 py-1.5 ${mode === k ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {tab === "cover" && model.items.length > 1 ? (
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-600">
              <button type="button" onClick={() => setIdx(Math.max(0, coverIdx - 1))} disabled={coverIdx === 0} className={`${btnGhost} !h-8 !px-2`}>
                <ChevronLeft size={15} />
              </button>
              <span className="min-w-0 truncate text-center font-semibold">
                Cover {coverIdx + 1} / {model.items.length} · {model.items[coverIdx]?.nama}
              </span>
              <button
                type="button"
                onClick={() => setIdx(Math.min(model.items.length - 1, coverIdx + 1))}
                disabled={coverIdx >= model.items.length - 1}
                className={`${btnGhost} !h-8 !px-2`}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          ) : null}

          <div className="-mx-2 rounded-xl bg-zinc-100 p-1.5 sm:mx-0 sm:p-4">
            {tab === "cover" && model.items[coverIdx] ? (
              <CoverPreview model={model} item={model.items[coverIdx]} mode={mode} />
            ) : null}
            {tab === "lampiran" ? <LampiranPreview model={model} mode={mode} /> : null}
            {tab === "bast" ? <BastPreview model={model} mode={mode} /> : null}
          </div>
          <p className="text-[11px] leading-5 text-zinc-500">
            Agunan hanya ikut di Cover, Lampiran, dan Database Migrasi bila posisinya di cabang dan statusnya siap migrasi.
            Selain itu ditulis &quot;-&quot;.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
