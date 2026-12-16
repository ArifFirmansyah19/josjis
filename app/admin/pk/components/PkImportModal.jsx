"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Dialog, btnGhost, btnPrimary } from "./ui";
import { MAKS_BARIS_IMPOR, bacaFileExcel, periksaBaris, unduhTemplatePk } from "./pkExcel";
import { fetchKunciDuplikat, friendlyError, importPkRows } from "./pkData";

const TAMPIL_MAKS = 100;

function Angka({ label, nilai, tone }) {
  return (
    <div className={`min-w-0 rounded-lg px-3 py-2.5 text-center ${tone}`}>
      <p className="text-lg font-bold">{nilai.toLocaleString("id-ID")}</p>
      <p className="text-[11px] font-semibold">{label}</p>
    </div>
  );
}

export default function PkImportModal({ unit, mksOptions, onClose, onDone, toast }) {
  const inputRef = useRef(null);
  const [fase, setFase] = useState("pilih"); // pilih, membaca, periksa, mengimpor, selesai
  const [namaFile, setNamaFile] = useState("");
  const [hasil, setHasil] = useState(null);
  const [error, setError] = useState("");
  const [progres, setProgres] = useState({ selesai: 0, total: 0 });
  const [akhir, setAkhir] = useState(null);

  const sibuk = fase === "membaca" || fase === "mengimpor";

  async function pilihFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      setError("File harus berformat .xlsx atau .xls. Unduh template lalu isi datanya.");
      return;
    }
    setNamaFile(file.name);
    setFase("membaca");
    try {
      const [rows, kunciAda] = await Promise.all([bacaFileExcel(file), fetchKunciDuplikat()]);
      const out = periksaBaris(rows, { unitId: unit.id, mksOptions, kunciAda });
      if (out.fatal) {
        setError(out.fatal);
        setFase("pilih");
        return;
      }
      if (out.total === 0) {
        setError("Tidak ada baris data di file ini. Isi data mulai baris ke-2.");
        setFase("pilih");
        return;
      }
      setHasil(out);
      setFase("periksa");
    } catch (err) {
      setError(friendlyError(err, "File tidak bisa dibaca. Pastikan file Excel valid."));
      setFase("pilih");
    }
  }

  async function mulaiImpor() {
    if (!hasil?.baris.length) return;
    setFase("mengimpor");
    setProgres({ selesai: 0, total: hasil.baris.length });
    try {
      const res = await importPkRows(hasil.baris, (selesai, total) => setProgres({ selesai, total }));
      setAkhir(res);
      setFase("selesai");
      if (res.sukses > 0) {
        toast(`${res.sukses.toLocaleString("id-ID")} data PK berhasil diimpor.`);
        onDone();
      }
    } catch (err) {
      setError(friendlyError(err, "Impor gagal."));
      setFase("periksa");
    }
  }

  const duplikat = hasil ? hasil.masalah.filter((m) => m.jenis === "duplikat") : [];
  const salah = hasil ? hasil.masalah.filter((m) => m.jenis === "salah") : [];

  const footer =
    fase === "selesai" ? (
      <button type="button" onClick={onClose} className={btnPrimary}>
        Selesai
      </button>
    ) : (
      <>
        <button type="button" onClick={onClose} disabled={sibuk} className={btnGhost}>
          Batal
        </button>
        {fase === "periksa" ? (
          <>
            <button type="button" onClick={() => setFase("pilih")} className={btnGhost}>
              Pilih file lain
            </button>
            <button type="button" onClick={mulaiImpor} disabled={!hasil.baris.length} className={btnPrimary}>
              Impor {hasil.baris.length.toLocaleString("id-ID")} data
            </button>
          </>
        ) : null}
      </>
    );

  return (
    <Dialog
      title="Import Excel"
      subtitle={`Tambah PK untuk ${unit.kode_unit} dari file Excel.`}
      onClose={onClose}
      busy={sibuk}
      width="sm:max-w-2xl"
      footer={footer}
    >
      <div className="space-y-4">
        {error ? (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 break-words">{error}</p>
          </div>
        ) : null}

        {fase === "pilih" || fase === "membaca" ? (
          <>
            <ol className="space-y-2 text-sm text-zinc-600">
              <li>
                <span className="font-semibold text-zinc-800">1. Unduh template.</span> Sheet Ketentuan berisi aturan tiap kolom.
              </li>
              <li>
                <span className="font-semibold text-zinc-800">2. Isi data</span> di sheet Data PK, maksimal {MAKS_BARIS_IMPOR} baris.
              </li>
              <li>
                <span className="font-semibold text-zinc-800">3. Pilih file</span>. Data diperiksa dulu sebelum disimpan.
              </li>
            </ol>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => unduhTemplatePk().catch((e) => setError(friendlyError(e, "Template gagal dibuat.")))} className={btnGhost}>
                <Download size={15} />
                Unduh template
              </button>
              <button type="button" onClick={() => inputRef.current?.click()} disabled={fase === "membaca"} className={btnPrimary}>
                <Upload size={15} />
                {fase === "membaca" ? "Memeriksa..." : "Pilih file Excel"}
              </button>
              <input ref={inputRef} type="file" accept=".xlsx,.xls" onChange={pilihFile} className="hidden" />
            </div>

            <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-5 text-zinc-600 ring-1 ring-zinc-200">
              Duplikat adalah data dengan nama debitur, rekening pinjaman, dan nomor PK yang sama. Bila adendumnya berbeda (1 sampai
              5), data tidak dianggap duplikat. Baris duplikat dan baris yang salah dilewati.
            </p>
          </>
        ) : null}

        {fase === "periksa" && hasil ? (
          <>
            <p className="flex items-center gap-2 text-sm text-zinc-600">
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span className="min-w-0 break-all">{namaFile}</span>
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Angka label="Siap diimpor" nilai={hasil.baris.length} tone="bg-emerald-50 text-emerald-800" />
              <Angka label="Duplikat" nilai={duplikat.length} tone="bg-amber-50 text-amber-800" />
              <Angka label="Salah" nilai={salah.length} tone="bg-red-50 text-red-700" />
            </div>

            {hasil.masalah.length ? (
              <div>
                <h3 className="mb-1.5 text-xs font-bold text-zinc-500">Baris yang dilewati</h3>
                <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200 bg-white">
                  {hasil.masalah.slice(0, TAMPIL_MAKS).map((m) => (
                    <li key={`${m.baris}-${m.jenis}`} className="flex gap-3 px-3 py-2 text-xs">
                      <span className="w-14 shrink-0 font-semibold text-zinc-700">Baris {m.baris}</span>
                      <span className={`min-w-0 break-words ${m.jenis === "duplikat" ? "text-amber-800" : "text-red-700"}`}>{m.pesan}</span>
                    </li>
                  ))}
                </ul>
                {hasil.masalah.length > TAMPIL_MAKS ? (
                  <p className="mt-1 text-xs text-zinc-500">Menampilkan {TAMPIL_MAKS} dari {hasil.masalah.length} baris.</p>
                ) : null}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-emerald-700">
                <CheckCircle2 size={16} aria-hidden="true" />
                Semua baris lolos pemeriksaan.
              </p>
            )}
          </>
        ) : null}

        {fase === "mengimpor" ? (
          <div className="space-y-2 py-4">
            <p className="text-sm font-semibold text-zinc-800">
              Menyimpan {progres.selesai.toLocaleString("id-ID")} dari {progres.total.toLocaleString("id-ID")} data...
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progres.total ? Math.round((progres.selesai / progres.total) * 100) : 0}%` }}
              />
            </div>
          </div>
        ) : null}

        {fase === "selesai" && akhir ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 size={17} aria-hidden="true" />
              {akhir.sukses.toLocaleString("id-ID")} data PK berhasil diimpor.
            </p>
            {hasil && hasil.masalah.length ? (
              <p className="text-xs text-zinc-500">{hasil.masalah.length.toLocaleString("id-ID")} baris dilewati karena duplikat atau salah.</p>
            ) : null}
            {akhir.gagal.length ? (
              <div>
                <h3 className="mb-1.5 text-xs font-bold text-red-700">Gagal disimpan ({akhir.gagal.length})</h3>
                <ul className="max-h-48 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-red-200 bg-white">
                  {akhir.gagal.map((g) => (
                    <li key={g.baris} className="flex gap-3 px-3 py-2 text-xs">
                      <span className="w-14 shrink-0 font-semibold text-zinc-700">Baris {g.baris}</span>
                      <span className="min-w-0 break-words text-red-700">{g.pesan}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
